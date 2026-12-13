const pool = require('../db');
const { dashboardQuerySchema } = require('../validators/dashboardQuery');

exports.getDashboard = async (req, res) => {
  const { error, value } = dashboardQuerySchema.validate(req.query, { abortEarly: false });
  if (error) {
    return res.status(400).json({
      status: 'error',
      code: 'INVALID_QUERY',
      message: error.details.map((d) => d.message).join('; '),
    });
  }

  const { upload_id, start_date, end_date, channel } = value;

  try {
    const up = await pool.query('SELECT id, filename FROM uploads WHERE id = $1', [upload_id]);
    if (up.rows.length === 0) {
      return res.status(404).json({ status: 'error', code: 'UPLOAD_NOT_FOUND', message: 'Data upload tidak ditemukan.' });
    }

    const conds = ['upload_id = $1'];
    const params = [upload_id];
    if (start_date) { params.push(start_date); conds.push(`report_date >= $${params.length}`); }
    if (end_date) { params.push(end_date); conds.push(`report_date <= $${params.length}`); }
    if (channel) { params.push(channel); conds.push(`channel = $${params.length}`); }
    const where = conds.join(' AND ');

    const [kpi, trend, top, bottom] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) AS total_rows, COALESCE(SUM(views),0) AS total_views, COALESCE(SUM(gmv),0) AS total_gmv
         FROM marketing_data WHERE ${where}`, params),
      pool.query(
        `SELECT TO_CHAR(report_date, 'YYYY-MM-DD') AS date, SUM(views) AS views, SUM(gmv) AS gmv
         FROM marketing_data WHERE ${where} GROUP BY report_date ORDER BY report_date`, params),
      pool.query(
        `SELECT content_id, channel, SUM(views) AS views, SUM(gmv) AS gmv
         FROM marketing_data WHERE ${where} GROUP BY content_id, channel ORDER BY SUM(gmv) DESC LIMIT 5`, params),
      pool.query(
        `SELECT content_id, channel, SUM(views) AS views, SUM(gmv) AS gmv
         FROM marketing_data WHERE ${where} GROUP BY content_id, channel ORDER BY SUM(gmv) ASC LIMIT 5`, params),
    ]);

    const filters = { upload_id, start_date: start_date || null, end_date: end_date || null, channel: channel || null };

    if (Number(kpi.rows[0].total_rows) === 0) {
      return res.json({
        status: 'ok',
        data: { empty: true, message: 'Tidak ada data pada filter yang dipilih.', filters, kpi: null, trend: [], top: [], bottom: [] },
      });
    }

    const num = (r) => ({ ...r, views: Number(r.views), gmv: Number(r.gmv) });

    res.json({
      status: 'ok',
      data: {
        empty: false,
        filters,
        kpi: {
          total_rows: Number(kpi.rows[0].total_rows),
          total_views: Number(kpi.rows[0].total_views),
          total_gmv: Number(kpi.rows[0].total_gmv),
        },
        trend: trend.rows.map(num),
        top: top.rows.map(num),
        bottom: bottom.rows.map(num),
      },
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ status: 'error', code: 'DB_ERROR', message: 'Gagal mengambil data dashboard.' });
  }
};
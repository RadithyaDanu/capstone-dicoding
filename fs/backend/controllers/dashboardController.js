const pool = require('../db');
const { dashboardQuerySchema } = require('../validators/dashboardQuery');

const n = (v) => (v === null || v === undefined ? 0 : Number(v));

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

    const productSql = (order) => `
      SELECT product_id, product_name, product_category,
             SUM(orders) AS orders, SUM(gmv_idr) AS gmv, SUM(video_views) AS views
      FROM marketing_data WHERE ${where}
      GROUP BY product_id, product_name, product_category
      ORDER BY SUM(gmv_idr) ${order}, product_id LIMIT 5`;

    const [kpi, trend, byChannel, tiers, top, bottom] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) AS total_rows,
                COALESCE(SUM(video_views),0) AS total_views,
                COALESCE(SUM(engagements),0) AS total_engagements,
                COALESCE(SUM(orders),0) AS total_orders,
                COALESCE(SUM(gmv_idr),0) AS total_gmv,
                COALESCE(SUM(campaign_spend_idr),0) AS total_spend,
                COALESCE(SUM(gmv_idr) FILTER (WHERE campaign_spend_idr > 0),0) AS gmv_from_ads,
                COALESCE(SUM(affiliate_commission_idr),0) AS total_commission
         FROM marketing_data WHERE ${where}`, params),
      pool.query(
        `SELECT TO_CHAR(report_date, 'YYYY-MM-DD') AS date,
                SUM(video_views) AS views, SUM(orders) AS orders,
                SUM(gmv_idr) AS gmv, SUM(campaign_spend_idr) AS spend
         FROM marketing_data WHERE ${where}
         GROUP BY report_date ORDER BY report_date`, params),
      pool.query(
        `SELECT channel, COUNT(*) AS total_rows, SUM(video_views) AS views,
                SUM(orders) AS orders, SUM(gmv_idr) AS gmv, SUM(campaign_spend_idr) AS spend
         FROM marketing_data WHERE ${where}
         GROUP BY channel ORDER BY SUM(gmv_idr) DESC`, params),
      pool.query(
        `SELECT performance_tier AS tier, COUNT(*) AS total
         FROM marketing_data WHERE ${where} AND performance_tier IS NOT NULL
         GROUP BY performance_tier ORDER BY performance_tier`, params),
      pool.query(productSql('DESC'), params),
      pool.query(productSql('ASC'), params),
    ]);

    const filters = { upload_id, start_date: start_date || null, end_date: end_date || null, channel: channel || null };
    const k = kpi.rows[0];

    if (n(k.total_rows) === 0) {
      return res.json({
        status: 'ok',
        data: {
          empty: true,
          message: 'Tidak ada data pada filter yang dipilih.',
          filters,
          kpi: null,
          trend: [],
          by_channel: [],
          tier_distribution: [],
          top_products: [],
          bottom_products: [],
        },
      });
    }

    const totalSpend = n(k.total_spend);
    const product = (r) => ({
      product_id: r.product_id,
      product_name: r.product_name,
      product_category: r.product_category,
      orders: n(r.orders),
      views: n(r.views),
      gmv: n(r.gmv),
    });

    res.json({
      status: 'ok',
      data: {
        empty: false,
        filters,
        kpi: {
          total_rows: n(k.total_rows),
          total_views: n(k.total_views),
          total_engagements: n(k.total_engagements),
          total_orders: n(k.total_orders),
          total_gmv: n(k.total_gmv),
          total_spend: totalSpend,
          total_commission: n(k.total_commission),
          roas_ads: totalSpend > 0 ? Number((n(k.gmv_from_ads) / totalSpend).toFixed(2)) : null,
        },
        trend: trend.rows.map((r) => ({ date: r.date, views: n(r.views), orders: n(r.orders), gmv: n(r.gmv), spend: n(r.spend) })),
        by_channel: byChannel.rows.map((r) => ({
          channel: r.channel, total_rows: n(r.total_rows), views: n(r.views),
          orders: n(r.orders), gmv: n(r.gmv), spend: n(r.spend),
        })),
        tier_distribution: tiers.rows.map((r) => ({ tier: r.tier, total: n(r.total) })),
        top_products: top.rows.map(product),
        bottom_products: bottom.rows.map(product),
      },
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ status: 'error', code: 'DB_ERROR', message: 'Gagal mengambil data dashboard.' });
  }
};
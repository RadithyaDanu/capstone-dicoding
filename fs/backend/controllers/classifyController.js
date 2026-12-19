const pool = require('../db');
const { classifyBodySchema, classifyQuerySchema, predictBodySchema } = require('../validators/classify');
const model = require('../services/modelClient');

const BATCH_SIZE = 5000; // batas MAX_BATCH di layanan model
const maxRows = () => Math.max(1, parseInt(process.env.CLASSIFY_MAX_ROWS, 10) || 20000);

const CHANNEL_LABEL = { seller_content: 'Seller Content', affiliate: 'Affiliate', ads: 'Ads' };
const CAT_FIELDS = ['shopping_event_group', 'product_category', 'creator_tier', 'video_format', 'hook_type', 'upload_time_bucket'];
const NUM_FIELDS = ['creator_followers', 'campaign_spend_idr', 'video_length_seconds', 'video_views', 'engagement_rate', 'product_views', 'product_clicks'];
const INT_FIELDS = new Set(['creator_followers', 'campaign_spend_idr', 'video_length_seconds', 'video_views', 'product_views', 'product_clicks']);

// Index untuk join marketing_data <-> classification_results. Dibuat sekali (idempotent) supaya
// query contoh konten tidak macet di tabel besar. Aman dijalankan berulang.
let indexesReady = null;
function ensureIndexes() {
  if (!indexesReady) {
    indexesReady = (async () => {
      await pool.query('CREATE INDEX IF NOT EXISTS idx_marketing_upload_record ON marketing_data (upload_id, record_id)');
      await pool.query('CREATE INDEX IF NOT EXISTS idx_classification_upload_content ON classification_results (upload_id, content_id)');
    })().catch((err) => { indexesReady = null; throw err; });
  }
  return indexesReady;
}

exports.ensureIndexes = ensureIndexes;

const bad = (res, status, code, message) => res.status(status).json({ status: 'error', code, message });

// Ubah satu baris database jadi input model. Return null kalau datanya tidak lengkap/di luar batas,
// karena satu record cacat akan membuat layanan model menolak SELURUH batch (HTTP 422).
function toModelRecord(row) {
  const channel = CHANNEL_LABEL[row.channel];
  if (!channel) return null;
  const rec = { marketing_channel: channel };

  for (const f of CAT_FIELDS) {
    const v = row[f];
    if (v === null || v === undefined || String(v).trim() === '') return null;
    rec[f] = String(v).trim();
  }
  for (const f of NUM_FIELDS) {
    if (row[f] === null || row[f] === undefined) return null;
    let v = Number(row[f]);
    if (!Number.isFinite(v) || v < 0) return null;
    if (INT_FIELDS.has(f)) v = Math.round(v);
    rec[f] = v;
  }
  if (rec.engagement_rate > 100) return null;
  if (rec.video_length_seconds < 1 || rec.video_length_seconds > 600) return null;
  return rec;
}

const EXAMPLE_COLS = `m.record_id, m.product_name, m.product_category, m.channel, m.creator_tier,
       m.hook_type, m.video_format, m.video_views, m.engagement_rate, m.orders, m.gmv_idr`;

async function buildReport(uploadId) {
  const [summary, byChannel, low, high, meta] = await Promise.all([
    pool.query(
      `SELECT label, COUNT(*)::int AS total FROM classification_results
       WHERE upload_id = $1 GROUP BY label`, [uploadId]),
    pool.query(
      `SELECT m.channel, c.label, COUNT(*)::int AS total
       FROM classification_results c
       JOIN marketing_data m ON m.upload_id = c.upload_id AND m.record_id = c.content_id
       WHERE c.upload_id = $1 GROUP BY m.channel, c.label`, [uploadId]),
    pool.query(
      `SELECT ${EXAMPLE_COLS} FROM classification_results c
       JOIN marketing_data m ON m.upload_id = c.upload_id AND m.record_id = c.content_id
       WHERE c.upload_id = $1 AND c.label = 'Low'
       ORDER BY m.video_views DESC, m.record_id LIMIT 8`, [uploadId]),
    pool.query(
      `SELECT ${EXAMPLE_COLS} FROM classification_results c
       JOIN marketing_data m ON m.upload_id = c.upload_id AND m.record_id = c.content_id
       WHERE c.upload_id = $1 AND c.label = 'High'
       ORDER BY m.gmv_idr DESC, m.record_id LIMIT 8`, [uploadId]),
    pool.query(`SELECT MAX(created_at) AS classified_at FROM classification_results WHERE upload_id = $1`, [uploadId]),
  ]);

  const counts = { High: 0, Medium: 0, Low: 0 };
  summary.rows.forEach((r) => { counts[r.label] = r.total; });
  const total = counts.High + counts.Medium + counts.Low;
  if (total === 0) return { has_results: false };

  const channels = {};
  byChannel.rows.forEach((r) => {
    channels[r.channel] = channels[r.channel] || { channel: r.channel, High: 0, Medium: 0, Low: 0, total: 0 };
    channels[r.channel][r.label] = r.total;
    channels[r.channel].total += r.total;
  });

  const clean = (r) => ({
    ...r,
    video_views: Number(r.video_views),
    engagement_rate: r.engagement_rate === null ? null : Number(r.engagement_rate),
    orders: Number(r.orders),
    gmv_idr: Number(r.gmv_idr),
  });

  return {
    has_results: true,
    classified_at: meta.rows[0].classified_at,
    total,
    summary: counts,
    by_channel: Object.values(channels),
    low_examples: low.rows.map(clean),
    high_examples: high.rows.map(clean),
  };
}

exports.getClassification = async (req, res) => {
  const { error, value } = classifyQuerySchema.validate(req.query, { abortEarly: false });
  if (error) return bad(res, 400, 'INVALID_QUERY', error.details.map((d) => d.message).join('; '));

  const up = await pool.query('SELECT id FROM uploads WHERE id = $1', [value.upload_id]);
  if (up.rows.length === 0) return bad(res, 404, 'UPLOAD_NOT_FOUND', 'Data upload tidak ditemukan.');

  await ensureIndexes();
  res.json({ status: 'ok', data: await buildReport(value.upload_id) });
};

exports.runClassification = async (req, res) => {
  const { error, value } = classifyBodySchema.validate(req.body || {}, { abortEarly: false });
  if (error) return bad(res, 400, 'INVALID_BODY', error.details.map((d) => d.message).join('; '));
  const { upload_id, start_date, end_date, channel } = value;

  const up = await pool.query('SELECT id FROM uploads WHERE id = $1', [upload_id]);
  if (up.rows.length === 0) return bad(res, 404, 'UPLOAD_NOT_FOUND', 'Data upload tidak ditemukan.');

  await ensureIndexes();

  const conds = ['upload_id = $1'];
  const params = [upload_id];
  if (start_date) { params.push(start_date); conds.push(`report_date >= $${params.length}`); }
  if (end_date) { params.push(end_date); conds.push(`report_date <= $${params.length}`); }
  if (channel) { params.push(channel); conds.push(`channel = $${params.length}`); }
  const where = conds.join(' AND ');

  const available = Number((await pool.query(`SELECT COUNT(*) AS n FROM marketing_data WHERE ${where}`, params)).rows[0].n);
  if (available === 0) return bad(res, 422, 'NO_DATA', 'Tidak ada data untuk filter ini.');

  // Sampel acak yang tetap (urut md5) supaya hasil konsisten tiap kali dijalankan
  const limit = maxRows();
  const rows = (await pool.query(
    `SELECT record_id, channel, ${CAT_FIELDS.join(', ')}, ${NUM_FIELDS.join(', ')}
     FROM marketing_data WHERE ${where}
     ORDER BY md5(record_id) LIMIT ${limit}`, params)).rows;

  const ids = [];
  const records = [];
  rows.forEach((r) => {
    const rec = toModelRecord(r);
    if (rec) { ids.push(r.record_id); records.push(rec); }
  });
  const skipped = rows.length - records.length;
  if (records.length === 0) {
    return bad(res, 422, 'NO_VALID_ROWS', 'Tidak ada baris yang lengkap untuk diklasifikasi. Kolom kategori dan angka yang dibutuhkan model harus terisi.');
  }

  try {
    await model.warmUp();

    const labels = [];
    let modelName = 'unknown';
    for (let i = 0; i < records.length; i += BATCH_SIZE) {
      const chunk = records.slice(i, i + BATCH_SIZE);
      const out = await model.predictBatch(chunk);
      if (!Array.isArray(out.results) || out.results.length !== chunk.length) {
        throw new model.ModelError('MODEL_ERROR', 'Jumlah hasil dari layanan model tidak sesuai dengan data yang dikirim.', 502);
      }
      modelName = out.model_name || modelName;
      out.results.forEach((r) => labels.push(r.label));
    }

    // Simpan hasil terbaru (menggantikan hasil sebelumnya untuk upload ini)
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM classification_results WHERE upload_id = $1', [upload_id]);
      for (let i = 0; i < ids.length; i += BATCH_SIZE) {
        await client.query(
          `INSERT INTO classification_results (upload_id, content_id, label)
           SELECT $1, * FROM unnest($2::text[], $3::text[])`,
          [upload_id, ids.slice(i, i + BATCH_SIZE), labels.slice(i, i + BATCH_SIZE)],
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    // Perbarui statistik tabel supaya rencana query laporan tepat (kalau gagal, abaikan)
    await pool.query('ANALYZE classification_results').catch(() => {});

    const report = await buildReport(upload_id);
    return res.json({
      status: 'ok',
      data: {
        ...report,
        model_name: modelName,
        filters: { upload_id, start_date: start_date || null, end_date: end_date || null, channel: channel || null },
        rows_available: available,
        rows_classified: records.length,
        rows_skipped: skipped,
        sampled: available > rows.length,
      },
    });
  } catch (err) {
    if (err instanceof model.ModelError) return bad(res, err.httpStatus, err.code, err.message);
    throw err;
  }
};

// Prediksi satu konten dari form di dashboard (input manual)
exports.predictOne = async (req, res) => {
  const { error, value } = predictBodySchema.validate(req.body || {}, { abortEarly: false });
  if (error) return bad(res, 400, 'INVALID_BODY', error.details.map((d) => d.message).join('; '));

  try {
    await model.warmUp();
    const out = await model.predictOne(value);
    return res.json({ status: 'ok', data: out });
  } catch (err) {
    if (err instanceof model.ModelError) return bad(res, err.httpStatus, err.code, err.message);
    throw err;
  }
};

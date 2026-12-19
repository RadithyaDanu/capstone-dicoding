const pool = require('../db');
const { insightsBodySchema, insightsQuerySchema } = require('../validators/insights');
const model = require('../services/modelClient');
const { ensureIndexes } = require('./classifyController');

const CHANNEL_LABEL = { seller_content: 'Seller Content', affiliate: 'Affiliate', ads: 'Ads' };

const bad = (res, status, code, message) => res.status(status).json({ status: 'error', code, message });
const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const round2 = (v) => Math.round(num(v) * 100) / 100;

// Filter yang sama dengan dashboard. alias dipakai saat join dengan classification_results.
function buildFilter({ upload_id, start_date, end_date, channel }, alias = '') {
  const p = alias ? `${alias}.` : '';
  const conds = [`${p}upload_id = $1`];
  const params = [upload_id];
  if (start_date) { params.push(start_date); conds.push(`${p}report_date >= $${params.length}`); }
  if (end_date) { params.push(end_date); conds.push(`${p}report_date <= $${params.length}`); }
  if (channel) { params.push(channel); conds.push(`${p}channel = $${params.length}`); }
  return { where: conds.join(' AND '), params };
}

// Dimensi yang dikirim ke layanan model (kolom ditulis tetap di sini, bukan dari input pengguna)
const DIMENSIONS = [
  { dimension: 'marketing_channel', column: 'channel', label: (v) => CHANNEL_LABEL[v] || v },
  { dimension: 'product_category', column: 'product_category' },
  { dimension: 'creator_tier', column: 'creator_tier' },
  { dimension: 'video_format', column: 'video_format' },
];

const valuesOf = (r) => {
  const out = {
    content_count: num(r.content_count),
    video_views: num(r.video_views),
    orders: num(r.orders),
    gmv_idr: num(r.gmv_idr),
  };
  if (r.engagement_rate !== null && r.engagement_rate !== undefined) out.engagement_rate = round2(r.engagement_rate);
  return out;
};

async function buildPayload(filters) {
  const { where, params } = buildFilter(filters);

  const [metricsQ, topQ, bottomQ, ...dimQs] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::bigint AS content_count,
              COALESCE(SUM(video_views),0) AS video_views,
              COALESCE(SUM(orders),0) AS orders,
              COALESCE(SUM(gmv_idr),0) AS gmv_idr,
              COALESCE(SUM(campaign_spend_idr),0) AS campaign_spend_idr,
              AVG(engagement_rate) AS engagement_rate,
              TO_CHAR(MIN(report_date), 'YYYY-MM-DD') AS min_date,
              TO_CHAR(MAX(report_date), 'YYYY-MM-DD') AS max_date
       FROM marketing_data WHERE ${where}`, params),
    ...['DESC', 'ASC'].map((order) => pool.query(
      `SELECT product_name, SUM(orders) AS orders, SUM(gmv_idr) AS gmv_idr
       FROM marketing_data WHERE ${where} AND product_name IS NOT NULL
       GROUP BY product_id, product_name
       ORDER BY SUM(gmv_idr) ${order}, product_id LIMIT 5`, params)),
    ...DIMENSIONS.map((d) => pool.query(
      `SELECT ${d.column} AS name, COUNT(*)::bigint AS content_count,
              SUM(video_views) AS video_views, SUM(orders) AS orders, SUM(gmv_idr) AS gmv_idr,
              AVG(engagement_rate) AS engagement_rate
       FROM marketing_data WHERE ${where} AND ${d.column} IS NOT NULL
       GROUP BY ${d.column} ORDER BY SUM(gmv_idr) DESC LIMIT 50`, params)),
  ]);

  const m = metricsQ.rows[0];
  if (num(m.content_count) === 0) return null;

  const metrics = {
    content_count: num(m.content_count),
    video_views: num(m.video_views),
    orders: num(m.orders),
    gmv_idr: num(m.gmv_idr),
    campaign_spend_idr: num(m.campaign_spend_idr),
  };
  if (m.engagement_rate !== null) metrics.engagement_rate = round2(m.engagement_rate);

  // Pembanding hanya berguna kalau ada minimal 2 baris
  const breakdowns = [];
  DIMENSIONS.forEach((d, i) => {
    const rows = dimQs[i].rows;
    if (rows.length < 2) return;
    breakdowns.push({
      dimension: d.dimension,
      rows: rows.map((r) => ({ name: String(d.label ? d.label(r.name) : r.name).slice(0, 200), values: valuesOf(r) })),
    });
  });

  // Hasil klasifikasi (kalau sudah pernah dijalankan) yang barisnya masuk filter ini
  const f = buildFilter(filters, 'm');
  const cls = await pool.query(
    `SELECT c.label, COUNT(*)::int AS total
     FROM classification_results c
     JOIN marketing_data m ON m.upload_id = c.upload_id AND m.record_id = c.content_id
     WHERE ${f.where.replace(/m\.upload_id/, 'c.upload_id')} GROUP BY c.label`, f.params);
  const classification = { High: 0, Medium: 0, Low: 0 };
  cls.rows.forEach((r) => { if (r.label in classification) classification[r.label] = r.total; });
  const classified = classification.High + classification.Medium + classification.Low;

  const items = (rows) => rows.map((r) => ({
    name: String(r.product_name).slice(0, 200),
    values: { gmv_idr: num(r.gmv_idr), orders: num(r.orders) },
  }));

  const payload = {
    period: { start: filters.start_date || m.min_date, end: filters.end_date || m.max_date },
    channel: filters.channel ? CHANNEL_LABEL[filters.channel] : 'Semua kanal',
    metrics,
    breakdowns,
    top_items: items(topQ.rows),
    bottom_items: items(bottomQ.rows),
  };
  if (classified > 0) payload.classification = classification;
  return payload;
}

const filtersKey = (f, classification) => ({
  start_date: f.start_date || null,
  end_date: f.end_date || null,
  channel: f.channel || null,
  classification: classification || null,
});

const parseSaved = (row) => {
  try { return { result: JSON.parse(row.summary), saved_at: row.created_at, filters: row.filters }; } catch { return null; }
};

exports.getInsights = async (req, res) => {
  const { error, value } = insightsQuerySchema.validate(req.query, { abortEarly: false });
  if (error) return bad(res, 400, 'INVALID_QUERY', error.details.map((d) => d.message).join('; '));

  const up = await pool.query('SELECT id FROM uploads WHERE id = $1', [value.upload_id]);
  if (up.rows.length === 0) return bad(res, 404, 'UPLOAD_NOT_FOUND', 'Data upload tidak ditemukan.');

  const row = (await pool.query(
    'SELECT summary, filters, created_at FROM ai_summaries WHERE upload_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1',
    [value.upload_id])).rows[0];
  const saved = row && parseSaved(row);
  if (!saved) return res.json({ status: 'ok', data: { has_results: false } });
  res.json({ status: 'ok', data: { has_results: true, ...saved.result, from_db: true, saved_at: saved.saved_at, filters: saved.filters } });
};

exports.runInsights = async (req, res) => {
  const { error, value } = insightsBodySchema.validate(req.body || {}, { abortEarly: false });
  if (error) return bad(res, 400, 'INVALID_BODY', error.details.map((d) => d.message).join('; '));
  const { upload_id, refresh } = value;

  const up = await pool.query('SELECT id FROM uploads WHERE id = $1', [upload_id]);
  if (up.rows.length === 0) return bad(res, 404, 'UPLOAD_NOT_FOUND', 'Data upload tidak ditemukan.');

  await ensureIndexes();

  const payload = await buildPayload(value);
  if (!payload) return bad(res, 422, 'NO_DATA', 'Tidak ada data untuk filter ini.');

  const key = filtersKey(value, payload.classification);

  // Hemat kuota Gemini: pakai hasil tersimpan untuk filter dan hasil klasifikasi yang sama
  if (!refresh) {
    const hit = (await pool.query(
      `SELECT summary, filters, created_at FROM ai_summaries
       WHERE upload_id = $1 AND filters = $2::jsonb ORDER BY created_at DESC, id DESC LIMIT 1`,
      [upload_id, JSON.stringify(key)])).rows[0];
    const saved = hit && parseSaved(hit);
    // Hanya hasil bersih (bukan fallback karena error) yang dipakai ulang
    if (saved && !saved.result.llm_error) {
      return res.json({ status: 'ok', data: { has_results: true, ...saved.result, from_db: true, saved_at: saved.saved_at, filters: saved.filters } });
    }
  }

  try {
    await model.warmUp();
    const result = await model.insights(payload);
    const saved = (await pool.query(
      'INSERT INTO ai_summaries (upload_id, filters, summary) VALUES ($1, $2::jsonb, $3) RETURNING created_at',
      [upload_id, JSON.stringify(key), JSON.stringify(result)])).rows[0];
    return res.json({ status: 'ok', data: { has_results: true, ...result, from_db: false, saved_at: saved.created_at, filters: key } });
  } catch (err) {
    if (err instanceof model.ModelError) return bad(res, err.httpStatus, err.code, err.message);
    throw err;
  }
};

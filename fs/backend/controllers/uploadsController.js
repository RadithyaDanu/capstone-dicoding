const crypto = require('crypto');
const { parse } = require('csv-parse/sync');
const pool = require('../db');
const { REQUIRED_COLUMNS, CHANNEL_MAP, rowSchema } = require('../validators/marketingRow');

const COLUMNS = [
  ['record_id', 'text'], ['report_date', 'date'], ['channel', 'text'],
  ['shopping_event_group', 'text'], ['affiliate_flag', 'smallint'],
  ['product_id', 'text'], ['product_name', 'text'], ['product_category', 'text'],
  ['creator_id', 'text'], ['creator_tier', 'text'], ['creator_followers', 'bigint'],
  ['campaign_spend_idr', 'numeric'], ['video_format', 'text'], ['hook_type', 'text'],
  ['hook_first_3_seconds_score', 'numeric'], ['video_length_seconds', 'numeric'],
  ['video_length_bucket', 'text'], ['upload_time_bucket', 'text'],
  ['video_views', 'bigint'], ['engagements', 'bigint'], ['engagement_rate', 'numeric'],
  ['product_views', 'bigint'], ['product_clicks', 'bigint'],
  ['average_watch_time_seconds', 'numeric'], ['average_watch_percentage', 'numeric'],
  ['orders', 'bigint'], ['gmv_idr', 'numeric'], ['roas', 'numeric'],
  ['affiliate_commission_idr', 'numeric'], ['performance_tier', 'text'],
];

const NAMES = COLUMNS.map(([n]) => n).join(', ');
const RECORDSET = COLUMNS.map(([n, t]) => `${n} ${t}`).join(', ');
const INSERT_SQL = `INSERT INTO marketing_data (upload_id, ${NAMES})
  SELECT $2::int, ${NAMES} FROM jsonb_to_recordset($1::jsonb) AS t(${RECORDSET})`;

exports.createUpload = async (req, res) => {
  const startedAt = Date.now();

  if (!req.file) {
    return res.status(400).json({ status: 'error', code: 'FILE_REQUIRED', message: 'File CSV wajib diunggah (field: file).' });
  }

  let records;
  try {
    records = parse(req.file.buffer, { columns: true, skip_empty_lines: true, trim: true, bom: true });
  } catch (err) {
    return res.status(400).json({ status: 'error', code: 'CSV_INVALID', message: 'File CSV tidak dapat dibaca.' });
  }

  if (records.length === 0) {
    return res.status(400).json({ status: 'error', code: 'CSV_EMPTY', message: 'File CSV tidak berisi data.' });
  }

  const missing = REQUIRED_COLUMNS.filter((c) => !(c in records[0]));
  if (missing.length > 0) {
    return res.status(422).json({ status: 'error', code: 'MISSING_COLUMNS', message: `Kolom wajib hilang: ${missing.join(', ')}` });
  }

  const cleaned = [];
  const errors = [];
  let invalidCount = 0;

  records.forEach((row, i) => {
    const { error, value } = rowSchema.validate(row, { abortEarly: false });
    if (error) {
      invalidCount++;
      if (errors.length < 10) {
        errors.push({ baris: i + 2, pesan: error.details.map((d) => d.message) });
      }
    } else {
      cleaned.push({ ...value, report_date: value.date, channel: CHANNEL_MAP[value.marketing_channel] });
    }
  });

  if (invalidCount > 0) {
    return res.status(422).json({
      status: 'error',
      code: 'VALIDATION_FAILED',
      message: `${invalidCount} baris tidak valid. File ditolak.`,
      errors,
    });
  }

  const fileHash = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const up = await client.query(
      'INSERT INTO uploads (filename, file_hash, row_count) VALUES ($1, $2, $3) RETURNING id',
      [req.file.originalname, fileHash, cleaned.length]
    );
    const uploadId = up.rows[0].id;

    const CHUNK = 5000;
    for (let i = 0; i < cleaned.length; i += CHUNK) {
      const payload = cleaned.slice(i, i + CHUNK).map((r) => {
        const o = {};
        for (const [name] of COLUMNS) {
          if (r[name] !== undefined) o[name] = r[name];
        }
        return o;
      });
      await client.query(INSERT_SQL, [JSON.stringify(payload), uploadId]);
    }

    await client.query('COMMIT');
    res.status(201).json({
      status: 'ok',
      data: {
        upload_id: uploadId,
        filename: req.file.originalname,
        row_count: cleaned.length,
        duration_ms: Date.now() - startedAt,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err.message);
    res.status(500).json({ status: 'error', code: 'DB_ERROR', message: 'Gagal menyimpan data.' });
  } finally {
    client.release();
  }
};

exports.listUploads = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, filename, row_count, created_at FROM uploads ORDER BY created_at DESC, id DESC LIMIT 50'
    );
    res.json({ status: 'ok', data: result.rows });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ status: 'error', code: 'DB_ERROR', message: 'Gagal mengambil daftar upload.' });
  }
};

exports.getUpload = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ status: 'error', code: 'INVALID_ID', message: 'ID upload tidak valid.' });
  }

  try {
    const up = await pool.query(
      'SELECT id, filename, row_count, created_at FROM uploads WHERE id = $1',
      [id]
    );
    if (up.rows.length === 0) {
      return res.status(404).json({ status: 'error', code: 'UPLOAD_NOT_FOUND', message: 'Data upload tidak ditemukan.' });
    }

    const meta = await pool.query(
      `SELECT TO_CHAR(MIN(report_date), 'YYYY-MM-DD') AS min_date,
              TO_CHAR(MAX(report_date), 'YYYY-MM-DD') AS max_date,
              ARRAY_AGG(DISTINCT channel) AS channels
       FROM marketing_data WHERE upload_id = $1`,
      [id]
    );

    res.json({
      status: 'ok',
      data: {
        ...up.rows[0],
        date_range: { start: meta.rows[0].min_date, end: meta.rows[0].max_date },
        channels: meta.rows[0].channels || [],
      },
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ status: 'error', code: 'DB_ERROR', message: 'Gagal mengambil data upload.' });
  }
};
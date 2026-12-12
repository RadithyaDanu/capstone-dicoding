const crypto = require('crypto');
const { parse } = require('csv-parse/sync');
const pool = require('../db');
const { REQUIRED_COLUMNS, rowSchema } = require('../validators/marketingRow');

exports.createUpload = async (req, res) => {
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
      cleaned.push(value);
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
      'INSERT INTO uploads (filename, file_hash, row_count) VALUES ($1, $2, $3) RETURNING id, created_at',
      [req.file.originalname, fileHash, cleaned.length]
    );
    const uploadId = up.rows[0].id;

    const CHUNK = 500;
    for (let i = 0; i < cleaned.length; i += CHUNK) {
      const chunk = cleaned.slice(i, i + CHUNK);
      const values = [];
      const placeholders = chunk.map((r, idx) => {
        const { report_date, channel, content_id, views, gmv, ...extra } = r;
        const b = idx * 7;
        values.push(uploadId, report_date, channel, content_id, views, gmv, JSON.stringify(extra));
        return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7})`;
      });
      await client.query(
        `INSERT INTO marketing_data (upload_id, report_date, channel, content_id, views, gmv, extra) VALUES ${placeholders.join(',')}`,
        values
      );
    }

    await client.query('COMMIT');
    res.status(201).json({
      status: 'ok',
      data: { upload_id: uploadId, filename: req.file.originalname, row_count: cleaned.length },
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
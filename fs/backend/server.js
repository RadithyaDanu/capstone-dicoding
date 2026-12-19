const express = require('express');
const cors = require('cors');
require('dotenv').config();
const pool = require('./db');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/v1/health', (req, res) => {
  res.json({ status: 'ok', message: 'Server jalan' });
});

app.get('/api/v1/health/db', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'terhubung' });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ status: 'error', message: 'Database tidak terhubung' });
  }
});

app.use('/api/v1/uploads', require('./routes/uploads'));
app.use('/api/v1/dashboard', require('./routes/dashboard'));
app.use('/api/v1/classify', require('./routes/classify'));
app.use('/api/v1/insights', require('./routes/insights'));

// Penanganan error (format file salah, file terlalu besar, dll.)
app.use((err, req, res, next) => {
  if (err.message === 'FORMAT_TIDAK_DIDUKUNG') {
    return res.status(400).json({ status: 'error', code: 'INVALID_FORMAT', message: 'Hanya file .csv yang didukung.' });
  }
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ status: 'error', code: 'FILE_TOO_LARGE', message: 'Ukuran file maksimal 50 MB.' });
  }
  console.error(err.message);
  res.status(500).json({ status: 'error', code: 'SERVER_ERROR', message: 'Terjadi kesalahan pada server.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server jalan di http://localhost:${PORT}`);
});
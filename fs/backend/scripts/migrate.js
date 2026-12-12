const fs = require('fs');
const path = require('path');
const pool = require('../db');

(async () => {
  try {
    const sql = fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8');
    await pool.query(sql);
    console.log('Tabel berhasil dibuat');
  } catch (err) {
    console.error('Gagal:', err.message);
  } finally {
    await pool.end();
  }
})();
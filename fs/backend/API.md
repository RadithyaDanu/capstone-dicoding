# API Backend Firaza (Express)

Base URL (lokal): `http://localhost:3000/api/v1`
Setelah deploy, base URL diganti ke alamat Render. Semua respons berformat JSON.

Format sukses: `{ "status": "ok", "data": ... }`
Format error: `{ "status": "error", "code": "KODE_ERROR", "message": "..." }`

---

## 1. Cek server

`GET /health` → `{ "status": "ok", "message": "Server jalan" }`
`GET /health/db` → `{ "status": "ok", "database": "terhubung" }`

---

## 2. Upload dataset

`POST /uploads`

- Body: `multipart/form-data`, field bernama **`file`**
- Hanya `.csv`, maksimal 5 MB
- Kolom wajib: `report_date` (YYYY-MM-DD), `channel` (`affiliate` / `seller_content` / `ads`), `content_id`, `views` (integer >= 0), `gmv` (angka >= 0)

Contoh dari frontend (Axios):

```js
const form = new FormData();
form.append('file', file);
await axios.post(`${BASE_URL}/uploads`, form);
```

Sukses (201):

```json
{ "status": "ok", "data": { "upload_id": 1, "filename": "sample.csv", "row_count": 3 } }
```

Kode error:

| HTTP | code | Penyebab |
|---|---|---|
| 400 | FILE_REQUIRED | Tidak ada file yang dikirim |
| 400 | INVALID_FORMAT | File bukan .csv |
| 400 | CSV_INVALID | CSV tidak bisa dibaca |
| 400 | CSV_EMPTY | CSV tidak berisi data |
| 413 | FILE_TOO_LARGE | Ukuran lebih dari 5 MB |
| 422 | MISSING_COLUMNS | Kolom wajib hilang |
| 422 | VALIDATION_FAILED | Ada baris tidak valid (file ditolak seluruhnya) |
| 500 | DB_ERROR | Gagal menyimpan |

Contoh VALIDATION_FAILED (maksimal 10 baris error ditampilkan):

```json
{
  "status": "error",
  "code": "VALIDATION_FAILED",
  "message": "1 baris tidak valid. File ditolak.",
  "errors": [{ "baris": 4, "pesan": ["\"views\" must be greater than or equal to 0"] }]
}
```

---

## 3. Daftar upload (riwayat)

`GET /uploads` → 50 upload terbaru

```json
{
  "status": "ok",
  "data": [
    { "id": 2, "filename": "sample.csv", "row_count": 3, "created_at": "2026-12-12T15:55:00.000Z" }
  ]
}
```

## 4. Detail upload

`GET /uploads/:id`, berguna untuk mengisi pilihan filter (rentang tanggal dan kanal).

```json
{
  "status": "ok",
  "data": {
    "id": 1,
    "filename": "sample.csv",
    "row_count": 3,
    "created_at": "2026-12-12T15:41:00.000Z",
    "date_range": { "start": "2026-11-01", "end": "2026-11-02" },
    "channels": ["ads", "affiliate", "seller_content"]
  }
}
```

Error: `400 INVALID_ID`, `404 UPLOAD_NOT_FOUND`.

---

## 5. Data dashboard

`GET /dashboard?upload_id=1&start_date=2026-11-01&end_date=2026-11-30&channel=ads`

| Parameter | Wajib | Keterangan |
|---|---|---|
| upload_id | ya | ID dari hasil upload |
| start_date, end_date | tidak | Format YYYY-MM-DD |
| channel | tidak | `affiliate`, `seller_content`, atau `ads` |

Sukses:

```json
{
  "status": "ok",
  "data": {
    "empty": false,
    "filters": { "upload_id": 1, "start_date": null, "end_date": null, "channel": null },
    "kpi": { "total_rows": 3, "total_views": 7400, "total_gmv": 1700000 },
    "trend": [
      { "date": "2026-11-01", "views": 6600, "gmv": 1550000 },
      { "date": "2026-11-02", "views": 800, "gmv": 150000 }
    ],
    "top": [{ "content_id": "AD001", "channel": "ads", "views": 5400, "gmv": 1200000 }],
    "bottom": [{ "content_id": "VID002", "channel": "seller_content", "views": 800, "gmv": 150000 }]
  }
}
```

- `top` dan `bottom` masing-masing maksimal 5 konten, diurutkan berdasarkan GMV.
- Kalau tidak ada data pada filter: `"empty": true`, dengan `message` dan `kpi: null`, `trend/top/bottom: []`. Frontend tampilkan empty state.
- Error: `400 INVALID_QUERY`, `404 UPLOAD_NOT_FOUND`, `500 DB_ERROR`.

---

## Belum tersedia (menyusul)

- Klasifikasi performa konten (High/Medium/Low)
- Ringkasan dan rekomendasi Gen AI
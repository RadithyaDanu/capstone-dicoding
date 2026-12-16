# API Backend Firaza (Express)

Base URL (lokal): `http://localhost:3000/api/v1`
Setelah deploy, base URL diganti ke alamat server. Semua respons berformat JSON.

Format sukses: `{ "status": "ok", "data": ... }`
Format error: `{ "status": "error", "code": "KODE_ERROR", "message": "..." }`

---

## 1. Cek server

- `GET /health` → `{ "status": "ok", "message": "Server jalan" }`
- `GET /health/db` → `{ "status": "ok", "database": "terhubung" }`

---

## 2. Upload dataset

`POST /uploads`

- Body: `multipart/form-data`, field bernama **`file`**
- Hanya `.csv`, maksimal **50 MB**
- Satu file berisi satu baris header dan baris data. Seluruh file ditolak kalau ada satu baris tidak valid.
- File besar butuh waktu: **98 ribu baris (±24 MB) diproses sekitar 27 detik**. Frontend perlu menampilkan indikator loading dan tidak membatasi waktu tunggu terlalu pendek.

Contoh dari frontend (Axios):

```js
const form = new FormData();
form.append('file', file);
const res = await axios.post(`${BASE_URL}/uploads`, form, { timeout: 120000 });
```

### Kolom CSV

Kolom wajib (harus ada di header): `record_id`, `date`, `marketing_channel`, `campaign_spend_idr`, `video_views`, `orders`, `gmv_idr`.

| Kolom | Aturan |
|---|---|
| `record_id` | teks, wajib |
| `date` | wajib, format `YYYY-MM-DD` |
| `marketing_channel` | wajib, salah satu: `Seller Content`, `Affiliate`, `Ads` |
| `campaign_spend_idr`, `gmv_idr` | angka >= 0, wajib |
| `video_views`, `orders` | bilangan bulat >= 0, wajib |
| `affiliate_flag` | opsional, `0` atau `1` |
| `creator_followers`, `engagements`, `product_views`, `product_clicks` | opsional, bilangan bulat >= 0 |
| `hook_first_3_seconds_score`, `video_length_seconds`, `engagement_rate`, `average_watch_time_seconds`, `average_watch_percentage`, `roas`, `affiliate_commission_idr` | opsional, angka >= 0 |
| `shopping_event_group`, `product_id`, `product_name`, `product_category`, `creator_id`, `creator_tier`, `video_format`, `hook_type`, `video_length_bucket`, `upload_time_bucket` | opsional, teks |
| `performance_tier` | opsional, `High` / `Medium` / `Low` |

Kolom lain di file (misalnya `year_month`, `month`, `day_of_week`) diterima tapi tidak disimpan.
Nilai kanal disimpan sebagai `seller_content`, `affiliate`, `ads`.

Sukses (201):

```json
{
  "status": "ok",
  "data": { "upload_id": 1, "filename": "firaza_dataset_final.csv", "row_count": 98045, "duration_ms": 26607 }
}
```

Kode error:

| HTTP | code | Penyebab |
|---|---|---|
| 400 | FILE_REQUIRED | Tidak ada file yang dikirim |
| 400 | INVALID_FORMAT | File bukan .csv |
| 400 | CSV_INVALID | CSV tidak bisa dibaca |
| 400 | CSV_EMPTY | CSV tidak berisi data |
| 413 | FILE_TOO_LARGE | Ukuran lebih dari 50 MB |
| 422 | MISSING_COLUMNS | Kolom wajib hilang |
| 422 | VALIDATION_FAILED | Ada baris tidak valid (file ditolak seluruhnya) |
| 500 | DB_ERROR | Gagal menyimpan |

Contoh VALIDATION_FAILED (maksimal 10 baris error ditampilkan):

```json
{
  "status": "error",
  "code": "VALIDATION_FAILED",
  "message": "1 baris tidak valid. File ditolak.",
  "errors": [{ "baris": 4, "pesan": ["\"video_views\" must be greater than or equal to 0"] }]
}
```

---

## 3. Daftar upload (riwayat)

`GET /uploads` → 50 upload terbaru

```json
{
  "status": "ok",
  "data": [
    { "id": 1, "filename": "firaza_dataset_final.csv", "row_count": 98045, "created_at": "2026-12-16T21:30:00.000Z" }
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
    "filename": "firaza_dataset_final.csv",
    "row_count": 98045,
    "created_at": "2026-12-16T21:30:00.000Z",
    "date_range": { "start": "2025-01-01", "end": "2025-12-31" },
    "channels": ["ads", "affiliate", "seller_content"]
  }
}
```

Error: `400 INVALID_ID`, `404 UPLOAD_NOT_FOUND`.

---

## 5. Data dashboard

`GET /dashboard?upload_id=1&start_date=2025-01-01&end_date=2025-03-31&channel=ads`

| Parameter | Wajib | Keterangan |
|---|---|---|
| upload_id | ya | ID dari hasil upload |
| start_date, end_date | tidak | Format `YYYY-MM-DD` |
| channel | tidak | `affiliate`, `seller_content`, atau `ads` |

Sukses:

```json
{
  "status": "ok",
  "data": {
    "empty": false,
    "filters": { "upload_id": 1, "start_date": null, "end_date": null, "channel": null },
    "kpi": {
      "total_rows": 98045,
      "total_views": 2499863094,
      "total_engagements": 238764525,
      "total_orders": 3032982,
      "total_gmv": 587645799500,
      "total_spend": 11307532734,
      "total_commission": 26072071108,
      "roas_ads": 5.26
    },
    "trend": [{ "date": "2025-01-01", "views": 4905234, "orders": 5800, "gmv": 1075831000, "spend": 18859798 }],
    "by_channel": [{ "channel": "affiliate", "total_rows": 56036, "views": 0, "orders": 0, "gmv": 0, "spend": 0 }],
    "tier_distribution": [{ "tier": "High", "total": 32682 }],
    "top_products": [{ "product_id": "PRD-001", "product_name": "...", "product_category": "...", "orders": 0, "views": 0, "gmv": 0 }],
    "bottom_products": []
  }
}
```

(Contoh `by_channel`, `tier_distribution`, dan `top_products` dipersingkat; nilai nol hanya ilustrasi.)

Catatan untuk frontend:

- `trend`: satu entri per tanggal, urut naik. Bisa langsung dipakai untuk grafik garis.
- `by_channel`: satu entri per kanal, urut dari GMV terbesar.
- `top_products` dan `bottom_products`: maksimal 5 produk, diurutkan berdasarkan total GMV.
- `tier_distribution`: hanya berisi baris yang punya label `performance_tier`.
- `roas_ads` = GMV dari baris yang punya biaya iklan dibagi total biaya iklan. Nilainya `null` kalau tidak ada biaya iklan.
- Semua nilai uang dalam rupiah, bilangan utuh.
- Kalau tidak ada data pada filter: `"empty": true`, `kpi: null`, dan semua daftar kosong. Tampilkan empty state.
- Error: `400 INVALID_QUERY`, `404 UPLOAD_NOT_FOUND`, `500 DB_ERROR`.

---

## Belum tersedia (menyusul)

- Klasifikasi performa konten (High/Medium/Low) lewat layanan model
- Ringkasan dan rekomendasi Generative AI
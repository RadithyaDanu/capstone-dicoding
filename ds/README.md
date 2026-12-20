## Kamus Data (`firaza_tiktok_analytics_clean.csv`)

Dataset berjumlah **98.045 baris × 58 kolom** yang mencakup atribut konten, produk, kreator, serta metrik performa pemasaran TikTok Shop UMKM Firaza.

| Kelompok Domain           | Nama Kolom                   | Pengertian                                                           |
| :------------------------ | :--------------------------- | :------------------------------------------------------------------- |
| **Identitas & Audit**     | `record_id`                  | ID unik baris rekaman data                                           |
| **Identitas & Audit**     | `video_id`                   | ID unik setiap konten video TikTok                                   |
| **Identitas & Audit**     | `data_quality_flag`          | Penanda validitas kualitas data (`1` = valid)                        |
| **Dimensi Waktu**         | `date`                       | Tanggal pencatatan/publikasi konten                                  |
| **Dimensi Waktu**         | `year_month`                 | Tahun dan bulan publikasi (`YYYY-MM`)                                |
| **Dimensi Waktu**         | `month`                      | Bulan publikasi konten                                               |
| **Dimensi Waktu**         | `week`                       | Minggu ke- dalam tahun publikasi                                     |
| **Dimensi Waktu**         | `day_of_week`                | Nama hari saat konten diunggah                                       |
| **Dimensi Waktu**         | `upload_time_bucket`         | Kelompok rentang jam unggah konten                                   |
| **Kanal & Trafik**        | `marketing_channel`          | Kanal pemasaran utama (`Affiliate`, `Seller Content`, `Ads`)         |
| **Kanal & Trafik**        | `traffic_source`             | Sumber trafik yang mendatangkan tayangan/transaksi                   |
| **Atribut Produk**        | `product_category`           | Kategori produk UMKM Firaza                                          |
| **Atribut Produk**        | `product_name`               | Nama produk Firaza yang dipromosikan                                 |
| **Atribut Produk**        | `product_price_idr`          | Harga produk dalam Rupiah (IDR)                                      |
| **Atribut Produk**        | `product_rating`             | Skor rating ulasan produk                                            |
| **Profil Kreator**        | `creator_id`                 | ID unik kreator pembuat konten                                       |
| **Profil Kreator**        | `creator_tier`               | Tingkatan kreator (`Nano`, `Micro`, `Mid-Tier`, `Macro`, `Mega`)     |
| **Profil Kreator**        | `creator_followers`          | Total jumlah _followers_ kreator                                     |
| **Profil Kreator**        | `creator_commission_rate`    | Persentase tarif komisi afiliasi kreator                             |
| **Konten & Hook**         | `video_length_seconds`       | Durasi video dalam satuan detik                                      |
| **Konten & Hook**         | `hook_type`                  | Jenis strategi pembuka video pada 3 detik pertama                    |
| **Konten & Hook**         | `hook_first_3_seconds_score` | Skor daya tarik pembuka video 3 detik pertama (0–100)                |
| **Jangkauan & Interaksi** | `video_views`                | Total jumlah tayangan (_views_) video                                |
| **Jangkauan & Interaksi** | `unique_viewers`             | Total jumlah penonton unik video                                     |
| **Jangkauan & Interaksi** | `likes`                      | Total jumlah _likes_ pada video                                      |
| **Jangkauan & Interaksi** | `comments`                   | Total jumlah komentar pada video                                     |
| **Jangkauan & Interaksi** | `shares`                     | Total jumlah video dibagikan (_shares_)                              |
| **Jangkauan & Interaksi** | `saves`                      | Total jumlah video disimpan (_saves_)                                |
| **Jangkauan & Interaksi** | `engagements`                | Total keseluruhan interaksi audiens                                  |
| **Jangkauan & Interaksi** | `engagement_rate`            | Persentase total interaksi terhadap `video_views`                    |
| **Retensi Video**         | `average_watch_percentage`   | Rata-rata persentase durasi video yang ditonton                      |
| **Retensi Video**         | `full_video_completion_rate` | Persentase penonton yang menonton video sampai habis                 |
| **Funnel & Konversi**     | `product_views`              | Total tayangan halaman produk dari video                             |
| **Funnel & Konversi**     | `product_clicks`             | Total jumlah klik tautan produk pada video                           |
| **Funnel & Konversi**     | `ctr_pct`                    | Persentase rasio klik terhadap tayangan (_Click-Through Rate_)       |
| **Funnel & Konversi**     | `cvr_pct`                    | Persentase rasio konversi pesanan terhadap klik (_Conversion Rate_)  |
| **Finansial & Transaksi** | `orders`                     | Total jumlah pesanan/transaksi produk                                |
| **Finansial & Transaksi** | `gmv_idr`                    | Total nilai penjualan kotor dalam Rupiah (_Gross Merchandise Value_) |
| **Finansial & Transaksi** | `campaign_spend_idr`         | Total biaya iklan berbayar dalam Rupiah                              |
| **Finansial & Transaksi** | `affiliate_commission_idr`   | Total biaya komisi afiliasi dalam Rupiah                             |
| **Finansial & Transaksi** | `roas`                       | Rasio pendapatan kotor terhadap biaya iklan (_Return on Ad Spend_)   |
| **Target Klasifikasi**    | `performance_tier`           | Kelas performa konten (`Low`, `Medium`, `High`)                      |

---

## Pertanyaan Bisnis & Penggunaan Kolom EDA

| No    | Pertanyaan Bisnis                                                                                                                                                      | Kolom yang Digunakan                                                                                                                                                             |
| :---- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **Efisiensi Kanal Marketing:** Bagaimana perbandingan kontribusi volume pesanan, pendapatan, dan efisiensi biaya antar kanal pemasaran?                                | `marketing_channel`, `traffic_source`, `orders`, `gmv_idr`, `campaign_spend_idr`, `affiliate_commission_idr`, `roas`                                                             |
| **2** | **Paradoks Tier Kreator:** Bagaimana distribusi kelas performa dan skala transaksi pada tiap tingkatan kreator?                                                        | `creator_tier`, `creator_followers`, `performance_tier`, `engagement_rate`, `average_watch_percentage`, `hook_first_3_seconds_score`, `video_views`, `orders`, `gmv_idr`, `roas` |
| **3** | **Kontribusi Kategori Produk:** Kategori produk Firaza mana yang menyumbang pesanan dan pendapatan terbesar serta bagaimana sebaran performanya?                       | `product_category`, `product_name`, `product_price_idr`, `marketing_channel`, `orders`, `gmv_idr`                                                                                |
| **4** | **Efektivitas Hook Konten:** Jenis strategi _hook_ dan kualitas 3 detik pertama seperti apa yang paling efektif mendorong retensi, konversi, dan tier performa tinggi? | `hook_type`, `hook_first_3_seconds_score`, `average_watch_percentage`, `engagement_rate`, `orders`, `gmv_idr`, `performance_tier`                                                |

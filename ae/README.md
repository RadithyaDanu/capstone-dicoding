# Firaza Model API

Layanan FastAPI yang mengklasifikasikan performa konten TikTok Shop menjadi **High / Medium / Low**.

## Latar belakang dan masalah yang diselesaikan

UMKM **Firaza** (produk utama handuk dan sajadah, dijual lewat TikTok Shop, Shopee, website, dan
WhatsApp) menganalisis laporan marketing TikTok Shop (affiliate, video konten seller, iklan) secara manual di spreadsheet.
Prosesnya lambat dan sulit dipakai untuk mengevaluasi strategi karena pemilik ragu konten mana yang tergolong berkinerja tinggi
atau rendah dan apa yang perlu dilakukan berikutnya.

Layanan ini adalah bagian AI dari *TikTok Shop Marketing Analytics Dashboard*:

1. **Model klasifikasi** (XGBoost) menggolongkan tiap konten menjadi High / Medium / Low berdasarkan performanya.
2. **Layanan Gen AI** (Gemini) merangkum data dashboard dan hasil klasifikasi menjadi ringkasan dan rekomendasi dalam bahasa
   yang sederhana, dengan angka yang diverifikasi terhadap data.

## Sumber data, dataset, dan library

| Item | Sumber | Keterangan |
|---|---|---|
| Dataset `firaza_dataset_final.csv` | Dataset sintetis yang dibuat oleh tim Data Science | 98.045 baris, 34 kolom |
| scikit-learn 1.6.1 | https://scikit-learn.org | Pipeline, preprocessing, Random Forest, HistGradientBoosting, metrik |
| XGBoost 2.1.4 | https://xgboost.readthedocs.io | Model terpilih |
| pandas, NumPy, SciPy, joblib | https://pandas.pydata.org, https://numpy.org, https://scipy.org, https://joblib.readthedocs.io | Pengolahan data dan penyimpanan model |
| FastAPI, Pydantic, Uvicorn | https://fastapi.tiangolo.com, https://docs.pydantic.dev, https://www.uvicorn.org | Layanan API dan dokumentasi Swagger/OpenAPI |
| Gemini API + SDK `google-genai` | https://ai.google.dev/gemini-api/docs | LLM untuk ringkasan dan rekomendasi |
| Docker | https://www.docker.com | Pengemasan untuk deployment |

## Dataset dan keseimbangan kelas

Target: `performance_tier` dengan kelas Low, Medium, High. Data dibagi dengan komposisi 80% data latih dan 20% data uji dengan `GroupShuffleSplit`
(`random_state=42`) per `creator_id`, sehingga satu kreator tidak muncul di kedua bagian dan menyebabkan data leakage.

| Bagian | Low | Medium | High | Total |
|---|---|---|---|---|
| Seluruh data | 32.681 (33,33%) | 32.682 (33,33%) | 32.682 (33,33%) | 98.045 |
| Latih | 26.170 (33,45%) | 25.960 (33,19%) | 26.095 (33,36%) | 78.225 |
| Uji | 6.511 (32,85%) | 6.722 (33,91%) | 6.587 (33,23%) | 19.820 |

**Kesimpulan**: dataset seimbang sehingga oversampling tidak diperlukan. Sebagai pengaman bila data riil tidak seimbang, model tetap dilatih 
dengan bobot kelas seimbang: `class_weight="balanced"` untuk Random Forest dan HistGradientBoosting, serta `sample_weight` seimbang untuk XGBoost.

## Perbandingan model

Tiga model dibandingkan dengan metrik, split, dan pipeline yang sama (F1-macro sebagai metrik utama, akurasi sebagai pelengkap).

| Model | CV F1-macro | Akurasi uji | F1-macro uji | F1 latih | Selisih latih-uji |
|---|---|---|---|---|---|
| HistGradientBoosting | 0,9030 | 0,9156 | 0,9161 | 0,9466 | 0,0305 |
| XGBoost | 0,9057 | 0,9131 | 0,9136 | 0,9576 | 0,0440 |
| Random Forest | 0,8764 | 0,8909 | 0,8917 | 0,9516 | 0,0599 |

**Alasan memilih XGBoost:** Karena hasil evaluasi model XGBoost dan HistGradientBoosting mirip dan lebih tinggi dari Random Forest, jadi bias pemilihan ini kecil dan saya memutuskan untuk memilih model XGBoost.

## Peningkatan kinerja: penyetelan hyperparameter

Teknik yang dipakai: hyperparameter tuning dengan `RandomizedSearchCV` (8 kombinasi per model, metrik F1-macro, GroupKFold), 
lalu model dilatih ulang pada seluruh data latih. Parameter terbaik XGBoost: `max_depth=8`, `learning_rate=0,06`,
`subsample=0,9`, `colsample_bytree=0,9`, `min_child_weight=5` (300 pohon).

**Pengaruhnya**, dibandingkan dengan parameter bawaan library pada pipeline dan split yang sama:

| Model | F1 uji (bawaan) | F1 uji (tuning) | Perubahan | Selisih latih-uji (bawaan → tuning) |
|---|---|---|---|---|
| Random Forest | 0,8596 | 0,8917 | +0,0321 | 0,1404 → 0,0599 |
| HistGradientBoosting | 0,9140 | 0,9161 | +0,0021 | 0,0517 → 0,0305 |
| XGBoost | 0,9138 | 0,9136 | -0,0002 | 0,0704 → 0,0440 |

Tuning sangat membantu Random Forest, tetapi tidak menaikkan skor uji XGBoost dan HistGradientBoosting, 
yang sudah mendekati batasnya pada parameter bawaan. Pada keduanya tuning terutama mengurangi overfitting, bukan menaikkan akurasi.
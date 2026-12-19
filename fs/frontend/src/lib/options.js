// Daftar pilihan dropdown. Harus SAMA dengan kategori yang dikenal model (GET /model/info -> allowed_categories).
// Kalau model dilatih ulang dengan kategori baru, perbarui daftar ini.
export const CATEGORIES = {
  "shopping_event_group": [
    "Reguler",
    "Black Friday",
    "Cyber Monday",
    "Momen Akhir Tahun"
  ],
  "marketing_channel": [
    "Seller Content",
    "Affiliate",
    "Ads"
  ],
  "product_category": [
    "Gift Set",
    "Hampers Lebaran",
    "Handuk Bordir",
    "Sajadah Custom"
  ],
  "creator_tier": [
    "Nano",
    "Micro",
    "Mid-Tier",
    "Macro",
    "Mega"
  ],
  "video_format": [
    "Before & After",
    "Comedy",
    "Comparison",
    "Lifestyle",
    "Other",
    "Problem-Solution",
    "Product Demo",
    "Reaction",
    "Review",
    "Storytelling",
    "Testimonial",
    "Trend",
    "Tutorial",
    "Unboxing"
  ],
  "hook_type": [
    "Before & After",
    "Challenge",
    "Comparison",
    "Curiosity",
    "Demonstration",
    "Discount",
    "Problem",
    "Product Reveal",
    "Question",
    "Shock",
    "Social Proof",
    "Story",
    "Trend",
    "Urgency"
  ],
  "upload_time_bucket": [
    "00:00-05:59",
    "06:00-11:59",
    "12:00-15:59",
    "16:00-18:59",
    "19:00-23:59"
  ]
}

export const FIELD_LABELS = {
  shopping_event_group: 'Periode belanja',
  marketing_channel: 'Kanal pemasaran',
  product_category: 'Kategori produk',
  creator_tier: 'Tingkat kreator',
  video_format: 'Format video',
  hook_type: 'Jenis hook',
  upload_time_bucket: 'Jam unggah',
  creator_followers: 'Followers kreator',
  campaign_spend_idr: 'Biaya kampanye (Rp)',
  video_length_seconds: 'Durasi video (detik)',
  video_views: 'Views video',
  engagement_rate: 'Engagement rate (%)',
  product_views: 'Views halaman produk',
  product_clicks: 'Klik produk',
}

// Batas sama dengan validasi di layanan model dan backend
export const NUMBER_FIELDS = [
  { name: 'creator_followers', min: 0, step: 1 },
  { name: 'campaign_spend_idr', min: 0, step: 1 },
  { name: 'video_length_seconds', min: 1, max: 600, step: 1 },
  { name: 'video_views', min: 0, step: 1 },
  { name: 'engagement_rate', min: 0, max: 100, step: 0.01 },
  { name: 'product_views', min: 0, step: 1 },
  { name: 'product_clicks', min: 0, step: 1 },
]

// Contoh isian: tiga konten asli dari dataset yang diprediksi model sesuai labelnya
export const PRESETS = {
  "Low": {
    "shopping_event_group": "Reguler",
    "marketing_channel": "Affiliate",
    "product_category": "Hampers Lebaran",
    "creator_tier": "Micro",
    "video_format": "Comedy",
    "hook_type": "Discount",
    "upload_time_bucket": "06:00-11:59",
    "creator_followers": 10000,
    "campaign_spend_idr": 0,
    "video_length_seconds": 15,
    "video_views": 13846,
    "engagement_rate": 11.75,
    "product_views": 1775,
    "product_clicks": 112
  },
  "Medium": {
    "shopping_event_group": "Reguler",
    "marketing_channel": "Affiliate",
    "product_category": "Hampers Lebaran",
    "creator_tier": "Mid-Tier",
    "video_format": "Comparison",
    "hook_type": "Challenge",
    "upload_time_bucket": "19:00-23:59",
    "creator_followers": 100000,
    "campaign_spend_idr": 0,
    "video_length_seconds": 120,
    "video_views": 40018,
    "engagement_rate": 13.41,
    "product_views": 1135,
    "product_clicks": 1089
  },
  "High": {
    "shopping_event_group": "Reguler",
    "marketing_channel": "Affiliate",
    "product_category": "Sajadah Custom",
    "creator_tier": "Micro",
    "video_format": "Storytelling",
    "hook_type": "Shock",
    "upload_time_bucket": "16:00-18:59",
    "creator_followers": 6554,
    "campaign_spend_idr": 0,
    "video_length_seconds": 30,
    "video_views": 17509,
    "engagement_rate": 24.2,
    "product_views": 556,
    "product_clicks": 556
  }
}

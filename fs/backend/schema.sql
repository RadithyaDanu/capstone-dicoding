CREATE TABLE IF NOT EXISTS uploads (
  id SERIAL PRIMARY KEY,
  filename TEXT NOT NULL,
  file_hash TEXT,
  row_count INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS marketing_data (
  id BIGSERIAL PRIMARY KEY,
  upload_id INTEGER NOT NULL REFERENCES uploads(id) ON DELETE CASCADE,
  record_id TEXT NOT NULL,
  report_date DATE NOT NULL,
  channel TEXT NOT NULL,
  shopping_event_group TEXT,
  affiliate_flag SMALLINT,
  product_id TEXT,
  product_name TEXT,
  product_category TEXT,
  creator_id TEXT,
  creator_tier TEXT,
  creator_followers BIGINT,
  campaign_spend_idr NUMERIC,
  video_format TEXT,
  hook_type TEXT,
  hook_first_3_seconds_score NUMERIC,
  video_length_seconds NUMERIC,
  video_length_bucket TEXT,
  upload_time_bucket TEXT,
  video_views BIGINT,
  engagements BIGINT,
  engagement_rate NUMERIC,
  product_views BIGINT,
  product_clicks BIGINT,
  average_watch_time_seconds NUMERIC,
  average_watch_percentage NUMERIC,
  orders BIGINT,
  gmv_idr NUMERIC,
  roas NUMERIC,
  affiliate_commission_idr NUMERIC,
  performance_tier TEXT
);

CREATE INDEX IF NOT EXISTS idx_marketing_upload_date ON marketing_data (upload_id, report_date);
CREATE INDEX IF NOT EXISTS idx_marketing_upload_channel ON marketing_data (upload_id, channel);

CREATE TABLE IF NOT EXISTS classification_results (
  id SERIAL PRIMARY KEY,
  upload_id INTEGER REFERENCES uploads(id) ON DELETE CASCADE,
  content_id TEXT,
  label TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_summaries (
  id SERIAL PRIMARY KEY,
  upload_id INTEGER REFERENCES uploads(id) ON DELETE CASCADE,
  filters JSONB,
  summary TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
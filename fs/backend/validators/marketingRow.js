const Joi = require('joi');

const CHANNEL_MAP = { 'Seller Content': 'seller_content', Affiliate: 'affiliate', Ads: 'ads' };
const REQUIRED_COLUMNS = ['record_id', 'date', 'marketing_channel', 'campaign_spend_idr', 'video_views', 'orders', 'gmv_idr'];

const str = Joi.string().trim().empty('');
const int = Joi.number().integer().min(0).empty('');
const num = Joi.number().min(0).empty('');

const rowSchema = Joi.object({
  record_id: str.required(),
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required()
    .messages({ 'string.pattern.base': 'date harus berformat YYYY-MM-DD' }),
  marketing_channel: Joi.string().valid(...Object.keys(CHANNEL_MAP)).required(),
  affiliate_flag: Joi.number().valid(0, 1).empty(''),
  shopping_event_group: str,
  product_id: str,
  product_name: str,
  product_category: str,
  creator_id: str,
  creator_tier: str,
  creator_followers: int,
  campaign_spend_idr: num.required(),
  video_format: str,
  hook_type: str,
  hook_first_3_seconds_score: num,
  video_length_seconds: num,
  video_length_bucket: str,
  upload_time_bucket: str,
  video_views: int.required(),
  engagements: int,
  engagement_rate: num,
  product_views: int,
  product_clicks: int,
  average_watch_time_seconds: num,
  average_watch_percentage: num,
  orders: int.required(),
  gmv_idr: num.required(),
  roas: num,
  affiliate_commission_idr: num,
  performance_tier: Joi.string().valid('High', 'Medium', 'Low').empty(''),
}).unknown(true);

module.exports = { REQUIRED_COLUMNS, CHANNEL_MAP, rowSchema };
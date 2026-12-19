const Joi = require('joi');

const date = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/);

const classifyBodySchema = Joi.object({
  upload_id: Joi.number().integer().min(1).required(),
  start_date: date,
  end_date: date,
  channel: Joi.string().valid('affiliate', 'seller_content', 'ads'),
});

const classifyQuerySchema = Joi.object({
  upload_id: Joi.number().integer().min(1).required(),
});

// Input satu konten untuk /classify/predict. views_per_follower TIDAK dikirim: dihitung oleh layanan model.
const cat = Joi.string().trim().min(1).max(60).required();
const intMin0 = Joi.number().integer().min(0).required();

const predictBodySchema = Joi.object({
  shopping_event_group: cat,
  marketing_channel: cat,
  product_category: cat,
  creator_tier: cat,
  video_format: cat,
  hook_type: cat,
  upload_time_bucket: cat,
  creator_followers: intMin0,
  campaign_spend_idr: intMin0,
  video_length_seconds: Joi.number().integer().min(1).max(600).required(),
  video_views: intMin0,
  engagement_rate: Joi.number().min(0).max(100).required(),
  product_views: intMin0,
  product_clicks: intMin0,
}).options({ stripUnknown: true });

module.exports = { classifyBodySchema, classifyQuerySchema, predictBodySchema };

const Joi = require('joi');

const date = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/);

const insightsBodySchema = Joi.object({
  upload_id: Joi.number().integer().min(1).required(),
  start_date: date,
  end_date: date,
  channel: Joi.string().valid('affiliate', 'seller_content', 'ads'),
  refresh: Joi.boolean().default(false), // true = abaikan hasil tersimpan, minta ringkasan baru
});

const insightsQuerySchema = Joi.object({
  upload_id: Joi.number().integer().min(1).required(),
});

module.exports = { insightsBodySchema, insightsQuerySchema };

const Joi = require('joi');

const REQUIRED_COLUMNS = ['report_date', 'channel', 'content_id', 'views', 'gmv'];

const rowSchema = Joi.object({
  report_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required()
    .messages({ 'string.pattern.base': 'report_date harus berformat YYYY-MM-DD' }),
  channel: Joi.string().valid('affiliate', 'seller_content', 'ads').required(),
  content_id: Joi.string().trim().required(),
  views: Joi.number().integer().min(0).required(),
  gmv: Joi.number().min(0).required(),
}).unknown(true);

module.exports = { REQUIRED_COLUMNS, rowSchema };
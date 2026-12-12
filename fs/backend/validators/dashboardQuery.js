const Joi = require('joi');

const dashboardQuerySchema = Joi.object({
  upload_id: Joi.number().integer().min(1).required(),
  start_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
  end_date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
  channel: Joi.string().valid('affiliate', 'seller_content', 'ads'),
});

module.exports = { dashboardQuerySchema };
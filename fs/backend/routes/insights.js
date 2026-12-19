const router = require('express').Router();
const { runInsights, getInsights } = require('../controllers/insightsController');

router.get('/', getInsights);
router.post('/', runInsights);

module.exports = router;

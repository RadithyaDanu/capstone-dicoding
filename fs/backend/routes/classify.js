const router = require('express').Router();
const { runClassification, getClassification, predictOne } = require('../controllers/classifyController');

router.get('/', getClassification);
router.post('/', runClassification);
router.post('/predict', predictOne);

module.exports = router;

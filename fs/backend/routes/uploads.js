const router = require('express').Router();
const upload = require('../middleware/upload');
const { createUpload, listUploads, getUpload } = require('../controllers/uploadsController');

router.get('/', listUploads);
router.get('/:id', getUpload);
router.post('/', upload.single('file'), createUpload);

module.exports = router;
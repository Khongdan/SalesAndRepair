const express = require('express');
const importController = require('../controllers/import.controller');
const authenticate = require('../middleware/auth.middleware');
const { uploadImportFile } = require('../middleware/importUpload.middleware');

const router = express.Router();

router.use(authenticate);

// Tải file mẫu Excel / JSON / CSV
router.get('/:entity/template', importController.downloadTemplate);

// Xem trước dữ liệu trước khi lưu (nhận file multipart HOẶC JSON body)
router.post('/:entity/preview', (req, res, next) => {
  if (req.is('multipart/form-data')) return uploadImportFile(req, res, next);
  return next();
}, importController.previewImport);

// Thực thi nhập hàng loạt (nhận file multipart HOẶC JSON body)
router.post('/:entity', (req, res, next) => {
  if (req.is('multipart/form-data')) return uploadImportFile(req, res, next);
  return next();
}, importController.executeImport);

module.exports = router;

/**
 * Multer memory upload cho file nhập hàng loạt (Excel .xlsx, JSON, CSV).
 * Giới hạn 10MB, giữ trong RAM để parse trực tiếp không cần ghi file tạm.
 */
const multer = require('multer');
const ApiError = require('../utils/apiError');

const ALLOWED_EXTS = ['.xlsx', '.xlsm', '.json', '.csv', '.tsv', '.txt'];

const uploadImportFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    const name = (file.originalname || '').toLowerCase();
    const ok = ALLOWED_EXTS.some((ext) => name.endsWith(ext));
    if (!ok) {
      return cb(new ApiError(400, 'Chỉ hỗ trợ định dạng Excel (.xlsx), JSON (.json) hoặc CSV (.csv)'));
    }
    return cb(null, true);
  },
}).single('file');

module.exports = { uploadImportFile };

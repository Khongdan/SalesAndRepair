const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/response');
const { parseIncomingData } = require('../utils/importParser');
const bulkImportService = require('../services/bulkImport.service');

/**
 * GET /api/imports/:entity/template?format=xlsx|json|csv
 * Tải file mẫu Excel/JSON/CSV sẵn tiêu đề tiếng Việt và dữ liệu ví dụ.
 */
const downloadTemplate = asyncHandler(async (req, res) => {
  const { entity } = req.params;
  const format = (req.query.format || 'xlsx').toLowerCase();
  const tpl = await bulkImportService.generateTemplate(entity, format);
  res.setHeader('Content-Type', tpl.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${tpl.filename}"`);
  return res.send(tpl.body);
});

/**
 * POST /api/imports/:entity/preview
 * Nhận file (multipart) hoặc chuỗi JSON/CSV/TSV (body.text) → trả về danh sách
 * dòng đã chuẩn hóa để giao diện hiển thị bảng xem trước trước khi lưu DB.
 */
const previewImport = asyncHandler(async (req, res) => {
  const { entity } = req.params;
  const spec = bulkImportService.getEntitySpec(entity);
  const rawRows = await parseIncomingData({
    file: req.file,
    text: req.body?.text,
    format: req.body?.format,
    rows: req.body?.rows,
  });
  const normalized = bulkImportService.normalizeRows(entity, rawRows);
  return success(res, {
    total: normalized.length,
    columns: spec.columns,
    rows: normalized,
  }, `Đã đọc ${normalized.length} dòng dữ liệu`);
});

/**
 * POST /api/imports/:entity
 * Thực thi nhập hàng loạt từ file upload, chuỗi text hoặc mảng rows đã xem trước.
 */
const executeImport = asyncHandler(async (req, res) => {
  const { entity } = req.params;
  const rawRows = await parseIncomingData({
    file: req.file,
    text: req.body?.text,
    format: req.body?.format,
    rows: req.body?.rows,
  });
  const result = await bulkImportService.executeImport(entity, rawRows, {
    mode: req.body?.mode,
    performedBy: req.user?.userId || 1,
  });
  return success(
    res,
    result,
    `Hoàn tất nhập dữ liệu: thành công ${result.succeeded}/${result.total}${result.failed > 0 ? `, lỗi ${result.failed}` : ''}`,
  );
});

module.exports = { downloadTemplate, previewImport, executeImport };

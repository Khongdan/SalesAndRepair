const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/response');
const { toCsv } = require('../utils/csv');
const warrantyService = require('../services/warranty.service');
const { logActivity } = require('../services/activityLog.service');

const listRecentWarranties = asyncHandler(async (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const data = await warrantyService.listRecent(limit);
  return success(res, data, 'Lấy danh sách bảo hành thành công');
});

const searchWarranty = asyncHandler(async (req, res) => {
  const { q } = req.query;
  if (!q || !q.trim()) {
    const recent = await warrantyService.listRecent(50);
    return success(res, recent, 'Lấy danh sách bảo hành gần đây');
  }
  const data = await warrantyService.search(q);
  return success(res, data, 'Tra cứu bảo hành thành công');
});

const createWarranty = asyncHandler(async (req, res) => {
  const created = await warrantyService.createManualWarranty({
    ...req.body,
    createdBy: req.user?.userId,
  });
  logActivity({
    userId: req.user?.userId,
    action: 'CREATE_WARRANTY',
    targetTable: 'ManualWarranties',
    targetId: created.ManualWarrantyID,
    description: `Thêm bảo hành ${created.WarrantyCode} — ${req.body.customerName} (${req.body.itemName})`,
  });
  return success(res, created, 'Thêm thông tin bảo hành thành công', 201);
});

const deleteWarranty = asyncHandler(async (req, res) => {
  await warrantyService.deleteManualWarranty(req.params.id);
  logActivity({
    userId: req.user?.userId,
    action: 'DELETE_WARRANTY',
    targetTable: 'ManualWarranties',
    targetId: Number(req.params.id),
    description: `Xóa bản ghi bảo hành #${req.params.id}`,
  });
  return success(res, null, 'Đã xóa bản ghi bảo hành');
});

const getExpiringWarranties = asyncHandler(async (req, res) => {
  const { days, format } = req.query;
  const data = await warrantyService.getExpiring({ days: Number(days) || 30 });

  if (format === 'csv') {
    const csv = toCsv(data);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bao-hanh-sap-het-han.csv"');
    return res.send('\uFEFF' + csv);
  }

  return success(res, data, 'Lấy danh sách bảo hành sắp hết hạn thành công');
});

module.exports = {
  listRecentWarranties,
  searchWarranty,
  createWarranty,
  deleteWarranty,
  getExpiringWarranties,
};

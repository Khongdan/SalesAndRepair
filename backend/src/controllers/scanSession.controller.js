const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/apiError');
const { success } = require('../utils/response');
const { getDefaultManager } = require('../services/scanSession.service');

const createSession = asyncHandler(async (req, res) => {
  const session = getDefaultManager().createSession();
  return success(res, session, 'Tạo phiên quét điện thoại thành công', 201);
});

const getSession = asyncHandler(async (req, res) => {
  const info = getDefaultManager().getSessionInfo(req.params.sessionId);
  if (!info) throw new ApiError(404, 'Phiên quét không tồn tại hoặc đã hết hạn');
  return success(res, info, 'Lấy thông tin phiên quét thành công');
});

const streamSession = (req, res, next) => {
  const attached = getDefaultManager().attachSseClient(req.params.sessionId, res);
  if (!attached) {
    return next(new ApiError(404, 'Phiên quét không tồn tại hoặc đã hết hạn'));
  }
  return undefined;
};

const phonePing = asyncHandler(async (req, res) => {
  const { phoneId, status } = req.body || {};
  const info = getDefaultManager().recordPhonePing(req.params.sessionId, { phoneId, status });
  if (!info) throw new ApiError(404, 'Phiên quét không tồn tại hoặc đã hết hạn');
  return success(res, info, 'Cập nhật trạng thái điện thoại thành công');
});

const submitScan = asyncHandler(async (req, res) => {
  const { rawCode, phoneId } = req.body || {};
  const result = await getDefaultManager().submitScan(req.params.sessionId, { rawCode, phoneId });
  if (!result) throw new ApiError(404, 'Phiên quét không tồn tại hoặc đã hết hạn');
  return success(res, result, 'Đã xử lý mã quét');
});

const closeSession = asyncHandler(async (req, res) => {
  getDefaultManager().closeSession(req.params.sessionId, 'user_closed');
  return success(res, {}, 'Đã đóng phiên quét');
});

module.exports = {
  createSession,
  getSession,
  streamSession,
  phonePing,
  submitScan,
  closeSession,
};

/**
 * Chế độ gia đình — không yêu cầu đăng nhập.
 * Tự động gắn người dùng mặc định (UserID = 1, ADMIN) vào req.user để mọi
 * bảng có khóa ngoại CreatedBy / PerformedBy / UploadedBy / ActivityLogs
 * vẫn hoạt động bình thường không lỗi.
 */
const DEFAULT_USER = {
  userId: Number(process.env.DEFAULT_USER_ID || 1),
  username: 'admin',
  fullName: 'Quản lý cửa hàng',
  roleId: 1,
  roleName: 'ADMIN',
};

function authenticate(req, res, next) {
  req.user = DEFAULT_USER;
  next();
}

module.exports = authenticate;

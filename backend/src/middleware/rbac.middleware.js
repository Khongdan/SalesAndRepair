/**
 * Chế độ gia đình — không phân quyền đăng nhập, cho phép toàn bộ thao tác.
 */
function authorize() {
  return (req, res, next) => {
    next();
  };
}

module.exports = authorize;

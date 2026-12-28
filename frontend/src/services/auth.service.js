// Chế độ gia đình — không còn chức năng đăng nhập / đăng xuất.
const DEFAULT_USER = {
  userId: 1,
  username: 'admin',
  fullName: 'Quản lý cửa hàng',
  roleName: 'ADMIN',
};

export function getCurrentUser() {
  return DEFAULT_USER;
}

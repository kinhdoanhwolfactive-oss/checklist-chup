# Checklist chụp Wolf Active

Danh sách góc chụp cho quần áo Wolf Active: chọn sản phẩm, chụp lần lượt theo ảnh mẫu, tick theo từng màu.

Trang tĩnh, không cần cài đặt. Mở `index.html` qua một máy chủ web bất kỳ hoặc GitHub Pages.

| File | Nội dung |
|---|---|
| `index.html` | Giao diện |
| `app.js` | Chức năng |
| `cloud.js`, `supabase.sql` | Đăng nhập và lưu chung |
| `shots.js` | Loại đồ, danh sách góc chụp, thông số máy, cách đặt tên file |
| `samples.js` | Ảnh mẫu cho từng góc |
| `catalog.json` | Mã sản phẩm lấy từ wolfactive.vn ngày 30/12/2026 |
| `atlas.js`, `a/` | Ảnh sản phẩm và ảnh mẫu, gộp thành tấm ghép |

## Lưu chung cho team

Bản web lưu chung qua Supabase. Chưa đăng nhập thì chỉ xem được danh sách góc chụp có sẵn.

- `supabase.sql`: bảng dữ liệu và luật quyền, chạy một lần trong SQL Editor.
- `cloud.js`: kết nối, đăng nhập, tải ảnh. Địa chỉ dự án và khoá publishable điền ở dòng `CFG`. Không dán khoá secret vào đây.

Thêm người: Supabase, Authentication, Users, Add user, Create new user, điền email và mật khẩu, bật Auto Confirm User. Họ tự đổi mật khẩu ở nút Tài khoản trên web.
Bớt người: xoá người đó cũng trong mục Users.
Luôn tắt "Allow new users to sign up", vì ai đăng nhập được cũng sửa được dữ liệu.

Gói miễn phí tự tạm dừng khi khoảng một tuần ít hoạt động. Vào Supabase bấm Resume project là chạy lại, dữ liệu còn nguyên.

Ảnh sản phẩm thuộc Wolf Active.

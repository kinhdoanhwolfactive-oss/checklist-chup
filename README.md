# Checklist chụp và quay Wolf Active

Danh sách góc chụp và cảnh quay cho đồ Wolf Active, chia theo Nam, Nữ, Phụ kiện như wolfactive.vn. Team thêm, sửa, xoá loại đồ, góc và ảnh mẫu ngay trên trang, tick theo từng mã và từng màu.

Trang tĩnh, không cần cài đặt. Sửa file `.js` hay `.json` nào thì tăng số `?v=` trong `index.html` và `app.js`, để máy của team không dùng bản cũ trong bộ nhớ đệm.

 Mở `index.html` qua một máy chủ web bất kỳ hoặc GitHub Pages.

| File | Nội dung |
|---|---|
| `index.html` | Giao diện |
| `app.js` | Chức năng |
| `shots.js` | Loại đồ, góc chụp, cảnh quay, thông số máy, cách đặt tên file |
| `samples.js`, `atlas.js`, `a/` | Ảnh mẫu và ảnh sản phẩm, gộp thành tấm ghép |
| `goc.json` | Ảnh gốc đầy đủ trên wolfactive.vn, dùng khi bấm xem full |
| `catalog.json` | Mã sản phẩm lấy từ wolfactive.vn ngày 30/12/2026 |
| `cloud.js` | Đăng nhập, tài khoản, lưu chung |
| `team.js` | Trang Quản lý của admin |
| `supabase.sql` | Bảng dữ liệu và luật quyền |
| `tai-khoan.ts` | Hàm máy chủ tạo, xoá tài khoản |

## Tài khoản

- **Admin**: thấy mục Quản lý. Duyệt, tạo, đặt lại mật khẩu, kick, đổi mã team. Khi chạy `supabase.sql`, tài khoản có sớm nhất được làm admin nếu chưa ai là admin.
- **Tạm khoá**: chỉ xem, nhập mã team cũng không vào lại được cho tới khi admin mở.
- **Đã duyệt**: thêm, sửa, xoá loại đồ, góc, ảnh và tick.
- **Chờ duyệt, hoặc chưa đăng nhập**: chỉ xem danh sách có sẵn, không thấy phần team đã sửa.

Team tự tạo tài khoản ở nút Đăng nhập bằng họ tên, vị trí, mật khẩu và mã team. Đúng mã thì được duyệt ngay, không có mã thì chờ admin. Lần sau đăng nhập bằng tên và mật khẩu.

## Cài lên Supabase

1. Authentication, Users, Add user: tạo tài khoản của chủ trang trước.
2. SQL Editor: chạy `supabase.sql`. Chạy lại không mất dữ liệu.
3. Edge Functions: tạo hàm tên `tai-khoan`, dán `tai-khoan.ts`, để nguyên "Verify JWT". Hàm tự kiểm tra quyền của người gọi.
4. Authentication: luôn tắt "Allow new users to sign up". Tạo tài khoản chỉ đi qua hàm `tai-khoan`.
5. `cloud.js`: điền địa chỉ dự án và khoá publishable ở dòng `CFG`. Không dán khoá secret vào đây.

Gói miễn phí tự tạm dừng khi khoảng một tuần ít hoạt động. Vào Supabase bấm Resume project là chạy lại, dữ liệu còn nguyên.

Ảnh sản phẩm thuộc Wolf Active.

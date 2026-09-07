# Quản Lý Hóa Đơn v2.1

Ứng dụng desktop Windows quản lý hóa đơn, lưu dữ liệu JSON cục bộ và hoạt động hoàn toàn offline sau khi cài đặt.

## Đăng nhập và thiết lập lần đầu

Khi dữ liệu chưa có người dùng, ứng dụng hiển thị **Thiết lập Quản trị viên**. Nhập họ tên, username và mật khẩu tối thiểu 8 ký tự. Tài khoản đầu tiên nhận vai trò `super_admin`; ứng dụng không có mật khẩu mặc định hay mật khẩu hard-code.

Sau khi đã có Super Admin, người dùng đăng nhập bằng username và mật khẩu. Có thể bật/tắt tự đăng ký trong **Cài đặt**. Tài khoản tự đăng ký luôn nhận vai trò **Nhân viên**, không được tự chọn quyền quản trị. Mật khẩu được hash bằng bcryptjs với cost 12 và không bao giờ trả về renderer.

Header và cuối sidebar hiển thị người dùng hiện tại. Menu tài khoản hỗ trợ cập nhật họ tên, đổi mật khẩu và đăng xuất.

## Người dùng, vai trò và phân quyền

Ba vai trò mặc định:

- **Super Admin:** toàn bộ quyền; không thể xóa, khóa tài khoản cuối cùng hoặc sửa danh sách quyền.
- **Quản lý:** Dashboard, hóa đơn, doanh thu và xuất backup.
- **Nhân viên:** Dashboard cơ bản; xem, tạo, sửa và in hóa đơn; không được xóa.

Super Admin có thể tạo người dùng, sửa thông tin, gán vai trò, khóa/mở khóa, reset mật khẩu và xóa tài khoản hợp lệ. Màn **Phân quyền** cho phép tạo role tùy chỉnh và chọn permission theo từng nhóm.

Permission được kiểm tra hai lớp: renderer dùng để ẩn menu/nút, Main Process dùng `requirePermission()` để quyết định cuối cùng trước mọi IPC nhạy cảm. Danh sách tập trung tại `src/shared/permissions.js` gồm các nhóm `dashboard.*`, `invoice.*`, `revenue.*`, `backup.*`, `user.*`, `role.*`, `settings.*` và `profile.*`.

## Data schema và migration

`data.json` version 2 gồm:

```json
{
  "version": 2,
  "demoInitialized": true,
  "settings": { "allowRegistration": true },
  "users": [],
  "roles": [],
  "invoices": [],
  "auditLogs": []
}
```

Khi mở dữ liệu version 1, ứng dụng tự thêm settings/users/roles/auditLogs và giữ nguyên toàn bộ `invoices`. Cơ chế ghi `data.tmp.json` → `data.json`, file `data.previous.json` và backup trước restore vẫn được giữ nguyên. Restore hỗ trợ cả backup version 1 và version 2; sau restore ứng dụng đăng xuất để tạo lại session an toàn.

## Yêu cầu

- Windows 10/11
- Node.js 20 trở lên (chỉ cần khi phát triển hoặc build)

## Cài và chạy development

```powershell
npm install
npm run check
npm start
```

## Build bộ cài Windows

```powershell
npm run build
```

Bộ cài được tạo tại `dist/Quản Lý Hóa Đơn Setup 2.1.0.exe`.

## Phân trang

Lịch sử hóa đơn, Người dùng và Phân quyền dùng chung module `src/shared/pagination.js` cùng renderer helper `src/js/pagination.js`. Mặc định hiển thị 10 bản ghi/trang và hỗ trợ 10, 20, 50 hoặc 100 bản ghi/trang.

Ứng dụng luôn tìm kiếm/lọc và sắp xếp toàn bộ kết quả trước, sau đó mới lấy đúng các hàng của trang hiện tại. Khi thay đổi bộ lọc hoặc page size, trang được đưa về 1. Sau CRUD, tổng số trang được tính lại; nếu xóa hàng cuối của trang cuối, ứng dụng tự lùi về trang hợp lệ trước đó. Dashboard vẫn chỉ hiển thị tối đa 7 hóa đơn gần đây và không phân trang.

## Dữ liệu

Dữ liệu không nằm trong thư mục cài đặt. Electron lưu file `data.json` tại thư mục `app.getPath('userData')`, thường là:

```text
C:\Users\<username>\AppData\Roaming\Quan Ly Hoa Don\data.json
```

Đường dẫn chính xác được hiển thị trong trang **Cài đặt** của ứng dụng. Khi ghi, ứng dụng tạo `data.tmp.json` rồi đổi tên để giảm nguy cơ hỏng dữ liệu.

Khi `data.json` chưa tồn tại, bản production khởi tạo từ `data/default-data.json`. File production này không có user, hóa đơn hoặc audit log, tắt đăng ký công khai và chỉ được dùng đúng lần khởi tạo đầu tiên. Dữ liệu runtime đã tồn tại luôn được giữ nguyên khi cập nhật ứng dụng.

Bản development (`npm start`) dùng `app.getPath('userData')/development/data.json`, tách biệt với `data.json` của production. Khi runtime dev chưa tồn tại, file `hoa-don-backup-2026-09-04.json` được dùng làm seed development nếu có; nếu không có thì dùng dữ liệu sạch. Seed development, thư mục runtime dev, dữ liệu test và backup JSON đều bị loại khỏi electron-builder.

## Sao lưu và khôi phục

- Vào **Sao lưu dữ liệu → Xuất dữ liệu**, chọn nơi lưu file JSON.
- Để khôi phục, chọn **Chọn file JSON**, kiểm tra số hóa đơn và xác nhận.
- Trước khi khôi phục, dữ liệu hiện tại tự động được chép thành `data-backup-before-restore.json` trong thư mục dữ liệu.

## In và PDF

Mở hóa đơn rồi chọn **In hóa đơn**. Trong hộp thoại Windows, chọn máy in hoặc **Microsoft Print to PDF** để lưu PDF.

# mindNest Desktop (Tauri)

Ứng dụng desktop Windows cho workspace mindNest. Tauri đóng gói trực tiếp `app/mindnest`, không cần chạy web server cục bộ hoặc runtime JavaScript riêng.

## Yêu cầu

- Windows 10/11, x64
- Node.js 22+
- Rust stable với target MSVC
- Microsoft C++ Build Tools và WebView2 Runtime

## Phát triển và build

```powershell
Set-Location desktop
npm ci
npm run dev
npm run build
```

Installer NSIS và MSI nằm trong `desktop/src-tauri/target/release/bundle/`. Đồng bộ đa thiết bị cần backend cục bộ hoặc API staging/production qua HTTPS. Lần chạy đầu, ứng dụng dùng `http://127.0.0.1:38701/api/v1`.

## Bảo mật

- Access token của phiên desktop được lưu qua Windows Credential Manager bằng lệnh Rust của Tauri; không ghi access token vào `localStorage`.
- Refresh token tiếp tục nằm trong cookie `HttpOnly` của WebView. Khi đăng xuất, ứng dụng gọi API thu hồi cookie và xóa access token trong Credential Manager.
- Nếu Credential Manager không dùng được, ứng dụng báo rõ và giữ access token chỉ trong bộ nhớ phiên hiện tại.
- Tauri không cấp quyền filesystem, shell hoặc updater. CSP giới hạn script và kết nối mạng.
- Ghi chú và tùy chọn vẫn dùng lưu trữ cục bộ tương thích trình duyệt.

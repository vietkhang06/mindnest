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
- Tauri không cấp quyền filesystem hoặc shell. Updater chỉ được gọi qua các lệnh native dành riêng cho kiểm tra và cài release đã ký; CSP giới hạn script và kết nối mạng.
- Ghi chú và tùy chọn vẫn dùng lưu trữ cục bộ tương thích trình duyệt.

## Thông báo và cập nhật

- Nhắc việc/lịch và thông báo đồng bộ dùng Windows native toast khi người dùng bật quyền trong mục Lịch. Ứng dụng phải đang chạy để phát nhắc lịch cục bộ.
- App tự kiểm tra bản mới khi mở; người dùng chọn thời điểm cài. Cài xong updater khởi động lại app.
- Release updater được tạo bằng tag `v<version>` và workflow `.github/workflows/desktop-release.yml`. `desktop/src-tauri/tauri.conf.json` version phải trùng tag.
- GitHub Actions repository secret `TAURI_SIGNING_PRIVATE_KEY` chứa private signing key. Chỉ public key được commit vào Tauri config; không đưa private key vào Git hoặc log.
- Bản desktop `0.1.0` phát hành trước updater không tự nâng cấp được. Người dùng cài bản `0.2.0` đầu tiên thủ công; các bản sau có thể update trong app.

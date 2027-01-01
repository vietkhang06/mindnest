# mindNest — Giai đoạn 7: Ứng dụng desktop Tauri

## Đầu vào

- Giao diện workspace dùng chung tại `app/mindnest`.
- Backend xác thực và đồng bộ dùng access token ngắn hạn cùng refresh cookie `HttpOnly`.
- Mục tiêu đóng gói đầu tiên: Windows x64.

## Đầu ra

- Tauri 2 đóng gói giao diện hiện tại thành ứng dụng desktop; không cần bundler frontend hoặc web server cục bộ.
- Một cửa sổ chính có thể thay đổi kích thước, icon Windows, CSP giới hạn và installer NSIS/MSI.
- Tauri không cấp quyền filesystem, shell hay updater.
- Endpoint mặc định là API cục bộ `127.0.0.1:38701`; người dùng có thể đổi sang API HTTPS trong hộp thoại đồng bộ.
- Backend chỉ cho phép các Tauri origin đã cấu hình. Refresh cookie dùng `SameSite=None; Secure` cho đúng Tauri origin; web giữ `SameSite=Lax`.
- Workflow GitHub Actions build installer Windows x64 và lưu artifact 14 ngày.
- Access token desktop được lưu trong Windows Credential Manager thông qua lệnh Rust Tauri. Refresh token vẫn ở cookie `HttpOnly` của WebView. Đăng xuất xóa credential; nếu Credential Manager lỗi, access token chỉ tồn tại trong bộ nhớ phiên và UI báo trạng thái.

## Phát triển

Cần Windows 10/11 x64, Node.js 22+, Rust stable MSVC, Microsoft C++ Build Tools và WebView2 Runtime.

```powershell
Set-Location desktop
npm ci
npm run dev
npm run build
```

Installer `.exe` NSIS và `.msi` nằm tại `desktop/src-tauri/target/release/bundle/`. CI installer có thể tải từ artifact của workflow Windows Desktop.

## Bảo mật và giới hạn

- Sync client gọi `credential_get_access_token`, `credential_set_access_token` và `credential_delete_access_token` qua IPC Tauri; token không được ghi vào `localStorage` hoặc log.
- Credential Manager chỉ lưu access token. Cookie refresh vẫn được WebView quản lý và được gửi kèm request tới API.
- Ứng dụng đánh dấu đăng xuất cục bộ trước khi xóa credential để cookie còn sót khi offline không tự khôi phục phiên ở lần mở tiếp theo.
- CSP giới hạn script cùng origin; kết nối chỉ tới API HTTPS và API loopback.
- Browser Web Notification, cập nhật tự động, ký code/installer, macOS/Linux, deep link native, crash telemetry và tối ưu RAM/startup là phần tiếp theo.
- Workflow hiện tạo artifact CI, chưa phải public release. Installer chưa được ký số.

## Xác minh

- `npm ci` đã cài dependency desktop.
- `npm run tauri -- build --bundles nsis` compile Rust và tạo NSIS `.exe` thành công; bản release hiện tại khoảng 1.82 MiB.
- Lệnh build đầy đủ compile được app và tạo NSIS, nhưng bước MSI cục bộ dừng ở WiX ICE09 vì Windows Installer Service không truy cập được trong môi trường build này.
- Kiểm tra runtime thực tế việc ghi/đọc credential trên máy Windows vẫn cần thao tác đăng nhập trong ứng dụng.

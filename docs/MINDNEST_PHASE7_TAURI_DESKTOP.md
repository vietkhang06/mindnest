# mindNest — Giai đoạn 7: Ứng dụng desktop Tauri

## Đầu vào

- Giao diện workspace dùng chung tại `app/mindnest`.
- Backend xác thực và đồng bộ dùng access token ngắn hạn cùng refresh cookie `HttpOnly`.
- Mục tiêu đóng gói đầu tiên: Windows x64.

## Đầu ra

- Tauri 2 đóng gói giao diện hiện tại thành ứng dụng desktop; không cần bundler frontend hoặc web server cục bộ.
- Một cửa sổ chính có thể thay đổi kích thước, icon Windows, CSP giới hạn và installer NSIS/MSI.
- Tauri không cấp quyền filesystem hoặc shell; updater chỉ được gọi qua hai lệnh native kiểm tra/cài bản đã ký.
- Endpoint mặc định là API cục bộ `127.0.0.1:38701`; người dùng có thể đổi sang API HTTPS trong hộp thoại đồng bộ.
- Backend chỉ cho phép các Tauri origin đã cấu hình. Refresh cookie dùng `SameSite=None; Secure` cho đúng Tauri origin; web giữ `SameSite=Lax`.
- Workflow GitHub Actions build installer Windows x64 và lưu artifact 14 ngày.
- Access token desktop được lưu trong Windows Credential Manager thông qua lệnh Rust Tauri. Refresh token vẫn ở cookie `HttpOnly` của WebView. Đăng xuất xóa credential; nếu Credential Manager lỗi, access token chỉ tồn tại trong bộ nhớ phiên và UI báo trạng thái.
- Windows native toast dùng Tauri notification plugin cho reminder và thông báo sync; quyền được xin khi bật nhắc lịch.
- Tauri updater kiểm tra release khi mở app, hiển thị phiên bản để người dùng xác nhận rồi cài bản đã ký và khởi động lại.
- Release workflow chạy theo tag `v*`, tạo NSIS installer đã ký cùng `latest.json` trên GitHub Releases. App version hiện là `0.2.0`.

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
- Updater cần GitHub Actions secret `TAURI_SIGNING_PRIVATE_KEY`. Workflow release kiểm tra secret và từ chối publish nếu chưa cấu hình.
- Windows installer không có Authenticode code-signing certificate; updater installer được ký bằng Tauri minisign để xác thực tính toàn vẹn.
- Reminder cục bộ chỉ chạy khi app đang mở; native background service chưa được thêm.
- Bản desktop `0.1.0` phát hành trước khi tích hợp updater cần cài lại thủ công lên `0.2.0`; những bản tiếp theo dùng updater.

## Xác minh

- `cargo check --release` compile các lệnh native cùng plugin notification/updater.
- `npm run tauri -- build --bundles nsis` tạo NSIS `.exe` thường; release config tạo NSIS `.exe` và `.exe.sig` có chữ ký.
- GitHub Release workflow đòi hỏi `TAURI_SIGNING_PRIVATE_KEY`; việc đưa khóa vào Actions secret đang chờ chủ repo xác nhận.
- Kiểm tra runtime toast và cài một bản update thực tế cần cài release `0.2.0` rồi phát hành tag kế tiếp.

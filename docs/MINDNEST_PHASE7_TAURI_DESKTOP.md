# mindNest — Giai đoạn 7: Tauri desktop

## Đầu vào

- Giao diện workspace static tại `app/mindnest`.
- API auth/sync dùng bearer token ngắn hạn và refresh cookie HttpOnly.
- Mục tiêu Windows x64 trước; web client tiếp tục dùng chung source.

## Đầu ra đã triển khai

- Tauri 2 shell tại `desktop/src-tauri`, một cửa sổ responsive, không bật plugin filesystem/shell/updater.
- App embed trực tiếp `app/mindnest`; không cần bundler frontend hoặc dev HTTP server.
- Windows icon, restrictive CSP và bundle mục tiêu NSIS + MSI.
- Tauri sync endpoint mặc định về local API `127.0.0.1:38701`; có thể đổi sang API HTTPS từ hộp thoại sync.
- Backend allow-list chính xác cho Tauri origin. Refresh cookie dùng `SameSite=None; Secure` khi request đến từ Tauri để phiên cross-origin tiếp tục refresh; origin web giữ cookie `SameSite=Lax`.
- GitHub Actions build Windows x64 installers và upload artifact 14 ngày.

## Phát triển

Yêu cầu Windows 10/11 x64, Node.js 22+, Rust stable MSVC, Microsoft C++ Build Tools và WebView2 Runtime.

```powershell
Set-Location desktop
npm ci
npm run dev
npm run build
```

File `.exe` NSIS và `.msi` xuất hiện dưới `desktop/src-tauri/target/release/bundle/`. CI installer có thể tải ở artifact của workflow Windows Desktop.

## Bảo mật và giới hạn

- WebView chỉ có default Tauri runtime, không có quyền gọi filesystem, shell hay updater.
- CSP giới hạn script cùng origin; chỉ API HTTPS và local API loopback được fetch.
- Tauri origin được đưa vào backend CORS allow-list; refresh cookie cross-site chỉ áp dụng cho đúng hai origin Tauri `http://tauri.localhost` và `tauri://localhost`.
- UI dùng chung storage tương thích trình duyệt; access token vẫn được giữ theo cơ chế hiện tại của sync client. Keychain/Windows Credential Manager chưa tích hợp.
- Browser Web Notification, updater tự động, ký code/installer, macOS/Linux packages, native deep-links, crash telemetry và tối ưu/đo RAM/startup còn lại.
- Workflow build artifact chưa phải public release; installer chưa được ký số và chưa phát hành GitHub Release.

## Xác minh baseline

- `npm ci` cho desktop đã tạo `package-lock.json` tái lập.
- `npm run build` tạo cả NSIS `.exe` và MSI `.msi` trên máy Windows.
- Backend TypeScript build, frontend JS syntax check, backend readiness và CI Windows installer là các bước xác nhận trước khi kết thúc giai đoạn.

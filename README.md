<div align="center">
  <img src="docs/brand/mindnest-banner.svg" alt="mindNest — a calm space for ideas, learning, and meaningful work" width="100%" />

  <p><strong>Gom ý tưởng. Nuôi tri thức. Làm việc có chủ đích.</strong></p>

  <p>
    <a href="#tổng-quan"><img src="https://img.shields.io/badge/status-active%20development-8CB31D?style=for-the-badge" alt="Active development" /></a>
    <a href="https://github.com/vietkhang06/mindnest/actions/workflows/backend-ci.yml"><img src="https://github.com/vietkhang06/mindnest/actions/workflows/backend-ci.yml/badge.svg" alt="Backend CI status" /></a>
    <img src="https://img.shields.io/badge/UI-Vietnamese%20%7C%20English%20%7C%20Chinese-90AE92?style=for-the-badge" alt="Vietnamese, English, Chinese" />
    <img src="https://img.shields.io/badge/API-TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript API" />
    <img src="https://img.shields.io/badge/data-PostgreSQL%20%2B%20Redis-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL and Redis" />
  </p>

  <p><a href="#bắt-đầu">Bắt đầu</a> · <a href="#tính-năng">Tính năng</a> · <a href="#kiến-trúc">Kiến trúc</a> · <a href="#lộ-trình">Lộ trình</a></p>
</div>

---

## Tổng quan

**mindNest** là không gian làm việc cá nhân kết hợp ghi chú liên kết, sơ đồ tri thức, quản lý dự án, lịch, học tập và đồng bộ đa thiết bị. Sản phẩm bắt đầu từ LeafStudy — một ứng dụng đọc và học ngoại ngữ trên desktop — rồi đang phát triển thành workspace tập trung cho tri thức và công việc.

> Một chiếc tổ gọn gàng cho những ý tưởng đang lớn lên.

### Xem giao diện

<div align="center">
  <img src="docs/design/mindnest-dashboard-dark-v2.png" alt="mindNest dashboard ở chế độ dark" width="82%" />
  <p><em>Dashboard · dark mode</em></p>
</div>

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/design/mindnest-notes-desktop.png" alt="Trình soạn ghi chú mindNest trên desktop" width="100%" /><br/><sub>Ghi chú liên kết · desktop</sub></td>
    <td width="50%" align="center"><img src="docs/design/mindnest-graph-desktop.png" alt="Sơ đồ tri thức mindNest trên desktop" width="100%" /><br/><sub>Sơ đồ tri thức · desktop</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/design/mindnest-dashboard-mobile-final.png" alt="mindNest dashboard trên mobile" width="56%" /><br/><sub>Dashboard · mobile</sub></td>
    <td width="50%" align="center"><img src="docs/design/mindnest-calendar-mobile-final.png" alt="Lịch mindNest trên mobile" width="56%" /><br/><sub>Lịch · mobile</sub></td>
  </tr>
</table>

## Tính năng

### Workspace và tri thức

- Ghi chú Markdown/block với folder, tag, tìm kiếm, backlink và lịch sử phiên bản.
- Canvas sơ đồ tri thức để kéo thả node, nối ghi chú và mở nội dung liên quan.
- Dự án, việc cần làm, lịch cá nhân, nhắc hạn và bảng mật độ thời gian tập trung.
- Dashboard có streak học tập, tiến độ và hoạt động gần đây.

### Học tập

- Bộ thẻ ghi nhớ và ôn tập theo lịch.
- Đọc PDF, tra từ, lưu từ vựng, đánh dấu và theo dõi lịch sử đọc trong ứng dụng LeafStudy đi kèm.
- Giao diện tiếng Việt, tiếng Anh và tiếng Trung; dark mode và light mode.

### Đồng bộ và nền tảng

- API TypeScript/Fastify với PostgreSQL, RLS theo workspace và Redis/BullMQ cho job nền.
- Đồng bộ offline-first với outbox, delta cursor, idempotency, version và xử lý xung đột.
- Staging Compose có Caddy HTTPS, health checks, giới hạn tài nguyên và secret file.
- Workspace dùng chung trên web; desktop Windows đang có gói Tauri alpha. Mobile app vẫn ở roadmap.

### AI Agent và GitHub

- Agent tìm trong dữ liệu workspace đã đồng bộ và đính citation; có thể dùng model OpenAI-compatible qua server config hoặc chạy retrieval fallback khi chưa cấu hình model.
- Draft task chỉ được ghi vào workspace sau khi người dùng duyệt.
- GitHub connector nhận token fine-grained read-only, mã hóa token ở server và nhập open PR/issue của một repo đã chọn.
- GitHub signed webhook, polling định kỳ 15 phút, reminder task/event, notification inbox và digest 24 giờ theo yêu cầu đã có; Google connectors và digest gửi theo lịch vẫn đang phát triển. Xem [Giai đoạn 5](docs/MINDNEST_PHASE5_AGENT_CONNECTORS.md) và [Giai đoạn 6](docs/MINDNEST_PHASE6_AUTOMATION.md).

## Bắt đầu

### Chạy mindNest Desktop (Windows, Tauri alpha)

Yêu cầu Node.js 22+, Rust stable/MSVC, Microsoft C++ Build Tools và WebView2 Runtime.

Chạy bản phát triển hoặc đóng gói installer:

```powershell
Set-Location desktop
npm ci
npm run dev
# Tạo NSIS .exe và MSI Windows
npm run build
```

Installer build ra tại `desktop/src-tauri/target/release/bundle/`. Để đồng bộ đa thiết bị, khởi chạy backend local hoặc đổi API endpoint trong hộp thoại đồng bộ sang host HTTPS của bạn. App mặc định dùng `http://127.0.0.1:38701/api/v1`. Trình đọc PDF LeafStudy cũ vẫn có thể mở riêng bằng `LeafStudy.cmd`.

### Chạy backend local

Yêu cầu Node.js 22+, Docker Desktop và PowerShell.

```powershell
Set-Location backend
Copy-Item .env.example .env
# Đặt ACCESS_TOKEN_SECRET thành chuỗi ngẫu nhiên tối thiểu 32 ký tự trong backend/.env
npm ci
Set-Location ..
.\backend\Start-Backend.ps1
```

API local: `http://127.0.0.1:38701`. Kiểm tra trạng thái tại `/health/ready`. Dừng backend bằng:

```powershell
.\backend\Stop-Backend.ps1
```

Mở `app/mindnest/index.html` qua máy chủ frontend hiện có để dùng dashboard và cấu hình địa chỉ API trong hộp thoại đồng bộ. Không commit `.env`, staging secrets, dữ liệu người dùng hoặc file backup.

### Staging

Staging yêu cầu một Linux host có Docker, hostname công khai trỏ tới host và cổng 80/443 tới Caddy.

```powershell
Set-Location backend
Copy-Item .env.staging.example .env.staging
# Sửa MINDNEST_DOMAIN trong backend/.env.staging
.\New-StagingSecrets.ps1
.\Start-Staging.ps1
```

Secret do script tạo nằm dưới `backend/secrets/staging/` và bị Git ignore. File-backed secrets chỉ dành cho staging nhỏ; production cần secret manager và hạ tầng managed. Caddy tự xử lý HTTPS khi domain và cổng mạng được cấu hình đúng.

## Kiến trúc

```mermaid
flowchart LR
  U[Web / Tauri Desktop / Mobile] -->|HTTPS| C[Caddy edge]
  C --> W[TypeScript API · Fastify]
  W --> P[(PostgreSQL · workspace RLS)]
  W --> R[(Redis · BullMQ)]
  Q[Background worker] --> P
  Q --> R
  U <-->|offline outbox + delta sync| W
```

| Thành phần | Vai trò |
| --- | --- |
| `app/mindnest/` | Giao diện workspace hiện tại, responsive desktop/mobile |
| `desktop/src-tauri/` | Cửa sổ Tauri, CSP, icon và Windows installer config |
| `.github/workflows/desktop-windows.yml` | Build installer Windows và upload artifact CI |
| `app/` | Trình đọc PDF và công cụ học ngoại ngữ LeafStudy |
| `backend/src/` | API, xác thực, đồng bộ, worker và provisioning |
| `backend/migrations/` | Schema PostgreSQL và RLS |
| `docs/` | Kiến trúc, thiết kế, roadmap và ảnh giao diện |

Chi tiết API, đồng bộ, staging và vận hành nằm trong [tài liệu backend giai đoạn 4](docs/MINDNEST_PHASE4_BACKEND.md). Tổng quan sản phẩm xem tại [Product Architecture](docs/PRODUCT_ARCHITECTURE.md); các giai đoạn xem tại [Roadmap](docs/MINDNEST_ROADMAP.md).

## Bảo mật và dữ liệu

- API local mặc định chỉ bind loopback. Không mở PostgreSQL hoặc Redis ra Internet.
- Refresh token đặt trong cookie HttpOnly; access token ngắn hạn. Password được băm bằng scrypt.
- PostgreSQL runtime role không có superuser và không bypass RLS.
- Không đưa credentials, `.env`, secrets, database dump hoặc dữ liệu cá nhân vào Git.
- Chưa cấu hình production secret manager, backup ngoài máy, telemetry/alerting, email verification, MFA hoặc khôi phục mật khẩu.

## Lộ trình

| Giai đoạn | Trạng thái |
| --- | --- |
| 0 · Định hướng và đặc tả | Hoàn thành |
| 1 · Dashboard và nền tảng giao diện | Hoàn thành bản prototype |
| 2 · Ghi chú và sơ đồ tri thức | Hoàn thành bản prototype |
| 3 · Dự án, lịch và học tập | Hoàn thành bản prototype |
| 4 · API và đồng bộ đa thiết bị | Backend local và staging config đã dựng; chưa deploy staging công khai |
| 5 · AI Agent và GitHub connector | Đã có baseline; Google/OAuth còn lại |
| 6 · Đồng bộ định kỳ và notifications | Đã có polling, reminder và inbox; Web Push còn lại |
| 7 · Desktop/mobile native và release | Tauri Windows alpha + NSIS/MSI; mobile và ký phát hành còn lại |

## Đóng góp

Repository đang ở giai đoạn phát triển sớm. Hãy mở Issue để báo lỗi, đề xuất tính năng hoặc thảo luận thay đổi lớn. Trước khi gửi pull request, mô tả rõ hành vi thay đổi và các bước kiểm tra thủ công đã thực hiện.

## Giấy phép

Chưa chọn giấy phép phân phối cho toàn repository. Cho đến khi có `LICENSE`, không mặc định rằng mã nguồn được cấp phép để tái sử dụng hoặc phân phối. Các thư viện bên thứ ba giữ nguyên giấy phép riêng trong thư mục tương ứng.

<div align="center">
  <sub>mindNest — Gom ý tưởng. Nuôi tri thức. Làm việc có chủ đích.</sub>
</div>

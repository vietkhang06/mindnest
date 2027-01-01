# mindNest — Giai đoạn 4: Backend và đồng bộ

## Thành phần đã dựng

- API TypeScript/Fastify trên `127.0.0.1:38701`; PostgreSQL 17 là nguồn dữ liệu chính; Redis 7 + BullMQ nhận job nền.
- Đăng ký/tạo workspace cá nhân, đăng nhập, access token 15 phút, refresh token xoay vòng qua cookie HttpOnly, đăng xuất và giới hạn tốc độ.
- Workspace-scoped sync store có version, tombstone, cursor tăng đơn điệu, batch idempotency, phát hiện xung đột và audit event.
- Client giữ dữ liệu cục bộ, lưu outbox qua reload/offline, tự đồng bộ khi có mạng, poll thay đổi từ thiết bị khác và hỏi người dùng khi cùng mục bị sửa ở hai nơi.
- PostgreSQL runtime role `mindnest_app` là non-superuser, `NOBYPASSRLS`; API chỉ dùng role này. Migrations chạy qua role admin riêng. Mật khẩu dev chỉ nằm trong init script local của Compose; migration production không đặt mật khẩu mặc định. RLS áp dụng với `app.workspace_id`; SQL migration nằm trong `backend/migrations`.
- Multi-stage Docker image chạy non-root; production compose không publish port DB/Redis, dùng Redis ACL password, health checks, resource limits, read-only root filesystem và Caddy làm cổng TLS/static web.
- Helmet headers/CSP ở API, security headers/HSTS ở Caddy, CORS theo exact origin, cookie refresh `Secure` trên production và `trustProxy` chỉ tin IP Caddy trong bridge.

## Chạy trên Windows

1. Cài Node.js 22+ và Docker Desktop.
2. Trong `backend`, chạy `npm install` một lần.
3. Tạo file local `.env` (đã tạo trong môi trường dev; file được git-ignore). Muốn tạo mới, copy `.env.example`, đặt `ACCESS_TOKEN_SECRET` thành chuỗi ngẫu nhiên tối thiểu 32 ký tự; giữ `DATABASE_URL` ở runtime role và `MIGRATION_DATABASE_URL` ở admin role. Với PostgreSQL production, provision mật khẩu runtime riêng qua secret manager trước khi deploy.
4. Chạy `backend\Start-Backend.ps1`. Lệnh khởi động PostgreSQL/Redis, áp migration và mở API + worker ở chế độ nền.
5. Mở mindNest, nhấn biểu tượng đồng bộ ở góc trên, tạo workspace hoặc đăng nhập. Trên máy khác, dùng cùng tài khoản và đặt API address tới host HTTPS có thể truy cập từ máy đó.
6. Dừng dịch vụ bằng `backend\Stop-Backend.ps1`.

## Staging có HTTPS

Staging cần máy Linux có Docker Engine/Compose, domain DNS A/AAAA trỏ tới máy và inbound ports 80/443 mở tới Caddy. Caddy tự lấy và gia hạn certificate khi domain truy cập công khai được; nếu thiếu domain hoặc ports, TLS issuance không thể chạy. Xem [Caddy Automatic HTTPS](https://caddyserver.com/docs/automatic-https) và [reverse proxy quick-start](https://caddyserver.com/docs/quick-starts/reverse-proxy).

1. Copy `.env.staging.example` thành `.env.staging`, đặt `MINDNEST_DOMAIN` thật.
2. Chạy `backend\New-StagingSecrets.ps1`. Script sinh file secrets ngẫu nhiên dưới `backend/secrets/staging/`; kiểm tra và sao lưu chúng qua secret manager an toàn. File-backed Compose secrets chỉ được mount read-only, không được mã hóa tại chỗ.
3. Chạy `backend\Start-Staging.ps1`. Script build image, chờ database/Redis healthy, áp migration, provision password cho runtime DB role, rồi bật API/worker/Caddy.
4. Truy cập `https://<MINDNEST_DOMAIN>`. API chỉ được Caddy expose qua HTTPS; PostgreSQL/Redis không có host port.
5. Dừng staging bằng `backend\Stop-Staging.ps1`; lệnh giữ nguyên data volumes.

Không đưa secret vào Dockerfile, command line, source hoặc log. Với production thật, thay file-backed secrets và container volumes bằng cloud secret manager, managed PostgreSQL/Redis, private network, off-host backup, CI artifact signing và telemetry/alerting. Chỉ cấu hình `TRUST_PROXY` cho proxy IP/CIDR đáng tin; Fastify cảnh báo việc trust mọi proxy có thể làm giả forwarded headers. [Fastify server options](https://fastify.dev/docs/v5.3.x/Reference/Server/).

## Rà soát staging và bảo mật — 01/01/2027

- Đã build TypeScript thành công; `npm audit --audit-level=high` báo 0 vulnerabilities. BullMQ, cron-parser, semver và Zod đã được nâng lên các bản vá tương thích hiện tại trong lockfile.
- `docker compose --env-file .env.staging.example -f docker-compose.staging.yml config --quiet` xác nhận cấu hình staging hợp lệ.
- Local API đã khởi động lại với image code mới; `/health/ready` trả `ready` cùng PostgreSQL/Redis `up`. Response xác nhận CSP, `nosniff`, frame restriction và các header Helmet đang hoạt động. HSTS được đặt tại Caddy ở biên HTTPS.
- Chưa triển khai staging ra Internet: chưa có hostname/DNS hoặc máy host do người dùng cung cấp. Vì vậy chưa thể kiểm tra cấp chứng thư TLS, firewall hay kết nối từ thiết bị ngoài máy. Staging chỉ được coi là sẵn sàng chạy sau khi có hostname công khai trỏ đúng host và mở cổng 80/443.

Development mặc định chỉ bind database và Redis lên loopback. Để dùng từ điện thoại/máy khác, cần triển khai API sau TLS/reverse proxy, cấu hình `HOST`, `CORS_ORIGINS`, secrets và firewall phù hợp; không mở cổng PostgreSQL/Redis ra Internet.

## API v1

| Method | Route | Mục đích |
|---|---|---|
| GET | `/health/live` | Kiểm tra tiến trình API |
| GET | `/health/ready` | Kiểm tra PostgreSQL và Redis |
| POST | `/api/v1/auth/register` | Tạo tài khoản và workspace cá nhân |
| POST | `/api/v1/auth/login` | Tạo session |
| POST | `/api/v1/auth/refresh` | Xoay refresh token cookie |
| POST | `/api/v1/auth/logout` | Thu hồi refresh session |
| GET | `/api/v1/me` | Đọc tài khoản/workspace hiện hành |
| GET | `/api/v1/sync/pull?cursor=0&limit=200` | Đọc delta có phân trang |
| POST | `/api/v1/sync/push` | Ghi batch có version và request UUID |

Sync v1 lưu snapshot theo storage key của prototype (`mn.notes`, `mn.tasks`, `mn.projects`, `mn.events`, `mn.cards`, `mn.focusMinutes`, `mn.graphPositions`, `mn.noteHistory`). Version hiện ở cấp key: hai thiết bị sửa cùng key trước khi pull sẽ nhận conflict; người dùng chọn giữ local hay server. Tách version per-entity là bước tiếp theo trước khi workspace lớn.

Ví dụ push:

```json
{
  "requestId": "6fa19441-fd81-4ec9-84bb-86bcbb85a00a",
  "changes": [{ "key": "mn.notes", "baseVersion": 2, "deleted": false, "payload": [] }]
}
```

Response có `accepted: [{key,version,cursor}]` và `conflicts: [{key,version,payload,deleted}]`. Pull trả `changes`, `cursor` và `hasMore`; client tiếp tục phân trang đến khi `hasMore=false`. Retry một batch mạng chưa xác nhận phải dùng lại `requestId` cũ.

## Migration và sao lưu

Migrations chạy tuần tự và ghi dấu trong `schema_migrations`. Đã kiểm tra `pg_dump` rồi khôi phục vào database tạm riêng và xác nhận migration còn nguyên. Với staging, backup PostgreSQL theo lịch vào storage ngoài máy chạy app, mã hóa bản sao lưu và kiểm thử khôi phục định kỳ. Ví dụ trong container:

```powershell
docker compose exec -T postgres pg_dump -U mindnest -Fc mindnest > mindnest-backup.dump
docker compose cp mindnest-backup.dump postgres:/tmp/mindnest-backup.dump
docker compose exec postgres pg_restore -U mindnest -d mindnest --clean --if-exists /tmp/mindnest-backup.dump
```

Lệnh restore ghi đè object trong database đích; chỉ chạy trên database khôi phục riêng hoặc sau khi đã xác nhận đúng đích.

## Giới hạn còn lại trước production

- Chưa có email verification, reset mật khẩu, MFA, workspace switching/invites, quota, billing hay object storage.
- Chưa có domain/DNS/host staging được cấp; bộ compose HTTPS đã sẵn sàng nhưng chưa chạy public issuance.
- API lưu snapshot ở `sync_entities`; domain-specific normalized tables và migration dữ liệu từ localStorage cần làm trước khi mở rộng truy vấn/report.
- Refresh cookie và API cần được triển khai cùng site HTTPS; môi trường desktop/mobile production cần tích hợp credential store/keychain. File-backed secrets chỉ phù hợp staging nhỏ, không thay thế secret manager production.
- Redis job hiện ghi nhận/đánh dấu thay đổi workspace; chưa gửi push notification hay chạy connector jobs.
- Chưa cấu hình telemetry, alerting, managed secrets, off-host backup storage hoặc SLO.

# mindNest — Giai đoạn 6: đồng bộ định kỳ và thông báo tự động

## Phạm vi

Giai đoạn này đưa polling GitHub và nhắc task/event từ trình duyệt vào backend. Redis/BullMQ lập lịch job; PostgreSQL lưu notification, trạng thái đã đọc và khóa idempotency theo workspace. Không cần bật cron bên ngoài.

## Lịch chạy

| Job | Tần suất | Hành vi |
| --- | --- | --- |
| `github.scheduled.sync` | 15 phút | Đồng bộ PR/issue của repo GitHub đã kết nối bằng credential đã mã hóa; cập nhật `last_synced_at` và trạng thái connector. |
| `workspace.reminders.scan` | 1 phút | Đọc snapshot `mn.tasks` và `mn.events` trong workspace; tạo thông báo task/event sắp đến hạn theo trường `reminder`. |

BullMQ Job Scheduler dùng ID ổn định theo workspace (`github-poll:<workspace>` và `reminders:<workspace>`), cấu hình retry exponential. Webhook GitHub vẫn kích hoạt sync nhanh ngoài polling định kỳ.

## Notification API

Tất cả route yêu cầu bearer access token và PostgreSQL RLS theo workspace.

| Method | Route | Mục đích |
| --- | --- | --- |
| GET | `/api/v1/notifications` | Trả 50 thông báo gần nhất và số chưa đọc. |
| POST | `/api/v1/notifications/:id/read` | Đánh dấu một thông báo đã đọc. |
| POST | `/api/v1/notifications/read-all` | Đánh dấu toàn bộ thông báo của workspace đã đọc. |

`notifications.dedupe_key` unique theo workspace. Task dùng ID và due timestamp; event dùng ID và ngày occurrence trong timezone workspace. Một tick chạy lại hoặc retry không tạo thông báo trùng. Notification không xóa khi đánh dấu đã đọc.

## Giao diện và quyền thông báo

Chuông trên thanh app hiển thị số chưa đọc và mở inbox. App lấy notification mới mỗi 60 giây khi tab đang hiển thị. Browser notification chỉ phát nếu người dùng đã bật reminder và cấp Notification permission; người dùng có thể đọc notification trong inbox kể cả khi từ chối browser permission.

Đây chưa phải Web Push: khi mọi tab/app đều đóng, backend vẫn tạo notification trong database nhưng trình duyệt không nhận push cho đến lần mở app tiếp theo. Muốn push khi đóng cần đăng ký Web Push/VAPID hoặc native push tokens và thêm unsubscribe/rotation lifecycle.

## Triển khai

Migration `backend/migrations/0005_scheduled_notifications.sql` chạy bằng `npm run db:migrate` trong local hoặc staging workflow hiện có. Worker sử dụng scheduler lưu trong Redis; restart worker không làm mất lịch. Khi Redis được reset hoàn toàn, lần xác thực tiếp theo sẽ dựng lại reminder scheduler; GitHub scheduler được dựng lại khi workspace đã kết nối repo được xác thực.

Không cần thêm biến môi trường/secret. Không ghi connector token hay nội dung nhạy cảm vào log scheduler. Mọi reminder data tiếp tục chịu RLS của `sync_entities`; notification chỉ đọc/ghi trong workspace ID đã được xác thực.

## Cách sử dụng

1. Khởi động local bằng `backend/Start-Backend.ps1` để áp migration và chạy API/worker.
2. Đăng nhập, bật nhắc lịch trong app và cấp browser notification permission nếu muốn nhận notification hệ điều hành khi tab đang chạy.
3. Kết nối GitHub như hướng dẫn Giai đoạn 5; lần đầu kết nối tạo scheduler polling 15 phút.
4. Mở chuông để xem thông báo và đánh dấu đã đọc.

## Phần còn lại

- Lịch tổng hợp/digest gửi theo giờ do người dùng chọn.
- Notification preference được lưu server-side thay vì cài đặt browser-local.
- Push khi app đóng, notification cho thay đổi PR/issue theo subscription/filter, Google Calendar.
- Staging public và quan sát tỷ lệ sync trễ/failure; chưa có telemetry chuyên biệt cho scheduler.

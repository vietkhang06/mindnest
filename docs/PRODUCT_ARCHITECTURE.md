# LeafStudy — Đặc tả kiến trúc và nghiệp vụ

**Phiên bản:** 0.2 · **Trạng thái:** Đề xuất chốt MVP · **Ngày:** 01-01-2027

## Tầm nhìn

LeafStudy phát triển từ ứng dụng đọc PDF, tra và lưu từ, tô dấu, ôn tập thành không gian làm việc cá nhân hoặc nhóm. Người dùng gom ghi chú, tài liệu, dự án, lịch và nguồn ngoài; tìm kiếm, liên kết tri thức; nhận gợi ý từ AI Agent có trích nguồn. Người dùng quyết định hành động nào được thực thi.

## MVP

1. Tài khoản, workspace, thành viên, vai trò và lời mời.
2. Ghi chú Markdown/block, folder, tag, backlink, tìm kiếm và lịch sử phiên bản.
3. Canvas kiến thức dạng node-edge, liên kết ghi chú và tài liệu.
4. GitHub: repo, PR, issue, review request, CI và digest hằng ngày.
5. Lịch nội bộ, task, reminder, bộ từ, ôn tập và streak.
6. AI Agent hỏi đáp có citation, tóm tắt và tạo bản nháp task/reminder/note.
7. Google Calendar đọc và đồng bộ; ghi sự kiện cần xem trước và xác nhận.

## Kiến trúc

Khởi đầu bằng modular monolith và worker bất đồng bộ, ưu tiên TypeScript cho web, mobile và backend để giảm số ngôn ngữ và chia sẻ kiểu dữ liệu/API. Web dùng Next.js; desktop dùng Tauri để đóng gói web client; mobile dùng React Native với Expo. Tauri dùng Rust ở lớp vỏ và tích hợp hệ điều hành, không chuyển toàn bộ backend sang Rust.

Backend đã chọn TypeScript + Fastify, REST API v1 có contract trong tài liệu riêng. PostgreSQL là nguồn dữ liệu chính, bật row-level security; pgvector chỉ thêm khi cần tìm kiếm ngữ nghĩa. Redis dùng cho rate limit, trạng thái ngắn hạn và BullMQ job; không dùng Redis làm nơi lưu dữ liệu nghiệp vụ duy nhất. Object storage tương thích S3 lưu tệp và attachment. Worker riêng xử lý AI, đồng bộ connector và reminder. SSE/WebSocket chỉ dùng cho tiến độ hoặc cập nhật cần thiết.

```mermaid
flowchart LR
  Browser[Web / PWA] --> UI[Next.js + TypeScript]
  Desktop[Desktop: Tauri shell + web client] --> UI
  Mobile[Mobile: Expo + React Native] --> API[TypeScript API]
  UI --> API
  API --> ACL[Identity + workspace + RBAC]
  API --> Domain[Knowledge, learning, projects, calendar, agent]
  Domain --> DB[(PostgreSQL + RLS + pgvector)]
  Domain --> Files[(Object storage)]
  Domain --> Queue[Redis cache + job queue]
  Queue --> Worker[Connector and AI workers]
  Worker --> GitHub[GitHub]
  Worker --> Google[Google APIs]
  GitHub --> Hook[Verified webhook]
  Hook --> Queue
```

### Tối ưu RAM, dung lượng và độ mượt

- Client tải theo màn hình và tính năng; dùng code splitting, virtualized list cho danh sách dài, debounce tìm kiếm và giới hạn dữ liệu render cùng lúc.
- Không giữ bản sao toàn bộ workspace trong RAM. Cache có giới hạn, TTL và chính sách loại bỏ; dữ liệu lớn phân trang hoặc tải theo nhu cầu.
- PDF/ảnh được đọc theo trang hoặc vùng hiển thị, không giải mã toàn bộ tài liệu cùng lúc. Thumbnail và preview tạo bất đồng bộ; giới hạn kích thước ảnh và giải phóng object URL/tài nguyên khi rời màn hình.
- Desktop Tauri chỉ bật plugin/quyền native cần thiết. Tránh chạy nhiều tiến trình nền không cần thiết; worker nặng chạy phía server hoặc chỉ chạy khi người dùng yêu cầu.
- Mobile ưu tiên thao tác nhẹ, đồng bộ nền có giới hạn, upload/download theo mạng và dung lượng thiết bị; cho phép xóa cache mà không xóa dữ liệu gốc.
- Attachment có giới hạn kích thước, nén phù hợp, dedup theo hash và chính sách lưu trữ. Không lưu lại payload connector dư thừa; đặt retention cho log và webhook thô.
- Đo RAM, CPU, kích thước bundle, cold start, thời gian mở note/PDF và pin trên thiết bị thật. Đặt ngưỡng theo nền tảng sau khi có build MVP; không tuyên bố mượt nếu chưa đo.

## Kết nối nguồn

Luồng chung: chọn connector hoặc dán URL; xem quyền và dữ liệu được phép đọc/ghi; cấp OAuth; đồng bộ ban đầu; nhận webhook hoặc polling theo cursor; hiển thị trạng thái và lần sync gần nhất. Job idempotent, retry có backoff, có dead-letter và deep-link về nguồn. OAuth secret nằm trong secret manager, database chỉ lưu secret_ref.

GitHub đồng bộ repo, PR, issue, review request, review, assignee, label và CI. Project inbox gom mục được assign, cần review, mention, CI lỗi và PR cũ. Digest theo timezone gồm thay đổi, việc cần người dùng và gợi ý. Agent tóm tắt có citation; ghi ngược GitHub cần quyền và xác nhận.

Connector mở rộng: GitLab, Jira, Linear; Google Calendar, Drive, Docs, Sheets; Microsoft Graph; Notion, Confluence, Dropbox; RSS/Atom; PDF/Markdown/DOCX/CSV; Slack/Discord; webhook tùy chỉnh. URL private cần OAuth hoặc upload. Fetch URL public phải chặn localhost/IP private, giới hạn redirect, MIME type và kích thước.

## Mô hình dữ liệu

Mọi bảng nghiệp vụ có workspace_id, khóa UUID, thời gian UTC và RLS. OAuth secret nằm trong secret manager, database chỉ giữ secret_ref.

| Bảng | Trường chính |
|---|---|
| users | id, email, name, timezone |
| workspaces | id, owner_id, name, slug, timezone |
| memberships | workspace_id, user_id, role |
| integrations | workspace_id, provider, scopes, secret_ref, status |
| sync_states | integration_id, cursor, last_success_at, last_error |
| projects | workspace_id, name, status |
| external_items | integration_id, kind, external_id, title, URL, state, source_updated_at, synced_at |
| notes | workspace_id, project_id, parent_id, title, format |
| note_blocks | note_id, parent_block_id, position, type, content, version |
| note_links | source_note_id, target_note_id, block_id |
| note_versions | note_id, version, snapshot, author_id |
| canvases | workspace_id, project_id, title, graph JSON |
| tasks | workspace_id, project_id, title, status, due_at, assignee_id, source_item_id |
| calendar_events | workspace_id, title, starts_at, ends_at, timezone, recurrence |
| reminders | user_id, task_id, event_id, fire_at, channel, status, dedupe_key |
| learning_cards / review_events | term, meaning, due_at, interval, rating, reviewed_at |
| agent_runs / agent_actions | request, plan, result, tool, arguments, approval_status |
| audit_log | workspace_id, actor_id, action, resource_type, resource_id |

Unique key quan trọng: (integration_id, kind, external_id), (workspace_id, user_id). Tạo index theo workspace, thời điểm cập nhật, lịch/reminder, full-text và vector chunk. Embedding là dữ liệu dẫn xuất, có thể tạo lại.

## Sơ đồ use case

```mermaid
flowchart LR
  User([Thành viên workspace])
  Admin([Chủ workspace / Admin])
  Provider([GitHub / Google])
  Agent([AI Agent])
  User --> Notes((Tạo, liên kết, tìm ghi chú))
  User --> Canvas((Chỉnh sửa canvas kiến thức))
  User --> Study((Học, ôn tập, giữ streak))
  User --> Schedule((Quản lý task, lịch, reminder))
  User --> Connect((Kết nối nguồn, xem inbox))
  User --> Ask((Hỏi Agent hoặc yêu cầu hành động))
  User --> Approve((Duyệt hoặc từ chối hành động))
  Admin --> Members((Quản lý thành viên và quyền))
  Admin --> Policy((Cấu hình connector và chính sách))
  Provider --> Sync((Webhook và đồng bộ thay đổi))
  Connect -.-> Sync
  Agent --> Ask
  Ask --> Search((Tìm theo ACL, trả citation))
  Ask -. khi cần ghi .-> Approve
  Approve --> Execute((Thực thi hành động đã duyệt))
  Execute --> Provider
```

## Luồng GitHub hằng ngày

1. Admin kết nối GitHub, chọn scope tối thiểu và repo.
2. Worker đồng bộ repo, PR, issue, review request và CI.
3. Webhook đã xác minh enqueue cập nhật idempotent; reconcile định kỳ bù sự kiện thiếu.
4. Scheduler tạo inbox/digest theo timezone.
5. Agent tóm tắt và gợi ý task/reminder kèm citation.
6. Người dùng bỏ qua, tạo task nội bộ hoặc duyệt thao tác GitHub sau khi xem trước.

## Agent, lịch và bảo mật

Agent xác định workspace/ACL, truy xuất dữ liệu được phép, lập kế hoạch, trả lời hoặc tạo bản nháp, xin duyệt nếu có side effect rồi ghi audit. Model không được đọc secret. Nội dung nguồn là dữ liệu không tin cậy; bỏ qua chỉ thị nhúng trong tài liệu.

Sự kiện lưu UTC cùng IANA timezone và quy tắc lặp. Reminder hỗ trợ chống gửi trùng, retry, snooze và giờ yên tĩnh. Streak tính theo timezone người học và ngưỡng hoàn thành công bố rõ.

Yêu cầu nền tảng: xác minh chữ ký webhook, OAuth least privilege, mã hóa, chống CSRF/XSS/SSRF, rate limit, audit, backup/restore, export và xóa dữ liệu. Đặt budget hiệu năng cho startup, tương tác note, tìm kiếm, đồng bộ và mức dùng RAM theo từng nền tảng; theo dõi bằng telemetry và profiling trên thiết bị thật. Tối ưu dựa trên số đo, không dựa trên giả định ngôn ngữ sẽ tự làm app nhẹ.

## Lộ trình và quyết định

Lộ trình: (1) workspace, quyền và nhập dữ liệu LeafStudy; (2) note, backlink, canvas, học từ; (3) GitHub sync, inbox, digest; (4) calendar/reminder; (5) Agent retrieval, citation, approval; (6) connector mở rộng.

Cần chốt: MVP cá nhân hay nhóm; khu vực triển khai và model cloud/local; ưu tiên GitHub, Google Calendar hay nhập dữ liệu; nguồn ngoài lưu metadata, trích đoạn hay toàn bộ nội dung được cấp quyền.

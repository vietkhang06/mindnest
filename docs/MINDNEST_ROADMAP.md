# mindNest — Kế hoạch triển khai sản phẩm

Sản phẩm hướng tới web, desktop (Tauri) và mobile (React Native/Expo), dùng chung API TypeScript, PostgreSQL và Redis. Mỗi giai đoạn phải có đầu vào, đầu ra, phạm vi, liên quan và tiêu chí hoàn tất; chỉ chuyển giai đoạn khi đầu ra đã được rà soát.

## Giai đoạn 0 — Nền tảng sản phẩm và thiết kế (đã hoàn tất baseline)

**Đầu vào:** ứng dụng LeafStudy hiện tại, palette dark/light do chủ dự án cung cấp, yêu cầu Việt/Anh/Trung, định hướng desktop/mobile.

**Phần việc:** định vị thương hiệu mindNest; kiến trúc thông tin; tokens màu/chữ/khoảng cách; responsive shell; trạng thái empty/loading/error; accessibility; luồng điều hướng.

**Đầu ra:** roadmap này; [đặc tả nền tảng thiết kế](MINDNEST_DESIGN_FOUNDATION.md); prototype giao diện; bộ design tokens tại `app/mindnest/tokens.css`; danh sách quyết định cần xác nhận.

**Tiêu chí hoàn tất:** IA, tokens và quy tắc trạng thái đã được ghi thành đặc tả; tokens đã nối vào prototype; hai theme, responsive shell và reduced-motion có nền tảng. Duyệt thị giác trên thiết bị thật tiếp tục cùng giai đoạn 1 trước khi khóa style.

## Giai đoạn 1 — Nền tảng client và workspace cá nhân (dashboard hoàn tất)

**Đầu vào:** đầu ra giai đoạn 0; phạm vi single-user prototype; dữ liệu mẫu cục bộ.

**Phần việc:** app shell, dashboard, task interactions, theme/language settings, responsive layout, local persistence cho preference và demo task.

**Đầu ra:** màn tổng quan chạy trong trình duyệt/desktop wrapper, bản xem mobile, task thêm/hoàn thành và phiên tập trung được lưu cục bộ, lịch streak, heatmap 13 tuần, theme/ngôn ngữ lưu cục bộ, ảnh chụp desktop/mobile tại `docs/design/`.

**Tiêu chí hoàn tất:** dark/light; Việt/Anh/Trung; sidebar desktop và bottom navigation mobile; dữ liệu mẫu có ý nghĩa; thao tác task, phiên tập trung, theme và ngôn ngữ được giữ sau reload; streak calendar và heatmap hiển thị có chú giải; keyboard/focus states rõ. Các màn module khác hiện là điểm điều hướng, sẽ được triển khai ở các giai đoạn tiếp theo. Lịch sử heatmap trước ngày bắt đầu dùng là dữ liệu minh họa; các phiên người dùng ghi được lưu thật ở localStorage cho prototype.

## Giai đoạn 2 — Knowledge workspace (prototype hoàn tất)

**Đầu vào:** client shell và design tokens ổn định; cấu trúc note đã được chốt.

**Phần việc:** editor Markdown, folder/tag, backlinks, lịch sử phiên bản cục bộ, search, import/export Markdown, canvas node-edge và tinh chỉnh responsive desktop/mobile.

**Đầu ra:** note editor chạy được; lọc theo folder và tìm trong title/content/tag; tag, backlink cập nhật theo nội dung; import/export Markdown; lịch sử tối đa 40 bản cục bộ cho mỗi note và có thể khôi phục; graph node-edge kéo thả, lưu vị trí. Dữ liệu còn ở localStorage; đồng bộ và conflict handling chờ backend giai đoạn 4.

**Tiêu chí hoàn tất:** note tạo/sửa/tìm được; graph thao tác được bằng chuột và chạm; liên kết mở đúng note; import/export không làm mất nội dung Markdown cơ bản; responsive desktop/mobile và đủ trạng thái lưu/empty.

**Cập nhật mobile:** danh sách ghi chú dạng cuộn ngang; editor full-width với toolbar cuộn, folder/import-export xuống dòng riêng; backlinks chạm được; graph có toolbar gọn, canvas giới hạn theo viewport, node kéo thả và bố cục lưu cục bộ. Ảnh cuối: `docs/design/mindnest-notes-mobile-final.png` và `docs/design/mindnest-graph-mobile-final.png`.

## Giai đoạn 3 — Học tập, project, lịch và nhắc việc (prototype local đã triển khai)

**Đầu vào:** knowledge model; định nghĩa task, event, timezone và streak.

**Phần việc:** vocabulary/review có lịch ôn, project cards/status, calendar tháng/tuần/ngày, event recurrence, reminder preferences và streak gắn với phiên tập trung thực.

**Đầu ra:** màn học tập với thẻ lật, lịch ôn Again/Good/Easy và liên kết note; màn dự án tạo/đổi trạng thái/xóa và thống kê note/task; calendar tháng/tuần/ngày với thêm/xóa sự kiện và lặp ngày/tuần/tháng; nhắc in-app, browser notification opt-in và chống nhắc trùng; streak lấy từ focus session. Màn mobile mặc định tuần để chọn ngày dễ thao tác; tháng/ngày vẫn có thể chuyển từ thanh chế độ. Dữ liệu lưu cục bộ. Ảnh desktop/mobile: `docs/design/mindnest-projects-desktop-final.png`, `mindnest-projects-mobile-final.png`, `mindnest-calendar-desktop-final.png`, `mindnest-calendar-mobile-final.png`, `mindnest-learning-desktop-final.png`, `mindnest-learning-mobile-final.png`.

**Tiêu chí prototype:** ngày giờ dùng múi giờ thiết bị và thao tác ngày theo lịch địa phương (giữ đúng qua DST); reminder có khóa occurrence để tránh lặp; review cập nhật due date; card có thể gắn note. Push nền, chia sẻ lịch, ngoại lệ recurrence, reminder khi app đóng và đồng bộ đa thiết bị còn chờ backend/native integration ở giai đoạn 4–6.

## Giai đoạn 4 — Backend và đồng bộ đa thiết bị (local baseline đã triển khai)

**Đầu vào:** domain model và UX đã rà soát; quyết định auth/hosting/backup.

**Phần việc:** TypeScript API, PostgreSQL/RLS, Redis/BullMQ, authentication, sync engine, offline queue, migrations và observability.

**Đầu ra hiện có:** Fastify API, PostgreSQL 17 + RLS migrations, Redis 7/BullMQ worker, account/workspace auth, rotating refresh cookie, offline outbox, delta cursor, optimistic version và conflict resolution trong client; Compose local/staging, multi-stage non-root image, Caddy TLS/static hosting, secrets file local, health/readiness, structured logs và tài liệu vận hành tại `docs/MINDNEST_PHASE4_BACKEND.md`. Giao diện sync dùng API v1 và giữ local data khi offline.

**Tiêu chí baseline đã xác minh:** API chạy bằng role PostgreSQL không có superuser/BYPASSRLS; workspace isolation, stale-version conflict, pull/push, readiness và dump/restore vào database tạm riêng đã được kiểm tra trên PostgreSQL/Redis local. Cấu hình staging/TLS đã dựng nhưng chưa triển khai public vì chưa có domain/DNS/host; còn cần secret manager, backup định kỳ ngoài máy, telemetry/alerting, object storage, refresh/keychain native, email verification/reset password và chia version theo entity thay vì snapshot key.

## Giai đoạn 5 — AI Agent và connectors (phần nền đã triển khai)

**Đầu vào:** backend ACL, connector policy và model/provider decision.

**Phần đã triển khai:** retrieval theo workspace/RLS và citation, tùy chọn OpenAI-compatible provider, audit run, preview/approve/reject task action, connector GitHub PAT read-only với token mã hóa AES-256-GCM, manual sync open PR/issue và inbox deep-link. API và migration ở `backend/src/agent.ts`, `backend/src/connectors.ts` và `backend/migrations/0003_agent_connectors.sql`; hướng dẫn tại `docs/MINDNEST_PHASE5_AGENT_CONNECTORS.md`.

**Phần còn lại:** tool registry tổng quát; GitHub App/OAuth; digest gửi theo lịch; Google Calendar; nhiều repo và connector status UX tổng quát.

**Đầu ra:** Agent có citation và fallback rõ ràng khi thiếu model, GitHub inbox có status/deep-link, task action cần duyệt, audit trail, verified webhook và idempotent delivery, digest 24h theo yêu cầu. Digest schedule và connector mở rộng chưa hoàn thành.

**Tiêu chí hoàn tất:** Agent không truy cập chéo workspace; mọi kết luận grounded có citation; side effect external cần approval; webhook replay không nhân đôi dữ liệu. Code path đã được dựng, nhưng chưa có automated workspace-isolation/webhook replay test và staging công khai để xác minh end-to-end.

## Giai đoạn 6 — Đồng bộ định kỳ và thông báo tự động

**Đầu vào:** GitHub connector và worker BullMQ của giai đoạn 5; task/event đã đồng bộ; timezone workspace.

**Phần việc:** Job Scheduler bền vững qua Redis cho polling GitHub và reminder; notification inbox có RLS, chống trùng, trạng thái đã đọc; polling giao diện và browser notification opt-in.

**Đầu ra:** GitHub sync tự chạy mỗi 15 phút khi repo đã kết nối; due task/event được quét mỗi phút và ghi notification idempotent; bell trong app có unread count, inbox, mark-read; browser notification phát khi app đang mở và đã được người dùng cấp quyền; migration `0005_scheduled_notifications.sql`; worker retry exponential.

**Giới hạn baseline:** Browser notification cần app đang chạy và permission được cấp; push khi app đóng cần Web Push/VAPID hoặc native push ở giai đoạn phát hành. Lịch recurrence daily/weekly/monthly được tính theo timezone workspace. Lịch polling chỉ được tạo khi người dùng xác thực hoặc kết nối repo; nếu Redis bị xóa toàn bộ scheduler metadata, user cần đăng nhập lại để khôi phục reminder schedule, còn GitHub schedule được khôi phục khi worker/API thấy integration đang kết nối.

**Tiêu chí hoàn tất:** API/worker compile; migration áp dụng; scheduler có khóa theo workspace; notification chống tạo trùng; route đọc/đánh dấu đọc giữ workspace isolation; staging Compose vẫn resolve cấu hình.

## Giai đoạn 7 — Phát hành đa nền tảng (đang triển khai desktop Tauri)

**Đầu vào:** staging ổn định, UX đã duyệt, chính sách privacy/retention và hỗ trợ người dùng; automation giai đoạn 6.

**Phần việc:** Tauri desktop, React Native/Expo mobile, push notifications, accessibility, localization QA, performance budgets, crash reporting và release pipeline. Desktop Windows Tauri alpha đã có tại `desktop/`.

**Đầu ra:** Tauri shell embed `app/mindnest` trực tiếp; release NSIS/MSI Windows; icon và CSP; CI workflow tạo artifact installer; tài liệu tại `docs/MINDNEST_PHASE7_TAURI_DESKTOP.md`. Mobile beta, ký installer, auto-update, telemetry và rollback còn lại.

**Tiêu chí hoàn tất:** smoke test trên thiết bị thật; cài/cập nhật/rollback được; app phục hồi sau offline; RAM, startup và thao tác chính đạt ngưỡng đã đo và chốt.

## Nguyên tắc xuyên suốt

- Không chuyển dữ liệu nhạy cảm sang model/connector nếu chưa có quyền và mục đích rõ.
- Không tuyên bố “không lỗi”; dùng telemetry, error boundaries, retry có giới hạn và phương án khôi phục.
- Không tối ưu RAM theo cảm tính: đo trên thiết bị mục tiêu, đặt ngân sách sau baseline, tránh tải toàn bộ tài liệu/graph vào bộ nhớ.
- Mỗi giai đoạn phát hành artifact có thể chạy/xem, ghi rõ phần còn thiếu và cách xác minh.





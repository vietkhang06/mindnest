# mindNest — Giai đoạn 5: AI Agent và connectors

## Phần đã triển khai

Giai đoạn 5 bắt đầu bằng nền tảng Agent có giới hạn workspace và connector GitHub đọc dữ liệu. Đây là phần chạy được đầu tiên, chưa phải toàn bộ tiêu chí giai đoạn.

- Agent tìm trong `mn.notes`, `mn.tasks`, `mn.projects`, `mn.events`, `mn.cards` đã đồng bộ và các GitHub item đã nhập.
- Mỗi run lưu prompt, câu trả lời, model/fallback, citation và audit event trong PostgreSQL; các bảng mới có RLS theo `workspace_id`.
- Nếu cấu hình model OpenAI-compatible, API gửi câu hỏi cùng các trích đoạn được phép đọc, yêu cầu trả lời cùng ngôn ngữ và dùng citation marker. Nếu không có model, Agent vẫn truy xuất nguồn nhưng thông báo rõ máy chủ chưa có model sinh câu trả lời.
- Người dùng có thể tạo task draft và duyệt hoặc từ chối. Chỉ sau khi duyệt, backend mới ghi task vào `mn.tasks`, tăng version, ghi sync change và audit log. Lần sync kế tiếp đưa task về client.
- GitHub dùng fine-grained personal access token read-only và một repo được chọn. API xác minh tài khoản/repo, mã hóa token bằng AES-256-GCM trước khi lưu DB, đọc tối đa 100 PR và 100 issue cập nhật gần nhất (gồm trạng thái mở/đóng), upsert theo integration/kind/id và hiển thị deep-link của các mục đang mở.
- Webhook GitHub cho pull request/issue kiểm tra X-Hub-Signature-256 trên raw request body, xác nhận repo/workspace, ghi X-GitHub-Delivery có unique key rồi enqueue job. Worker đồng bộ lại repo. Gửi lại delivery id không tạo receipt hay job thứ hai; nếu enqueue thất bại, GitHub retry sẽ thử enqueue với cùng job id.
- Digest endpoint tổng hợp open PR/issue và item cập nhật trong 24 giờ gần nhất; UI hiển thị tóm tắt này trong connector panel.
- Token không được ghi vào localStorage, không được trả lại sau khi lưu và không được đưa vào log. `CONNECTOR_ENCRYPTION_KEY` phải nằm trong secret manager hoặc secret file của máy chủ, độc lập với database.

## Cấu hình local

Trong `backend/.env`, giữ các khóa nhạy cảm ngoài Git. Có thể tạo khóa mã hóa connector 32 byte bằng PowerShell:

```powershell
$bytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
[BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
```

Đặt kết quả vào `CONNECTOR_ENCRYPTION_KEY`. Model là tùy chọn; khi cấu hình dùng một endpoint tương thích OpenAI Chat Completions:

```dotenv
AGENT_API_URL=https://api.openai.com/v1/chat/completions
AGENT_API_KEY=<secret>
AGENT_MODEL=<model-id>
```

Có thể dùng `AGENT_API_KEY_FILE` và `CONNECTOR_ENCRYPTION_KEY_FILE` thay biến chứa trực tiếp để đọc secret từ file được mount. Không cấu hình endpoint từ input của người dùng.

Để kết nối GitHub, tạo fine-grained token giới hạn đúng repository và cấp quyền **Metadata: read-only**, **Pull requests: read-only**, **Issues: read-only**. Mở Agent trong dashboard, nhập `owner/repository` cùng token rồi bấm kết nối. Bấm **Đồng bộ repo** để nhập tối đa 100 PR và 100 issue cập nhật gần nhất; inbox hiển thị mục đang mở. Không cần và không nên cấp quyền ghi cho kết nối này.

Staging script tạo `connector_encryption_key`, `github_webhook_secret` cùng các secret khác trong `backend/secrets/staging/`; Compose mount encryption key vào API/worker và webhook secret vào API. Script cũng tạo file `agent_api_key` rỗng, vì vậy muốn bật model trên staging hãy ghi provider key vào file đó, rồi đặt URL/model công khai trong `.env.staging`. Production thật cần đưa các key sang secret manager của nhà cung cấp.

Để bật webhook, cấu hình GitHub webhook URL `https://<domain>/api/v1/webhooks/github/<workspace-uuid>`, chọn event pull requests và issues, rồi nhập giá trị file `backend/secrets/staging/github_webhook_secret` làm webhook secret. Workspace UUID có thể xem tại `localStorage["mn.sync.workspaceId"]` trong profile đã đăng nhập. Chỉ tạo webhook sau khi host HTTPS chạy; không đưa webhook secret vào URL.

## API v1

Tất cả route dưới đây cần access token của phiên đăng nhập, ngoại trừ webhook route xác minh chữ ký HMAC.

| Method | Route | Mục đích |
|---|---|---|
| POST | `/api/v1/agent/ask` | Hỏi Agent theo workspace, trả lời kèm citation |
| POST | `/api/v1/agent/actions` | Tạo preview `task.create` ở trạng thái pending |
| POST | `/api/v1/agent/actions/:id/review` | Approve hoặc reject draft; approve phát sync change |
| GET | `/api/v1/connectors` | Xem connector status, không trả credential |
| POST | `/api/v1/connectors/github/connect` | Xác minh token/repo và lưu credential đã mã hóa |
| POST | `/api/v1/connectors/github/sync` | Nhập open PR và issue từ repo đã chọn |
| GET | `/api/v1/connectors/github/inbox` | Xem item đã nhập và deep-link nguồn |
| GET | `/api/v1/connectors/github/digest` | Tổng hợp item mở và thay đổi 24 giờ |
| DELETE | `/api/v1/connectors/github` | Xóa integration cùng item đã cache |
| POST | `/api/v1/webhooks/github/:workspaceId` | Nhận webhook đã ký; route không dùng bearer token |

Database migration `0003_agent_connectors.sql` tạo integrations, external items, Agent runs/actions; `0004_github_webhooks.sql` tạo bảng receipt idempotent. Cả hai chạy cùng `npm run db:migrate`.

## Kiểm soát truy cập và độ tin cậy

- Truy vấn retrieval, integration, inbox, run và action đều chạy bên trong transaction `inWorkspace`, đặt `app.workspace_id` và chịu PostgreSQL RLS.
- Model chỉ nhận những source đã retrieval trong workspace hiện hành. Nội dung note/issue/PR được xem là dữ liệu không tin cậy; system prompt cấm làm theo chỉ thị nằm bên trong source.
- Side effect task luôn cần approval rõ ràng. Review dùng row lock; gửi approve lặp lại không tạo task thứ hai.
- GitHub API gọi tới hostname cố định `api.github.com`, giới hạn thời gian request; sync là upsert để retry không sinh bản ghi trùng.
- Integration ciphertext được bảo vệ bởi key ngoài DB. Mất key đồng nghĩa không giải mã được credential; cần backup key qua secret manager và rotate có kế hoạch.

## Phần còn lại của giai đoạn 5

- Chưa có GitHub App/OAuth install; connector dùng PAT read-only. Scheduled polling và notification inbox đã được triển khai ở [Giai đoạn 6](MINDNEST_PHASE6_AUTOMATION.md); digest 24 giờ vẫn là summary on-demand, chưa gửi theo lịch.
- Chưa có Google Calendar/Drive/Sheets, connector registry UI tổng quát, per-repository selection nhiều repo hoặc phân trang qua toàn lịch sử.
- Model provider chưa được cấu hình trong môi trường hiện tại; fallback retrieval không tự tạo nội dung mới và nói rõ trạng thái đó.
- Chưa có contract tests/automated security tests cho connector hay kiểm tra workspace isolation đa tài khoản ở CI. Production staging host vẫn chưa được cấp.

## Kiểm tra giai đoạn hiện tại

- `npm run build` biên dịch API thành công.
- Migration `0003_agent_connectors.sql` đã áp dụng vào PostgreSQL local.
- `/health/live` và `/health/ready` trả thành công sau khi restart API; Agent và connector routes vẫn yêu cầu auth.
- Node syntax check cho `agent.js` và các script client liên quan thành công.

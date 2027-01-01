# mindNest — Giai đoạn 0: nền tảng sản phẩm và thiết kế

**Trạng thái:** Hoàn tất nền tảng, áp dụng vào prototype giai đoạn 1 · **Ngôn ngữ chính:** Tiếng Việt · **Phụ:** English, 简体中文

## Định vị

**mindNest** là không gian gom ý tưởng, ghi chú, công việc và nguồn học tập để người dùng biết việc gì cần làm và tri thức nào liên quan. Slogan: **Ideas find their place.**

Nguyên tắc giao diện: nội dung và hành động quan trọng đứng trước; AI đưa gợi ý có ngữ cảnh thay vì chiếm màn hình; mật độ thông tin cao vừa đủ cho desktop và chuyển thành từng khối rõ ràng trên mobile; màu nhấn biểu thị trạng thái/hành động, không tô trang trí tràn lan.

## Kiến trúc thông tin

1. **Tổng quan:** trọng tâm hôm nay, task, agenda, nhịp học tập, gợi ý AI có nguồn.
2. **Ghi chú:** inbox, gần đây, đã ghim, folder/tag, editor, backlink.
3. **Sơ đồ tri thức:** canvas, node/edge, bộ lọc nguồn, minimap và bảng thuộc tính.
4. **Dự án:** project inbox, tasks, activity, connector items và trạng thái sync.
5. **Lịch:** ngày/tuần/tháng, agenda, recurrence và nhắc việc.
6. **Học tập:** bộ từ, phiên ôn, lịch ôn và streak.
7. **Cài đặt:** profile, workspace, theme, ngôn ngữ, kết nối và quyền riêng tư.

## Luồng chính

- **Bắt đầu ngày:** mở Tổng quan → xem một trọng tâm và việc tới hạn → hoàn thành/tạo task → mở nguồn hoặc ghi chú liên quan.
- **Ghi nhận ý tưởng:** tạo nhanh → chọn note/task/reminder → nhập nội dung → lưu vào workspace/project → có thể liên kết sau.
- **Tìm tri thức:** gọi tìm kiếm toàn cục → nhập query → xem kết quả nhóm theo note/project/source → mở kết quả và thấy backlink/citation.
- **Trợ giúp AI:** xem gợi ý kèm nguồn → mở nguồn → chấp nhận tạo draft hoặc bỏ qua. Không thực hiện side effect âm thầm.

## Design tokens

Token gốc được định nghĩa tại `app/mindnest/tokens.css`, không lấy màu từ UI kit. Bảng màu theo ảnh tham chiếu:

| Theme | Màu gốc | Vai trò |
|---|---|---|
| Dark | `#0A0C09` | nền ứng dụng |
| Dark | `#1B1F1A` | bề mặt phụ / card |
| Dark | `#2D3F0E` | nền nhấn sâu, selected soft |
| Dark | `#8CB31D` | accent chính, tiến độ, focus |
| Light | `#90AE92` | accent dịu/positive illustration, không dùng làm nền lớn |
| Light | `#BECF99` | accent phụ |
| Light | `#DCE4AB` | selected/subtle highlight |
| Light | `#F1EBAB` | highlight ấm, chỉ dùng điểm nhấn |

Theme sáng dùng nền ngà trung tính để giữ tương phản và cho bốn màu tham chiếu vai trò nhấn. Theme tối dùng nền gần đen, surface xanh đen và lime làm accent. Text luôn lấy từ token riêng, không đặt trực tiếp trên màu nhấn nếu contrast thấp.

**Nhịp thiết kế:** spacing 4/8/12/16/20/24 px; radius 8/12/18 px; body 14 px desktop, 13–14 px mobile; label 9–10 px chỉ dùng metadata; tiêu đề dùng system sans đậm, tránh tải font web ngoài. Không dùng shadow nặng cho mọi card.

## Quy tắc component và trạng thái

- **Button:** primary cho hành động chính của ngữ cảnh; secondary/ghost cho thao tác phụ; destructive chỉ cho xóa/ngắt kết nối. Trạng thái hover, focus-visible, disabled và loading phải phân biệt.
- **Card:** chỉ gom nội dung có cùng mục đích; card có heading/action; không biến mọi dòng thành card.
- **Task row:** checkbox là vùng bấm riêng; completion thể hiện bằng check và giảm tương phản, không chỉ đổi màu.
- **AI suggestion:** nêu lý do ngắn, nguồn và hành động tiếp theo; cho phép bỏ qua.
- **Navigation:** active state có nền/viền và nhãn; mobile dùng bottom nav 4–5 mục chính, phần còn lại trong menu.
- **Loading:** skeleton chỉ cho vùng đang tải; không khóa toàn bộ trang cho request nền.
- **Empty:** nói vì sao trống và đưa một hành động bắt đầu rõ ràng.
- **Error/offline:** thông báo ngắn, giữ input người dùng và có retry; lỗi connector tách khỏi lỗi ứng dụng.
- **Success:** phản hồi nhẹ qua trạng thái cập nhật hoặc toast; không dùng animation gây phân tâm.

## Responsive và accessibility

- Desktop từ 1050 px: sidebar cố định, dashboard hai cột.
- Tablet/mobile dưới 760 px: sidebar thành drawer, dashboard một cột, bottom navigation; giữ nút chính trong tầm ngón tay.
- Dưới 420 px: thu gọn metadata và nhãn phụ trước khi giảm kích thước chữ; không tạo cuộn ngang.
- Keyboard: thứ tự tab theo thứ tự đọc, focus-visible rõ, dialog giữ focus, Escape đóng drawer/dialog.
- Màu không là tín hiệu duy nhất; text/button có accessible name; target chạm tối thiểu 40 px trong prototype, mục tiêu 44 px ở màn quan trọng.
- Tôn trọng `prefers-reduced-motion`; animation dùng transform/opacity, ngắn và không làm layout nhảy.
- Ngôn ngữ đổi đồng nhất nhãn hệ thống; nội dung người dùng và dữ liệu nguồn không tự dịch. Ngày/giờ hiển thị theo locale và timezone workspace.

## Phạm vi xác nhận của giai đoạn 0

Hoàn tất: định vị, slogan, IA, luồng chính, palette/theme tokens, quy tắc component/trạng thái, responsive và accessibility baseline. Prototype đã nạp token từ file riêng. Cần xem trực tiếp prototype trước khi chốt tinh chỉnh thị giác; việc này không chặn giai đoạn 2 nếu chưa đổi nền tảng IA.

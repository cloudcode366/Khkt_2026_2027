# Ngân hàng câu hỏi, nhập Excel và chế độ luyện tập

## Bối cảnh
App học sinh hiện chỉ có **bài đánh giá đầu vào**; không có chế độ luyện tập sau đó. Ngân hàng chỉ có 29 câu (20 câu dùng cho bài đầu vào), giáo viên không thêm được câu hỏi. Kế hoạch tuần (WEEKLY_PLAN: kỹ năng, số bài, bậc, cách hỗ trợ) đã được sinh và duyệt nhưng học sinh chưa có chỗ làm theo.

## Yêu cầu
### A. Luyện tập (học sinh)
1. Sau khi xong bài đầu vào, màn hình chính hiện **"Bài luyện tuần này: đã làm x / y"** và nút **Luyện tập**.
2. `y` = số bài được giao tuần này theo kế hoạch đang hiệu lực (cùng quy tắc K17 đã có trong WeeklyService); chưa có kế hoạch → mặc định `Weekly:DefaultAssigned`, kỹ năng yếu nhất theo snapshot gần nhất (chưa có snapshot → trộn các kỹ năng), bậc 1.
3. Câu luyện: phần lớn thuộc kỹ năng của kế hoạch, bậc bắt đầu = bậc kế hoạch, điều chỉnh độ khó trong phiên bằng quy tắc sẵn có (`nextDifficulty`: đúng 3 liền +1, sai −1). Ưu tiên câu chưa làm; hết câu chưa làm mới lặp lại câu đã làm lâu nhất.
4. Cách hỗ trợ của kế hoạch: `TEXT`/`KEYWORD`/`SAMPLE` → hiện sẵn gợi ý (`hint`) trước khi làm; mặc định chỉ hiện gợi ý sau khi sai (như hiện tại).
5. Làm xong số bài giao → chúc mừng + cho **Luyện thêm** (không giới hạn, tính vào bài làm bình thường).
6. Bài luyện được gửi, chấm (AI cho WRITE), đồng bộ offline y như bài đầu vào; tính vào điểm tuần, bộ đếm lỗi, dashboard giáo viên.
7. Chạy được trên Android (native) và bản web học sinh.

### B. Ngân hàng câu hỏi (giáo viên / BGH)
1. Trang **Ngân hàng câu hỏi** trên web giáo viên: danh sách, lọc theo chủ đề / kỹ năng / bậc / loại, xem chi tiết, **ẩn/hiện** câu (câu ẩn không được giao nữa, bài làm cũ giữ nguyên).
2. **Nhập từ Excel**: tải file mẫu `.xlsx` (có sheet hướng dẫn), điền, tải lên → xem trước, báo lỗi theo dòng → xác nhận nhập. Hỗ trợ đủ 4 loại câu (MCQ, ORDER, WRITE, SPEAK), mỗi câu có chủ đề, kỹ năng, bậc, gợi ý; MCQ có mã lỗi cho đáp án sai (mặc định A1 nếu bỏ trống).
3. Câu hỏi có thêm trường **chủ đề** (`topic`, tuỳ chọn) để lọc và mở rộng sang môn/bài khác.

### C. Nội dung seed
1. Khoảng **300 câu Lịch sử 7** (chương trình GDPT 2018), tra cứu nguồn trên internet, chia 3 mảng: Thế giới trung đại; Ngô–Đinh–Tiền Lê–Lý; Trần–Hồ–Lam Sơn–Lê sơ–Champa/Phù Nam.
2. Phủ đủ 6 kỹ năng × 3 bậc; câu chữ phù hợp học sinh lớp 7 cần hỗ trợ (ngắn, rõ, gợi ý thân thiện).
3. Đánh dấu là **bản nháp cần giáo viên duyệt** (tài liệu đi kèm liệt kê nguồn tham khảo).
4. Được nạp tự động bởi ContentSeeder (thêm câu còn thiếu theo id).

## Tiêu chí chấp nhận
- Học sinh mới: bài đầu vào → luyện tập đúng số bài, độ khó thay đổi theo đúng quy tắc; giáo viên thấy bài luyện trong dashboard/chi tiết học sinh.
- Nhập file mẫu có lỗi → báo đúng dòng; file đúng → câu mới xuất hiện trong ngân hàng và được giao trong luyện tập.
- Mọi file câu hỏi seed qua bộ kiểm tra cấu trúc (test tự động); id không trùng.
- `dotnet test`, `apps/web` và `apps/mobile` typecheck/lint/test qua.

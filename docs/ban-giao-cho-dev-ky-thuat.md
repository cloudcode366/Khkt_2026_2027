# Bàn giao cho dev kỹ thuật: các quyết định đang chờ

> **Ngày lập:** 17/11/2026 · **Người lập:** TuanMinh (phụ trách nghiệp vụ), soạn cùng Claude Code
> **Mục đích:** gom mọi điểm ⚠️ "Cần dev kỹ thuật quyết định" trong các tài liệu nghiệp vụ vào một chỗ, xếp theo mức độ gấp.
> **Cách phản hồi:** điền cột **"Quyết định của dev"** ngay trong file này, hoặc nhắn lại cho người phụ trách nghiệp vụ.

---

## 1. Bối cảnh: phần nghiệp vụ đã chốt

| Tài liệu | Nội dung đã chốt |
|---|---|
| `docs/cau-hoi-cho-khach.md` | Câu trả lời của khách cho toàn bộ bảng câu hỏi |
| `docs/de-xuat-loai-loi.md` | 14 loại lỗi (A1–A4, B1–B4, C1–C4, D1–D2) + "Khác"; luật "cùng lỗi 3 lần trong 1 tuần, cùng kỹ năng" thì đổi cách hỗ trợ |
| `docs/de-xuat-tu-dong-va-duyet.md` | 3 mức: tự làm ngay / tự làm và giáo viên sửa được / chờ giáo viên duyệt; hành vi của [Chỉnh sửa] và [Không áp dụng] |
| `docs/de-xuat-tieu-chi-cham.md` | Thang 10 điểm (Nội dung 7 / Trọng tâm 2 / Diễn đạt 1), từ 8 điểm là đạt; ghi âm tối đa 2 bản, học sinh tự chọn bản để chấm |
| `docs/de-xuat-xep-mau-hoc-sinh.md` | 4 màu ⚪🔴🟡🟢, ngưỡng kỹ năng yếu là 50/100, xu hướng ±5 điểm theo tuần |

### Các ràng buộc từ khách ảnh hưởng tới kỹ thuật

- Học sinh lớp 7 **chủ yếu dùng điện thoại**, giáo viên dùng laptop. **Mạng ở trường không ổn định.**
- 3 vai trò: **học sinh, giáo viên, ban giám hiệu** (không có tài khoản phụ huynh).
- Giáo viên nhập danh sách lớp, **hệ thống tự tạo tài khoản** từ tên và ngày sinh, mật khẩu mặc định giống nhau.
- Học liệu được **import từ Excel**, và giáo viên **thêm, sửa bài ngay trên hệ thống**.
- Ghi âm giọng nói học sinh **lưu 1 tháng** (chỉ bản được chọn để chấm; bản còn lại xoá ngay).
- **Xuất báo cáo PDF** gồm thông tin học sinh, điểm, trạng thái, nhận xét của AI (đã được giáo viên duyệt) và của giáo viên.
- Bên mình **vận hành toàn bộ hệ thống**, khách chỉ dùng.
- Phạm vi đầu: Lịch sử 7, chủ đề Nhà Trần – kháng chiến chống Mông–Nguyên. **Kiến trúc phải mở rộng được sang môn và chủ đề khác.**

---

## 2. 🔴 Gấp: cần quyết định trước khi bắt đầu viết code

| # | Vấn đề | Chi tiết | Nguồn | Quyết định của dev |
|---|---|---|---|---|
| K1 | **Kế hoạch và hạn hoàn thành** | Khách từng hẹn bản chạy thử ngày **01/11/2026, đã quá hạn**. Cần dev ước lượng thời gian làm bản demo nhỏ nhất (đăng nhập, bài đánh giá đầu vào, hồ sơ năng lực, bảng theo dõi giáo viên) để báo khách hạn mới. | Câu 1.1 | |
| K2 | **Nền tảng ứng dụng** | Web chạy trên trình duyệt điện thoại hay app cài đặt? Phải chạy được khi mạng chập chờn: các việc "tự làm ngay" (chấm trắc nghiệm, chọn bài tiếp theo, gợi ý) có làm được khi mất mạng tạm thời không? | Câu 2.2, 2.3; `de-xuat-tu-dong-va-duyet.md` | |
| K3 | **Dịch vụ AI và bảng giá** | Chọn dịch vụ **nhận dạng giọng nói tiếng Việt** (giọng trẻ 12–13 tuổi) và **mô hình AI chấm câu viết, câu nói, gán loại lỗi, viết nhận xét**. Khách đang chờ **bảng giá các mức** chi phí hằng tháng. | Câu 1.2 | |
| K4 | **Công thức điểm năng lực (ALS)** | Công thức trong file đề tài (40/20/15/15/10) chỉ là ví dụ, không có căn cứ. Khách cho phép đề xuất cách khác, **ưu tiên có tài liệu khoa học** (ví dụ Bayesian Knowledge Tracing) vì ban giám khảo sẽ hỏi. Thang điểm phải là 0–100 theo **từng kỹ năng** để khớp với quy tắc xếp màu. | Câu 6.4; `de-xuat-xep-mau-hoc-sinh.md` | |
| K5 | **Máy chủ, lưu trữ, bảo vệ dữ liệu trẻ em** | Nơi đặt máy chủ, lưu ghi âm, tự xoá sau 1 tháng. Dữ liệu là của trẻ vị thành niên (Nghị định 13/2023/NĐ-CP). | Câu 1.3, 5.3 | |

---

## 3. 🟡 Cần quyết định trước khi làm phần liên quan

| # | Vấn đề | Chi tiết | Nguồn | Quyết định của dev |
|---|---|---|---|---|
| K6 | **Độ ổn định của AI khi chấm** | Cùng một bài, chấm 2 lần phải ra cùng điểm. Đề xuất thử trên 20–30 bài mẫu và so với điểm giáo viên chấm. Độ lệch AI và giáo viên là **số liệu tốt cho hồ sơ KHKT**. | `de-xuat-tieu-chi-cham.md` | |
| K7 | **Độ chính xác khi AI gán loại lỗi** cho câu viết, câu nói | Nếu độ chính xác thấp, có thể để giáo viên gán tay ở bản demo. | `de-xuat-loai-loi.md` | |
| K8 | **Máy nghe không rõ giọng nói** | Khi nhận dạng không chắc chắn: **không chấm, không gán lỗi C4**, mà đánh dấu để giáo viên nghe lại. Tránh trừ điểm học sinh vì lỗi của máy. | `de-xuat-loai-loi.md`, `de-xuat-tieu-chi-cham.md` | |
| K9 | **Ghi âm 2 bản trên điện thoại** | Đề xuất giữ cả 2 bản trên máy học sinh để nghe lại và chọn, chỉ gửi lên bản được chọn: đỡ tốn mạng, bản không chọn không rời khỏi máy. | `de-xuat-tieu-chi-cham.md` mục 5 | |
| K10 | **Tính lại khi giáo viên sửa điểm** | Giáo viên sửa điểm hoặc loại lỗi của một bài cũ: hồ sơ năng lực, bộ đếm "3 lần cùng lỗi" và màu học sinh được tính lại thế nào. | `de-xuat-tu-dong-va-duyet.md` mục 2 | |
| K11 | **Lưu lịch sử điểm theo tuần** | Cần lưu điểm từng kỹ năng theo từng tuần để vẽ mũi tên xu hướng và tính điều kiện "2 tuần liền không tăng". | `de-xuat-xep-mau-hoc-sinh.md` | |
| K12 | **Hiệu chỉnh ngưỡng màu** | Ngưỡng 50 điểm, ±5, 10 điểm phụ thuộc công thức ALS (K4). Khi có công thức, chạy thử trên dữ liệu thật hoặc giả lập để xem tỷ lệ 🟢🟡🔴 trong một lớp có hợp lý không. | `de-xuat-xep-mau-hoc-sinh.md` | |
| K13 | **Bảo mật tài khoản học sinh** | Cả lớp có cùng một mật khẩu mặc định thì dễ vào nhầm tài khoản của nhau. Đề xuất bắt đổi mật khẩu ở lần đăng nhập đầu, hoặc dùng cách khác. | Câu 7.1 | |

---

## 4. 🟢 Có thể quyết định sau

| # | Vấn đề | Chi tiết | Nguồn | Quyết định của dev |
|---|---|---|---|---|
| K14 | **Ngưỡng thời gian cho lỗi D2** "Trả lời quá vội" | Bao nhiêu giây thì coi là quá vội, tuỳ từng dạng câu hỏi. | `de-xuat-loai-loi.md` | |
| K15 | **Phát hiện chép nguyên văn** (lỗi C1) | So câu trả lời với bài đọc gốc. | `de-xuat-tieu-chi-cham.md` | |
| K16 | **Thời gian học sinh chờ có điểm** | Khi mạng yếu, học sinh phải chờ AI chấm bao lâu? Chưa có điểm thì có cho làm câu tiếp theo trước không? | `de-xuat-tieu-chi-cham.md` | |
| K17 | **Đếm "số bài được giao"** | Dùng cho điều kiện 🟡 "làm chưa được một nửa số bài". Cần cách đếm khi giáo viên đã chỉnh sửa kế hoạch tuần hoặc bấm [Không áp dụng]. | `de-xuat-xep-mau-hoc-sinh.md` | |
| K18 | **Kênh nhắc giáo viên** | Nhắc đề xuất chưa xử lý sau 3 ngày: chỉ hiện trong hệ thống, hay gửi thêm email hoặc Zalo (có thể tốn phí)? | `de-xuat-tu-dong-va-duyet.md` | |

---

## 5. Việc còn lại của bên nghiệp vụ (để dev nắm)

- Hỏi lại khách **hạn demo mới và hạn nộp bài thi** sau khi dev trả lời K1.
- Soạn **file Excel mẫu** cho khách điền học liệu, gồm cột "Loại lỗi" cho đáp án sai, các cột "Ý chính" và "Đáp án mẫu" cho câu viết và câu nói. Nếu dev muốn quy định định dạng file để import cho dễ, báo sớm để làm chung một mẫu.

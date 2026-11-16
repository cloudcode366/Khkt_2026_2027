# Đề xuất: việc hệ thống tự làm và việc chờ giáo viên duyệt

> **Trả lời cho câu 6.1 và 6.2** trong `docs/cau-hoi-cho-khach.md`
> **Ngày soạn:** 16/11/2026 · **Trạng thái:** ✅ Đã chốt ngày 16/11/2026 (xem mục "Quyết định đã chốt")
> **Liên quan:** `docs/de-xuat-loai-loi.md` (đã chốt)

---

## Nguyên tắc chia việc

Mỗi việc của hệ thống được xếp vào **1 trong 3 mức**:

| Mức | Tên | Khi nào dùng | Giáo viên làm gì |
|---|---|---|---|
| 🟦 **1** | **Tự làm ngay** | Điều chỉnh nhỏ, diễn ra từng phút trong lúc học sinh làm bài. Nếu phải chờ giáo viên, học sinh sẽ bị dừng giữa chừng. | Không cần làm gì. Xem lại được nếu muốn. |
| 🟨 **2** | **Tự làm, báo giáo viên, giáo viên sửa được** | Hệ thống phải có kết quả ngay để học sinh học tiếp, nhưng kết quả có thể chưa chính xác (ví dụ AI chấm câu viết). | Xem lại khi rảnh. Nếu giáo viên sửa, hệ thống tự tính lại. |
| 🟥 **3** | **Chờ giáo viên duyệt** | Quyết định ảnh hưởng tới học sinh trong **nhiều ngày**, hoặc là **nhận định về học sinh** mà người khác sẽ đọc (báo cáo, ban giám hiệu). | Bấm **[Đồng ý] / [Chỉnh sửa] / [Không áp dụng]**. |

Tóm lại: **trong buổi học thì máy tự chạy, còn những gì thay đổi kế hoạch hoặc nói về học sinh thì giáo viên quyết.**

---

## 🟦 Mức 1. Hệ thống tự làm ngay

| # | Việc | Ví dụ |
|---|---|---|
| 1.1 | Chấm câu trắc nghiệm và câu sắp xếp sự kiện | Em chọn "Trần Hưng Đạo" → đúng |
| 1.2 | Ghi loại lỗi cho câu trắc nghiệm (theo cột "Loại lỗi" trong Excel) và lỗi D1 Bỏ trống, D2 Trả lời quá vội | Em chọn "Ngô Quyền" → ghi lỗi **A1 Nhầm nhân vật** |
| 1.3 | Hiện gợi ý khi học sinh làm sai | *"Em thử đọc lại đoạn thứ hai xem ai là người chỉ huy nhé."* |
| 1.4 | Chọn bài tiếp theo trong buổi học: làm tốt thì **tăng 1 bậc** độ khó, làm sai thì **giảm 1 bậc** | Em làm đúng 3 câu liền ở bậc 2 → câu tiếp theo ở bậc 3 |
| 1.5 | Đổi cách hỗ trợ khi **cùng một lỗi 3 lần trong tuần, cùng kỹ năng** (theo bảng đã chốt) | Em nhầm mốc thời gian lần thứ 3 → bài tiếp theo có kèm trục thời gian |
| 1.6 | Cập nhật hồ sơ năng lực (% từng kỹ năng) sau mỗi bài | "Sắp xếp sự kiện" tăng từ 55% lên 60% |
| 1.7 | Lời động viên cho học sinh | *"Em tiến bộ hơn hôm qua rồi đấy!"* |
| 1.8 | Giao bài đánh giá lại **mỗi tuần một lần** (theo câu 6.3 đã trả lời) | Sáng thứ Hai, mỗi em có một bài đánh giá ngắn |
| 1.9 | Xoá file ghi âm sau **1 tháng** (theo câu 5.3 đã trả lời) | Ghi âm ngày 01/12 được xoá ngày 01/01 |

---

## 🟨 Mức 2. Hệ thống tự làm, báo giáo viên, giáo viên sửa được

| # | Việc | Vì sao không chờ giáo viên | Giáo viên sửa thì sao |
|---|---|---|---|
| 2.1 | **AI chấm điểm câu viết và câu nói** | Học sinh cần biết kết quả để làm tiếp | Hệ thống tính lại hồ sơ năng lực theo điểm giáo viên sửa |
| 2.2 | **AI gán loại lỗi cho câu viết và câu nói** | Cần ngay để đếm "cùng lỗi 3 lần" | Lỗi bị gán sai sẽ không được tính vào lần đếm |
| 2.3 | **Xếp màu 🟢🟡🔴 cho học sinh** trên bảng theo dõi lớp | Giáo viên cần nhìn thấy tình hình lớp mọi lúc | Giáo viên đổi được màu cho một em, kèm lý do. Màu đó giữ nguyên tới lần đánh giá lại tuần sau. *(Tiêu chí xếp màu sẽ đề xuất riêng ở câu 6.5)* |
| 2.4 | **Kết quả bài đánh giá lại hằng tuần** | Hồ sơ năng lực cần được cập nhật | Sửa điểm từng câu như ở mục 2.1 |

Trên bảng theo dõi, giáo viên thấy một mục **"Cần xem lại"** liệt kê các câu AI đã chấm mà giáo viên chưa xem.

**Ví dụ sửa điểm:** AI chấm câu viết của em An 4/10 vì cho rằng em "trả lời chưa đúng trọng tâm" (C3). Giáo viên đọc lại thấy em trả lời đúng, chỉ diễn đạt vụng, nên sửa thành 7/10 và bỏ lỗi C3. Hệ thống tính lại: kỹ năng "Diễn đạt" của em An tăng lên, và lỗi C3 lần đó không bị tính vào "3 lần cùng lỗi".

---

## 🟥 Mức 3. Chờ giáo viên duyệt

Mỗi đề xuất có 3 nút **[Đồng ý] / [Chỉnh sửa] / [Không áp dụng]**.

| # | Loại đề xuất | Vì sao phải chờ giáo viên |
|---|---|---|
| 3.1 | **Kế hoạch học tập tuần tới** cho từng học sinh | Ảnh hưởng tới cả tuần học của em |
| 3.2 | **Đưa học sinh về mức hỗ trợ nhiều** (ôn lại từ bậc dễ) | Thay đổi lớn, kéo dài, có thể khiến em nản |
| 3.3 | **Nhận xét của AI về học sinh** | Là nhận định về em, sẽ có trong báo cáo PDF và ban giám hiệu đọc được |
| 3.4 | **Giao bài ôn chung cho một nhóm** học sinh mắc cùng lỗi | Giáo viên có thể muốn giảng lại trên lớp thay vì giao bài |
| 3.5 | **Đề nghị giáo viên gặp riêng học sinh** (khi em ở mức 🔴 hai tuần liền) | Là việc của giáo viên ngoài hệ thống |

---

## Ví dụ cho nút [Chỉnh sửa] và [Không áp dụng] (câu 6.2)

### Ví dụ 1: Kế hoạch học tập tuần tới

> 💡 **AI đề xuất:** *Tuần tới, em Nguyễn Văn An tập trung kỹ năng **Hiểu nguyên nhân**: 8 bài, độ khó bậc 2, hỗ trợ bằng câu mẫu. Lý do: tuần này em làm đúng 4/10 bài ở kỹ năng này và mắc lỗi B2 (nhầm nguyên nhân với kết quả) 3 lần.*

- **[Đồng ý]:** áp dụng ngay từ thứ Hai.
- **[Chỉnh sửa]:** giáo viên đổi được kỹ năng cần tập trung, số bài, bậc độ khó, cách hỗ trợ; thêm hoặc bớt bài cụ thể. Ví dụ đổi thành 5 bài, bậc 1, hỗ trợ bằng hình ảnh.
- **[Không áp dụng]:** em An **giữ nguyên kế hoạch hiện tại**. Tuần sau hệ thống đề xuất lại dựa trên kết quả mới.

### Ví dụ 2: Đưa học sinh về mức hỗ trợ nhiều

> 💡 **AI đề xuất:** *Em Trần Thị Bình có điểm năng lực 42/100 ở kỹ năng **Sắp xếp sự kiện**. Đề xuất đưa em về bậc 1, kèm trục thời gian, trong 1 tuần.*

- **[Chỉnh sửa]:** chọn bậc khác (ví dụ bậc 2 thay vì bậc 1), đổi thời gian áp dụng, đổi cách hỗ trợ.
- **[Không áp dụng]:** em Bình **giữ mức hiện tại**. Nếu tuần sau điểm vẫn dưới 50, hệ thống đề xuất lại và ghi chú *"Đã đề xuất tuần trước, giáo viên chưa áp dụng"*.

### Ví dụ 3: Nhận xét của AI

> 💡 **AI đề xuất nhận xét:** *Em An nắm tốt các mốc thời gian của ba lần kháng chiến. Em còn nhầm giữa nguyên nhân và kết quả, cần luyện thêm cách trả lời câu hỏi "vì sao".*

- **[Chỉnh sửa]:** giáo viên sửa trực tiếp câu chữ, bản đã sửa được lưu thành nhận xét chính thức.
- **[Không áp dụng]:** nhận xét này **không được lưu vào hồ sơ và không có trong báo cáo PDF**. Giáo viên có thể tự viết nhận xét khác hoặc để trống.

### Ví dụ 4: Giao bài ôn cho một nhóm

> 💡 **AI đề xuất:** *14/35 em (40%) lớp 7A nhầm mốc thời gian giữa ba lần kháng chiến (lỗi A2). Đề xuất giao bài ôn "Trục thời gian ba lần kháng chiến" cho 14 em này, hạn trong 3 ngày.*

- **[Chỉnh sửa]:** thêm hoặc bớt học sinh trong nhóm, chọn bài ôn khác, đổi hạn nộp.
- **[Không áp dụng]:** không giao bài. Giáo viên có thể tự giảng lại phần này trên lớp.

---

## Quyết định đã chốt (16/11/2026)

| # | Câu hỏi | Quyết định |
|---|---|---|
| 1 | Chia việc theo 3 mức như trên? | **Đồng ý**, giữ nguyên 3 mức và cách xếp việc như trên |
| 2 | Giáo viên chưa xử lý đề xuất thì sao? | Hệ thống **không tự áp dụng**, giữ nguyên kế hoạch cũ, **nhắc giáo viên sau 3 ngày** |
| 3 | Bấm [Không áp dụng] có bắt chọn lý do không? | **Không bắt buộc**, có sẵn vài lý do để bấm nhanh ("Tôi sẽ dạy trực tiếp trên lớp", "Em đang ốm/nghỉ học", "Đề xuất chưa hợp lý") |
| 4 | Ban giám hiệu có thấy đề xuất AI chưa duyệt không? | **Không**, ban giám hiệu chỉ thấy những gì giáo viên đã duyệt |
| 5 | Báo cáo PDF có đưa nhận xét AI chưa duyệt không? | **Không**, chỉ đưa nhận xét đã được giáo viên đồng ý hoặc chỉnh sửa |

> 📌 **Gợi ý cho hồ sơ thi KHKT:** hệ thống lưu lại giáo viên đã đồng ý, chỉnh sửa hay không áp dụng từng đề xuất. Từ đó có số liệu như *"giáo viên đồng ý 78% đề xuất của AI"*, một bằng chứng tốt cho ban giám khảo về chất lượng của AI.

---

## ⚠️ Cần dev kỹ thuật quyết định

- **Các việc ở Mức 1 có chạy được khi mạng chập chờn không?** Học sinh dùng điện thoại, mạng trường không ổn định. Nếu mất mạng giữa buổi, chấm bài và chọn bài tiếp theo có làm được ngay trên điện thoại không?
- **Tính lại khi giáo viên sửa điểm (mục 2.1, 2.2).** Nếu giáo viên sửa điểm của bài làm từ 3 ngày trước, hệ thống tính lại hồ sơ năng lực, bộ đếm "3 lần cùng lỗi" và màu 🟢🟡🔴 thế nào cho đúng.
- **Cách gửi nhắc nhở cho giáo viên:** chỉ hiện trong hệ thống, hay gửi thêm qua email hoặc Zalo (có thể phát sinh chi phí).

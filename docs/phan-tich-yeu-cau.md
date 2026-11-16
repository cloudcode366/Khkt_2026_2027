# Phân tích yêu cầu đề tài KHKT 2026–2027

> **Tài liệu gốc:** `ĐỀ TÀI.docx` (tác giả "ADMIN", tạo ngày 24/09/2026)
> **Người phân tích:** Claude (Claude Code), ngày 03/10/2026
> **Trạng thái:** Bản nháp, chờ khách trả lời các câu hỏi ở mục 6

**Tên đề tài:** *"Xây dựng hệ thống trí tuệ nhân tạo đa phương thức cá nhân hóa hỗ trợ phát hiện sớm khó khăn học tập và giao tiếp, thích ứng hoạt động học tập và theo dõi tiến bộ của học sinh"*

---

## 1. File yêu cầu thực chất là gì

- Giọng văn là **câu trả lời của AI (ChatGPT) gửi cho khách**: "phần tôi muốn bạn đầu tư nhất", "Tôi đề xuất bạn dùng Lịch sử 7 vì bạn đã có kinh nghiệm xây dựng học liệu". Chữ "bạn" ở đây có lẽ là khách, và khách có lẽ là **giáo viên hoặc người làm học liệu Lịch sử**.
- Đây là **đề tài dự thi KHKT** (năm học 2026–2027), không phải sản phẩm thương mại. Điều này ảnh hưởng đến tiêu chí "thành công": ban giám khảo, số liệu thực nghiệm, thời hạn.
- Vì do AI viết nên file **có ý tưởng rõ nhưng thông số lỏng lẻo**: ví dụ minh hoạ được đưa ra như yêu cầu, và có chỗ tự mâu thuẫn (xem mục 4).

---

## 2. Mục tiêu khách mong muốn

### Mục tiêu cốt lõi

Một **vòng lặp học tập thích ứng khép kín**, không phải "website có chatbot":

```
Đánh giá → phát hiện kỹ năng yếu → lập hồ sơ năng lực → chọn nhiệm vụ phù hợp → đánh giá lại → tự điều chỉnh
   ↑                                                                                              │
   └──────────────────────────────────────────────────────────────────────────────────────────────┘
```

Phía giáo viên chạy song song: *Dữ liệu học sinh → Dashboard GV → AI đề xuất → GV xem, chỉnh sửa, duyệt.*

### Ba điểm khách nhấn mạnh nhất

1. **Thuật toán thích ứng là "trái tim"**. Khách muốn một cơ chế riêng của đề tài, không phải gọi ChatGPT rồi hiện câu trả lời.
2. **Giáo viên duyệt, AI chỉ hỗ trợ**: đề xuất nào cũng có [Đồng ý] [Chỉnh sửa] [Không áp dụng].
3. **Kết luận theo hướng giáo dục, không chẩn đoán bệnh**. Ví dụ: *"Học sinh cần được hỗ trợ thêm ở kỹ năng diễn đạt bằng viết"*, không bao giờ nói *"Em này mắc bệnh…"*.

### Phạm vi ban đầu

- Chỉ một môn: **Lịch sử 7**, chủ đề *Nhà Trần – kháng chiến chống Mông–Nguyên*.
- Kiến trúc phải mở rộng được sang Ngữ văn, GDCD, Địa lí…

### Các tính năng khách nêu

| # | Tính năng | Nội dung |
|---|---|---|
| 1 | Đăng nhập | 2 vai trò Học sinh / Giáo viên, không cần đăng ký phức tạp |
| 2 | Đánh giá đầu vào | 15–20 nhiệm vụ gồm đọc hiểu (chọn ý chính), diễn đạt (viết 2–3 câu), giao tiếp (**nói qua micro**). Ghi lại: đúng/sai, thời gian, số lần thử, số lần cần gợi ý, loại lỗi, câu trả lời, dạng nhiệm vụ |
| 3 | Hồ sơ năng lực | % theo từng kỹ năng (ví dụ: Đọc hiểu 72%, Xác định ý chính 55%…), kèm nhận xét theo hướng giáo dục |
| 4 | Thuật toán thích ứng | Thang 5 bước; làm tốt thì tăng độ khó; sai thì giảm độ khó và tăng gợi ý; **cùng một lỗi 3 lần thì đổi phương pháp hỗ trợ** |
| 5 | Chỉ số ALS | Trọng số độ chính xác 40%, hoàn thành 20%, xu hướng tiến bộ 15%, mức hỗ trợ 15%, số lần thử 10%. Kết quả chia 4 mức: <50 ôn lại + hỗ trợ nhiều; 50–69 có hướng dẫn; 70–84 chuẩn; ≥85 tăng độ khó |
| 6 | Dashboard GV | Lớp chia 🟢 tiến bộ / 🟡 cần theo dõi / 🔴 cần hỗ trợ; xem chi tiết từng HS kèm xu hướng ↑→; AI đề xuất, GV duyệt |

---

## 3. Thông tin còn thiếu

### A. Bối cảnh dự án (quan trọng nhất, phải hỏi trước)

- Ai là người dự thi: học sinh, giáo viên hướng dẫn hay chính khách? Thi cấp trường, tỉnh hay quốc gia?
- **Hạn nộp và hạn có bản demo** là khi nào?
- Ngân sách cho tiền máy chủ và API AI mỗi tháng?
- Có **dùng thử thật** với lớp nào không? Bao nhiêu học sinh, trong bao lâu?
- Dùng trên thiết bị nào: máy tính phòng tin, máy tính bảng hay điện thoại? Mạng ở trường có ổn định không? Có micro không?
- Sau cuộc thi, ai duy trì hệ thống?

### B. Đối tượng học sinh

- Tên đề tài có cụm "**khó khăn học tập và giao tiếp**" và "**đa phương thức**". Vậy đối tượng là **học sinh bình thường** hay **học sinh có nhu cầu đặc biệt** (khó khăn học tập, rối loạn ngôn ngữ, tự kỷ…)?
- Câu trả lời thay đổi rất nhiều thứ: giao diện, mức hỗ trợ, đạo đức nghiên cứu, cách nói về "phát hiện sớm".

### C. Nội dung học liệu (khối lượng bị đánh giá quá thấp)

- Ai soạn 15–20 nhiệm vụ đầu vào và **toàn bộ ngân hàng bài cho vòng thích ứng**?
- Mỗi nội dung có thể cần nhiều phiên bản: 5 bậc độ khó, các dạng chữ / hình / từ khoá / câu mẫu / nói, kèm gợi ý và đáp án. Khối lượng này lớn hơn nhiều so với 20 câu.
- Hình ảnh lấy ở đâu? Có vướng bản quyền không?

### D. Chấm điểm câu tự luận và câu nói

- Câu "viết 2–3 câu" và câu trả lời bằng giọng nói thì **ai chấm, và thế nào là đúng?**
- Nếu dùng AI chấm, cần có thang chấm (rubric). Cần biết độ chính xác khi nhận dạng giọng tiếng Việt của trẻ 12–13 tuổi. Cần biết GV có xem lại điểm AI chấm không.
- Phần này chính là chỗ "AI đa phương thức" thực sự, nhưng file không nói gì.

### E. Đánh giá hiệu quả (bắt buộc với đề tài KHKT)

- File **không nhắc đến thực nghiệm**: làm sao chứng minh hệ thống giúp học sinh tiến bộ? Có nhóm đối chứng không? Có kiểm tra trước và sau không?
- Làm sao biết hệ thống "phát hiện đúng" khó khăn? Cần so sánh với nhận định của GV.

### F. Dữ liệu và đạo đức

- Học sinh là trẻ vị thành niên, hệ thống còn **ghi âm giọng nói**. Cần có phiếu đồng ý của phụ huynh và nhà trường, cần quy định thời gian lưu dữ liệu, ẩn danh hoá (liên quan Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân).
- Cuộc thi KHKT thường yêu cầu hồ sơ riêng cho nghiên cứu có người tham gia.

### G. Tài khoản và phân quyền

- "Không cần đăng ký phức tạp" nghĩa là ai tạo tài khoản? GV nhập danh sách lớp? Dùng mã lớp? Có tài khoản quản trị không?
- Một GV quản lý mấy lớp? Có vai trò phụ huynh không?
- Có cần xuất báo cáo (Excel/PDF) không?

---

## 4. Chỗ chưa rõ hoặc mâu thuẫn trong file

### 4.1. Danh sách kỹ năng không thống nhất

File có **3 phiên bản khác nhau**:

| Vị trí trong file | Danh sách kỹ năng |
|---|---|
| Mục 2 – Bài đánh giá | Đọc hiểu, Diễn đạt, Giao tiếp (3 nhóm) |
| Mục 3 – Hồ sơ năng lực | Đọc hiểu, Xác định ý chính, Diễn đạt viết, Diễn đạt nói, Phản hồi câu hỏi (5 kỹ năng) |
| Mục 7 – Môn Lịch sử | Nhận biết thông tin, Xác định ý chính, Hiểu nguyên nhân, Sắp xếp sự kiện, Diễn đạt, Trả lời bằng lời nói (6 kỹ năng) |

File còn trộn **kỹ năng chung** (đọc, viết, nói) với **kỹ năng riêng của môn Lịch sử** (nguyên nhân, trình tự sự kiện). Cần chốt **một bộ kỹ năng duy nhất**, vì đây là xương sống của hồ sơ năng lực, ALS và dashboard.

### 4.2. Công thức ALS mới là khung, chưa dùng được

- "Độ chính xác" khác "mức hoàn thành" ở chỗ nào?
- "Xu hướng tiến bộ" tính trên bao nhiêu bài gần nhất?
- "Mức hỗ trợ" và "số lần thử": càng nhiều thì **cộng hay trừ** điểm? Quy đổi về thang 0–100 thế nào?
- ALS tính **cho từng kỹ năng hay cho cả học sinh**?
- Học sinh mới chưa có dữ liệu thì bắt đầu từ bao nhiêu?
- Trọng số 40/20/15/15/10 dựa trên cơ sở nào? **Ban giám khảo chắc chắn sẽ hỏi câu này.**

### 4.3. Ba cơ chế điều chỉnh chồng lên nhau, chưa rõ cái nào ưu tiên

| Cơ chế | Nội dung | Bản chất |
|---|---|---|
| (a) Bảng 4 mức ALS | <50 / 50–69 / 70–84 / ≥85 | Chọn chế độ hỗ trợ |
| (b) Thang 5 bước | Hình ảnh + đoạn ngắn → Chọn từ khoá → Chọn ý chính → Tự viết ý chính → Câu hỏi mở | **Mức độ khó** |
| (c) Luật "3 lần cùng lỗi" | Chữ → Hình ảnh → Từ khoá → Câu mẫu → Nói | **Cách hỗ trợ** |

(b) và (c) là hai thứ khác nhau nhưng file trình bày như nhau. Cần quy định rõ mỗi lần chọn bài tiếp theo thì xét gì trước.

### 4.4. "Loại lỗi" chưa được định nghĩa

Luật "cùng một lỗi 3 lần" phụ thuộc hoàn toàn vào danh sách loại lỗi.
- Ai đặt ra danh sách loại lỗi?
- Ai gán loại lỗi cho từng câu trả lời: theo đáp án sai đã soạn sẵn hay để AI phân loại?

### 4.5. Tự động khép kín hay chờ giáo viên duyệt?

File vừa muốn "vòng lặp tự điều chỉnh", vừa muốn "GV duyệt đề xuất".
- Cần phân định: việc nào hệ thống **tự làm ngay** (như chọn bài tiếp theo), việc nào **phải chờ GV** (như đổi kế hoạch cho cả tuần)?
- Nếu GV bấm "Không áp dụng" thì hệ thống làm gì?
- Nếu GV bấm "Chỉnh sửa" thì sửa được những gì?

### 4.6. "Đánh giá lại" diễn ra khi nào?

Sau mỗi bài, sau N bài, hay định kỳ hằng tuần?

### 4.7. Tiêu chí 🟢🟡🔴 và mũi tên ↑→ chưa có

Dựa trên ALS, trên xu hướng, hay kết hợp cả hai? Trong khoảng thời gian bao lâu?

### 4.8. Phần "AI" thực sự nằm ở đâu?

Phần lõi khách mô tả chủ yếu là **luật cố định**. Như vậy không sai, thậm chí còn dễ giải thích, nhưng tên đề tài lại hứa "trí tuệ nhân tạo đa phương thức". Phần AI thật có thể là:
- Chấm câu viết và câu nói (nhận dạng giọng nói + mô hình ngôn ngữ).
- Phân loại lỗi trong câu trả lời.
- Sinh câu đề xuất cho GV.
- Ước lượng mức thành thạo bằng mô hình thống kê, ví dụ *Bayesian Knowledge Tracing*.

Cần thống nhất để trả lời ban giám khảo cho chặt.

### 4.9. Lời nói đặt ở cuối chuỗi hỗ trợ

Với học sinh *khó khăn giao tiếp*, "nói" có thể là thứ khó nhất chứ không phải một kiểu hỗ trợ. Điều này liên quan trực tiếp đến câu hỏi đối tượng ở mục 3B.

---

## 5. Rủi ro cần nói trước với khách

| Rủi ro | Mô tả | Hướng xử lý |
|---|---|---|
| Phạm vi quá rộng | Tên đề tài rất tham vọng ("đa phương thức", "phát hiện sớm khó khăn giao tiếp") so với thời gian thi | Chốt MVP thật hẹp: 1 chủ đề, khoảng 5 kỹ năng, chấm giọng nói ở mức cơ bản |
| Khối lượng học liệu | Ngân hàng bài nhiều mức, nhiều dạng có thể tốn công hơn cả phần code | Khách chịu trách nhiệm nội dung, cần lịch giao rõ ràng |
| Học sinh phải tự trình bày được | Theo tinh thần KHKT, học sinh phải hiểu và giải thích được thuật toán khi bị chất vấn | Nếu bên mình làm phần kỹ thuật, tính trước phần tài liệu và hướng dẫn để các em nắm được hệ thống |
| Dữ liệu trẻ em và ghi âm | Rủi ro pháp lý và đạo đức | Thiết kế ẩn danh, phiếu đồng ý, chính sách lưu trữ ngay từ đầu |
| Trọng số ALS chưa có căn cứ | Bị ban giám khảo hỏi vặn | Dẫn tài liệu tham khảo hoặc hiệu chỉnh bằng dữ liệu thử nghiệm |

---

## 6. Những câu nên hỏi khách trước (theo thứ tự ưu tiên)

1. Ai dự thi, thi cấp nào, **hạn demo và hạn nộp** là ngày nào? Ngân sách khoảng bao nhiêu?
2. Đối tượng là học sinh lớp 7 bình thường hay **học sinh có khó khăn đặc biệt**?
3. Chốt **danh sách kỹ năng** chính thức (chọn 1 trong 3 phiên bản ở mục 4.1 hoặc gộp lại).
4. **Ai soạn học liệu** (nhiệm vụ, đáp án, gợi ý, các mức độ, hình ảnh), và hạn giao là khi nào?
5. Câu tự luận và câu nói chấm theo tiêu chí nào? Có cần GV xem lại điểm do AI chấm không?
6. Việc nào hệ thống tự làm, việc nào phải chờ **GV duyệt**?
7. Có dùng thử thật không: lớp nào, bao nhiêu học sinh, bao lâu, có nhóm đối chứng không?
8. Học sinh dùng thiết bị gì, mạng thế nào, có micro không?

### Những phần bên mình nên tự đề xuất để khách duyệt

Khách không rành công nghệ, nên các phần sau **bên mình đưa phương án** cho khách chọn sẽ nhanh hơn để khách tự nghĩ:

- Cách tính chi tiết từng thành phần của ALS.
- Danh sách loại lỗi.
- Tiêu chí phân loại 🟢🟡🔴 và mũi tên xu hướng.
- Thứ tự ưu tiên giữa thang độ khó và chuỗi đổi phương pháp hỗ trợ.

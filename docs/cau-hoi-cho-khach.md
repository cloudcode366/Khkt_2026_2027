# Câu hỏi làm rõ yêu cầu phần mềm

**Đề tài:** *Hệ thống AI đa phương thức cá nhân hóa hỗ trợ phát hiện sớm khó khăn học tập và giao tiếp, thích ứng hoạt động học tập và theo dõi tiến bộ của học sinh*

Anh/chị vui lòng trả lời ngay dưới từng câu hỏi. Câu nào chưa chắc thì ghi "chưa rõ" hoặc ghi "để bên làm phần mềm đề xuất". Các câu đánh dấu ⭐ cần có trước khi bắt đầu làm.

---
tôi là dev và tôi sẽ nhắn tin và hỏi khách và điền vào tài liệu này. chủ thể trả lời là tôi(dev)
## Phần 1. Thời gian và chi phí

**1.1** ⭐ Khi nào cần có bản chạy thử đầu tiên, và khi nào cần bản hoàn chỉnh?

> Trả lời: 1/11/2026

**1.2** Chi phí vận hành hằng tháng (thuê máy chủ, phí dùng AI để chấm bài và nhận dạng giọng nói) anh/chị chấp nhận khoảng bao nhiêu? Ai trả khoản này?

> Trả lời: xin bảng giá và các mức để tham khảo

**1.3** Sau khi bàn giao, hệ thống chạy trên máy chủ của ai, và ai quản lý (thêm bài, thêm tài khoản, xử lý sự cố)?

> Trả lời: do tôi(dev) quản lý hoàn toàn, bên khách chỉ quan tâm tới việc dùng sản phẩm thôi
---

## Phần 2. Người dùng và thiết bị

**2.1** ⭐ Hệ thống dành cho học sinh lớp 7 **bình thường**, hay dành cho học sinh **có khó khăn đặc biệt** (chậm đọc, khó diễn đạt, rối loạn ngôn ngữ, tự kỷ…)?

> Trả lời: bình thường

**2.2** ⭐ Học sinh dùng thiết bị gì: máy tính, máy tính bảng hay điện thoại? Có tai nghe và micro không?

> Trả lời: phần nhiều là điện thoại, giáo viên thì là máy tính(laptop)

**2.3** Lúc học sinh làm bài, mạng internet có ổn định không? Có cần hệ thống chạy được khi mất mạng không?

> Trả lời: mạng của trường thường không được ổn định lắm

---

## Phần 3. Kỹ năng và loại lỗi

**3.1** ⭐ Trong file đề tài có 3 danh sách kỹ năng khác nhau. Anh/chị chọn danh sách nào, hoặc muốn gộp lại thế nào?

- **Danh sách A (3 nhóm):** Đọc hiểu · Diễn đạt · Giao tiếp
- **Danh sách B (5 kỹ năng):** Đọc hiểu · Xác định ý chính · Diễn đạt bằng viết · Diễn đạt bằng nói · Phản hồi câu hỏi
- **Danh sách C (6 kỹ năng, gắn với môn Lịch sử):** Nhận biết thông tin · Xác định ý chính · Hiểu nguyên nhân · Sắp xếp sự kiện · Diễn đạt · Trả lời bằng lời nói

> Trả lời: danh sách c

**3.2** ⭐ Khi học sinh làm sai, hệ thống cần phân biệt **những loại lỗi nào**? Ví dụ: hiểu sai nội dung, nhầm thời gian/nhân vật, chọn chi tiết phụ thay cho ý chính, viết chưa thành câu, bỏ trống…

> Trả lời: bạn liệt kê các loại lỗi bạn nghĩ có thể xảy ra đi, tôi sẽ quyết định
>
> ✅ **Đã chốt 16/11/2026:** 14 loại lỗi, chi tiết trong `docs/de-xuat-loai-loi.md`

---

## Phần 4. Nội dung bài học

**4.1** ⭐ Ai soạn 15–20 nhiệm vụ đánh giá đầu vào (câu hỏi, đáp án, gợi ý)? Khi nào gửi được?

> Trả lời: khách sẽ soạn, sẽ gửi sau 3 ngày kể từ ngày tôi cần

**4.2** ⭐ Ngoài bài đánh giá đầu vào, hệ thống cần **nhiều bài luyện tập từ dễ đến khó**, và một nội dung có thể cần nhiều dạng (chữ, hình ảnh, từ khoá, câu mẫu, nói). Ai soạn phần này? Khi nào gửi được?

> Trả lời: cũng là khách và cũng sẽ là 3 ngày kể từ ngày tôi cần

**4.3** Nội dung sẽ được gửi dưới dạng nào (Word, Excel, hay muốn tự nhập vào hệ thống)? Giáo viên có cần **tự thêm và sửa bài** trên hệ thống không?

> Trả lời: nội dung gửi dạng excel, có thể import, và cũng có thể tự thêm sửa bài trên chính hệ thống luôn

**4.4** Hình ảnh minh hoạ do ai cung cấp?

> Trả lời: do khách

**4.5** Bản đầu tiên chỉ làm chủ đề *Nhà Trần – kháng chiến chống Mông–Nguyên*, hay cần thêm chủ đề khác?

> Trả lời: tạm thời lấy chủ đề này trước, sẽ bổ sung sau

---

## Phần 5. Chấm điểm câu viết và câu nói

**5.1** ⭐ Với câu trả lời **viết 2–3 câu** và câu trả lời **bằng giọng nói**, thế nào thì được tính là đúng? Anh/chị có sẵn đáp án mẫu hoặc tiêu chí chấm không?

> Trả lời: chưa có
>
> ✅ **Đã chốt 16/11/2026:** thang 10 điểm (Nội dung 7 / Trọng tâm 2 / Diễn đạt 1), từ 8 điểm là đạt. Chi tiết trong `docs/de-xuat-tieu-chi-cham.md`

**5.2** Giáo viên có cần xem lại và sửa điểm do AI chấm không?

> Trả lời: có

**5.3** Có cần lưu lại file ghi âm giọng nói của học sinh không, hay chỉ cần lưu nội dung đã chuyển thành chữ? Nếu lưu thì giữ bao lâu?

> Trả lời: có lưu, lưu 1 tháng
>
> ✅ **Bổ sung 16/11/2026:** học sinh ghi tối đa 2 bản và tự chọn 1 bản để chấm. Chỉ lưu bản được chọn (1 tháng), bản còn lại xoá ngay. Xem `docs/de-xuat-tieu-chi-cham.md` mục 5

---

## Phần 6. Cách hệ thống điều chỉnh bài

**6.1** ⭐ Việc nào hệ thống **được tự làm ngay** (ví dụ: tự chọn bài tiếp theo cho học sinh), và việc nào **phải chờ giáo viên duyệt**?

> Trả lời: bạn liệt kê các công việc trước rồi tôi mới quyết được
>
> ✅ **Đã chốt 16/11/2026:** chia 3 mức (tự làm ngay / tự làm và giáo viên sửa được / chờ giáo viên duyệt), chi tiết trong `docs/de-xuat-tu-dong-va-duyet.md`

**6.2** Khi giáo viên bấm **[Chỉnh sửa]** một đề xuất của AI, giáo viên muốn sửa được những gì? Khi bấm **[Không áp dụng]**, hệ thống nên làm gì tiếp?

> Trả lời: chưa hiểu ý bạn, đưa ví dụ và đề xuất đi
>
> ✅ **Đã chốt 16/11/2026:** xem 4 ví dụ và các quyết định trong `docs/de-xuat-tu-dong-va-duyet.md`

**6.3** Sau bao lâu thì hệ thống **đánh giá lại** học sinh: sau mỗi bài, sau vài bài, hay mỗi tuần?

> Trả lời: mỗi tuần, và có nút để giáo viên chủ động luôn

**6.4** Công thức điểm ALS (40% độ chính xác, 20% hoàn thành, 15% tiến bộ, 15% mức hỗ trợ, 10% số lần thử): các con số này là bắt buộc hay chỉ là ví dụ? Anh/chị có muốn bên làm phần mềm đề xuất cách tính cụ thể không?

> Trả lời: là ví dụ và không có cách tính cụ thể và cũng không chiếu theo tài liệu khoa học nào, bạn có thể tìm các phương pháp tương tự để đạt được mục đích nhưng có tài liệu khoa học thì tốt

**6.5** Thế nào thì một học sinh được xếp vào 🟢 *Đang tiến bộ*, 🟡 *Cần theo dõi*, 🔴 *Cần hỗ trợ*? Nếu chưa có ý tưởng, anh/chị có muốn bên làm phần mềm đề xuất không?

> Trả lời: chưa có ý tưởng
>
> ✅ **Đã chốt 17/11/2026:** 4 màu ⚪ Chưa đủ dữ liệu / 🔴 Cần hỗ trợ / 🟡 Cần theo dõi / 🟢 **Học tốt** (đổi tên từ "Đang tiến bộ"). Chi tiết trong `docs/de-xuat-xep-mau-hoc-sinh.md`

---

## Phần 7. Tài khoản và báo cáo

**7.1** ⭐ Ai tạo tài khoản cho học sinh: giáo viên nhập danh sách lớp, học sinh vào bằng mã lớp, hay cách khác?

> Trả lời: giáo viên nhập danh sách lớp, hệ thống tự tạo tài khoản dựa vào tên và ngày sinh của học sinh, mật khẩu mặc định giống nhau

**7.2** Một giáo viên quản lý mấy lớp? Có cần tài khoản cho phụ huynh hoặc ban giám hiệu không?

> Trả lời: các lớp mà giáo viên phụ trách. cần tài khoản ban giám hiệu, không cần tài khoản phụ huynh

**7.3** Có cần xuất báo cáo ra Excel hoặc PDF không? Nếu có thì báo cáo gồm những gì?

> Trả lời: xuất file pdf gồm: thông tin học sinh, điểm học sinh, trạng thái học tập của học sinh, nhận xét của AI và của giáo viên.

---

**7.4** Anh/chị còn mong muốn hoặc lưu ý gì khác chưa có trong file đề tài không?

> Trả lời:

---

## Phần 8. Câu hỏi bổ sung (17/11/2026)

**8.1** Lỗi **C1 "Chép nguyên văn"** (học sinh chép lại đúng câu trong bài đọc): bên kỹ thuật đề xuất **không cho máy tự phát hiện**, vì nhiều em học thuộc lòng nên câu trả lời trùng sách là bình thường, và lỗi này chỉ ảnh hưởng tối đa 0,5 điểm Diễn đạt. Khi đó **chỉ giáo viên gán lỗi C1 bằng tay** lúc xem lại bài. Anh/chị có đồng ý không? Hay vẫn muốn máy tự phát hiện?

> Trả lời:

---

**8.2** Quy tắc xếp màu (`docs/de-xuat-xep-mau-hoc-sinh.md`), bên kỹ thuật đang hiểu như sau, anh/chị xác nhận giúp:
- "Kỹ năng **không tăng**" nghĩa là tăng **dưới 5 điểm** so với tuần trước (tức không có mũi tên ↑), không phải "không tăng chút nào".
- Điểm trung bình được **làm tròn thành số nguyên rồi mới so** với tuần trước. Ví dụ em Dũng: 79 so với 88 là giảm 9 điểm (nếu không làm tròn thì là 8,8).
- Quy tắc 🔴 "kỹ năng yếu **không tăng 2 tuần liền**" cần đủ dữ liệu 3 tuần. Nếu em mới có 2 tuần dữ liệu thì tạm xếp 🟡 "Cần theo dõi".

> Trả lời:

---

**8.3** Kỹ năng **Diễn đạt** và **Trả lời bằng lời nói** vốn được đo bằng câu viết và câu nói. Trong bài đánh giá đầu vào, để chấm được ngay trên máy khi mạng yếu, bên kỹ thuật đang dùng thêm **vài câu trắc nghiệm** cho 2 kỹ năng này (ví dụ chọn câu diễn đạt hay nhất trong 4 câu). Anh/chị có đồng ý không? Hay 2 kỹ năng này chỉ được đo bằng câu viết và câu nói?

> Trả lời:

---

**8.4** Khi giáo viên chọn loại lỗi **"Khác"**, có cần **ô ghi chú** để giáo viên mô tả lỗi đó không? (Ghi chú giúp bên mình bổ sung loại lỗi mới vào danh sách sau này.)

> Trả lời:

---

*Cảm ơn anh/chị đã dành thời gian trả lời.*

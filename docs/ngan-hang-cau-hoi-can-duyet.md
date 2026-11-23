# Ngân hàng câu hỏi seed: danh sách cần giáo viên duyệt

300 câu Lịch sử 7 trong `backend/src/Khkt.Api/Seed/questions/` do AI soạn từ nguồn internet (22/11/2026), là **bản nháp**. Giáo viên duyệt toàn bộ trước khi dùng thật; câu sai có thể **ẩn** ở trang Ngân hàng câu hỏi trên web giáo viên. Dưới đây là các câu người soạn tự đánh dấu chưa chắc 100% (ưu tiên duyệt trước) và các chi tiết cố ý không ra câu. Danh sách nguồn đầy đủ: `.trellis/tasks/11-22-question-bank-practice/research/sources-*.md`.

## Thế giới trung đại (tg-*)
### Chi tiết cố ý tránh vì các nguồn không thống nhất
- Năm B. Đi-a-xơ đến cực Nam châu Phi (1487 hay 1488).
- Năm Lan Xang thành lập (1353 hay 1354): câu hỏi dùng "giữa thế kỉ XIV", graderNote chấp nhận cả hai.
- Năm kết thúc thời kì Ăng-co (1431 hay 1432), năm lập vương triều Gúp-ta (319 hay 320).

### Các câu chưa chắc 100%
- `tg-nn-003`: phần giải thích "thị dân cần buôn bán thuận lợi nên ủng hộ thống nhất" là cách lí giải phổ biến. Nguồn chỉ ghi kết quả (xoá bỏ phân quyền, thống nhất quốc gia), không nêu rõ lí do.
- `tg-dd-007`, `tg-dd-013`: cách phiên âm "Ta-giơ Ma-han", "Sa Gia-han" chưa đối chiếu được trực tiếp với SGK (sự kiện đã kiểm chứng trên Wikipedia).
- `tg-dd-011`: graderNote nhắc ý "chuyến đi cho thấy Trái Đất hình cầu" (cách nói phổ biến trong SGK, chưa tìm thấy trên trang lý thuyết đã đọc).
- `tg-nb-005`, `tg-dd-001`: phiên âm "Ca-li-cút" (VietJack ghi "Can-li-cút"); chi tiết này chỉ có trong gợi ý, không nằm trong đáp án.
- `tg-yc-008`, `tg-dd-004`: cụm "đề cao con người" là cách diễn đạt khái quát về Phục hưng, không trích từ nguồn.
- `tg-ln-004`: gợi ý nhắc bài thơ "Tĩnh dạ tứ" (của Lý Bạch) dựa trên kiến thức phổ thông, chưa tra nguồn. keyPoints có nêu Tam quốc diễn nghĩa và Hồng lâu mộng, nhưng trang SGK tóm tắt chỉ nêu Tây du kí và Thuỷ hử.
- `tg-sx-007`: thứ tự Ăng-co Vát (thời Su-ry-a-vác-man II) trước Ăng-co Thom (thời Giay-a-vác-man VII) dựa trên năm trị vì trên Wikipedia.

## Ngô – Đinh – Tiền Lê – Lý (nl-*)
### Chi tiết cố ý KHÔNG ra câu (nguồn mâu thuẫn / chưa chắc)
- Năm Lê Hoàn lên ngôi (980 hay 981) → không hỏi năm.
- Năm hạ thành Ung Châu (cuối 1075 hay đầu 1076) → không hỏi.
- Tác giả bài "Nam quốc sơn hà" → không hỏi, graderNote ghi rõ.
- Năm kết thúc nhà Lý (1225/1226) → không hỏi.
- Năm viết Chiếu dời đô (1009/1010) → chỉ gắn với việc dời đô 1010.
- Truyện cờ lau tập trận, "10 đạo" quân, quân số cụ thể của quân Tống → không dùng.

### Câu chưa chắc 100%
- nl-nb-016: đáp án nhiễu "Phố Hiến", "Hội An" gắn mã A2 (nổi tiếng thế kỉ sau) — đúng về đại thể, nhưng là đáp án nhiễu dựa trên kiến thức chung.
- nl-nb-017: diễn đạt "vùng ven biển Đông Bắc (vùng Đông Kênh)" gộp cách gọi của hai bộ sách.
- nl-yc-011, nl-ln-013 (passage/keyPoints phòng tuyến Như Nguyệt): chi tiết cọc tre, hố chông, trại Thị Cầu/Phấn Động lấy từ Wikipedia tiếng Việt qua kết quả tìm kiếm, không fetch trực tiếp được.
- nl-dd-009, nl-ln-015: gắn "Nam quốc sơn hà" với kháng chiến chống Tống theo truyền thống/SGK; không nêu tác giả.
- nl-sx-011: thứ tự dựa vào năm 987 của lễ tịch điền (nguồn báo chí, không phải SGK).
- nl-sx-013: mốc Dương Tam Kha cướp ngôi (944) và niên hiệu Thái Bình (970) từ Wikipedia tiếng Anh.
- nl-yc-002, nl-nn-014 (WRITE): chi tiết "liên kết với Trần Lãm" — có trong SGK CTST; SGK khác có thể không nhắc.

## Trần – Hồ – Lam Sơn – Lê sơ – Champa (tl-*)
### Chi tiết cố ý không ra câu (vì nguồn mâu thuẫn hoặc dễ sai)
- Năm ban hành Quốc triều hình luật. Bộ luật thời Trần (1341?).
- Năm chia 13 đạo thừa tuyên (1466 hay 1471).
- Năm của lệ tam khôi, Quốc học viện. Năm Trần Nhân Tông nhường ngôi hoặc xuất gia.
- Năm của chuyện Lê Lai cứu chúa (1418 hay 1419).
- Tên tỉnh hiện nay của các di tích Chăm hay gốm Chu Đậu (do sáp nhập tỉnh năm 2025).
- Mốc người Việt bắt đầu khai phá Nam Bộ.

### Câu chưa chắc 100%
- **tl-sx-007**: thứ tự "Hội thề Đông Quan → Bình Ngô đại cáo". Có nguồn ghi bài cáo viết cuối 1427 hoặc đầu 1428. Nguồn bám sách giáo khoa ghi tháng Chạp năm Đinh Mùi (đầu 1428), tức là sau hội thề (10/12/1427).
- **tl-yc-011, tl-dd-013, tl-sx-007**: ghi "Liễu Thăng bị giết ở Chi Lăng". Wikipedia ghi chính xác là núi Mã Yên thuộc vùng Chi Lăng.
- **tl-nn-014**: mục đích của chế độ thái thượng hoàng ("tránh tranh giành ngôi, vua con có kinh nghiệm"). Đây là cách giải thích phổ biến trong bài giảng, nguồn chỉ nêu rõ ý "giữ vững ngôi vua họ Trần".
- **tl-nn-009**: lí do vào Nghệ An ("đất rộng, người đông, địa thế hiểm"). Đây là cách diễn đạt thông dụng của kế Nguyễn Chích, không kiểm chứng được nguyên văn.
- **tl-yc-005, tl-ln-010**: chi tiết "quân Nguyên ở Vạn Kiếp" thiếu lương.
- **tl-ln-008**: "từ năm 1484 dựng bia". Năm 1484 lấy theo kết quả tìm kiếm, Wikipedia (phần đã đọc) không nêu.

# Bộ câu hỏi riêng theo giáo viên

## Bối cảnh
Hiện cả trường dùng chung một ngân hàng câu hỏi:
- `PracticeService` lấy mọi câu `!Hidden` để giao luyện tập, không phân biệt lớp/giáo viên.
- `QuestionEntity.CreatedBy` đã lưu người nhập (null = câu có sẵn) nhưng chưa dùng để lọc.
- Cờ `Hidden` là toàn trường: giáo viên A ẩn câu thì lớp giáo viên B cũng mất câu đó.

## Mục tiêu
Mỗi giáo viên có bộ câu hỏi riêng cho lớp mình, vẫn dùng chung kho câu có sẵn (300 câu Lịch sử 7).

## Quyết định đã chốt (2026-11-25)
- Đổi giáo viên của lớp → lớp dùng bộ câu của **giáo viên mới** (xét theo `ClassEntity.TeacherId` lúc giao bài).
- Câu do **BGH nhập là câu chung** (giao cho mọi lớp).
- **Chưa** làm chia sẻ câu riêng thành câu chung (ngoài phạm vi).
- Bài đầu vào (placement) **không** bị ảnh hưởng.
- Cờ `Hidden` cũ giữ nguyên, đổi nghĩa thành **"BGH ẩn toàn trường"**; ẩn theo giáo viên lưu riêng.

## Yêu cầu
- R1. Câu có sẵn (`CreatedBy = null`) và câu do BGH nhập là **câu chung**, giao cho mọi lớp.
- R2. Câu giáo viên nhập là **câu riêng** của giáo viên đó: chỉ giao luyện tập cho học sinh thuộc lớp mà giáo viên đó đang phụ trách. Học sinh ở nhiều lớp (nhiều giáo viên) nhận câu riêng của tất cả các giáo viên đó.
- R3. Ẩn/hiện theo từng giáo viên: giáo viên ẩn một câu (chung hoặc của mình) chỉ ảnh hưởng lớp của mình. Học sinh thuộc nhiều giáo viên: câu bị bất kỳ giáo viên nào của em ẩn thì không giao.
- R4. BGH ẩn câu = ẩn toàn trường (không lớp nào nhận). Giáo viên không bỏ ẩn được câu BGH đã ẩn; giao diện hiển thị rõ "BGH đã ẩn".
- R5. Trang Ngân hàng (web), giáo viên: thấy câu chung + câu của mình; bộ lọc "Tất cả / Câu chung / Câu của tôi". Không thấy (và không thao tác được) câu riêng của giáo viên khác. Danh sách chủ đề cũng chỉ lấy từ câu giáo viên thấy được.
- R6. BGH thấy mọi câu; lọc được "Tất cả / Câu chung / theo từng giáo viên". Mỗi câu hiển thị nguồn (Có sẵn / BGH / tên giáo viên).
- R7. Dữ liệu cũ: câu đã nhập trước đây do giáo viên nhập → thành câu riêng của giáo viên đó; do BGH nhập → câu chung. `Hidden = true` cũ giữ nguyên nghĩa ẩn toàn trường.
- R8. Bài làm cũ giữ nguyên; `attemptCount` không đổi; xem bài làm / chấm / thống kê không phụ thuộc bộ câu.
- R9. Mã câu vẫn duy nhất toàn ngân hàng (nhập trùng mã với câu của giáo viên khác vẫn báo lỗi trùng).

## Ngoài phạm vi
- Chia sẻ / duyệt câu riêng thành câu chung.
- Sửa / xoá câu hỏi.
- Chuyển quyền sở hữu câu khi giáo viên nghỉ.

## Tiêu chí chấp nhận
- [ ] Học sinh lớp GV A chỉ nhận câu chung + câu của A (không có câu của B) trong luyện tập.
- [ ] GV A ẩn câu chung → lớp A không nhận, lớp B vẫn nhận.
- [ ] BGH ẩn câu → không lớp nào nhận; GV bỏ ẩn câu đó bị từ chối.
- [ ] Câu BGH nhập được giao cho mọi lớp.
- [ ] Đổi giáo viên lớp → học sinh lớp nhận câu riêng của giáo viên mới, không còn câu riêng của giáo viên cũ.
- [ ] Trang Ngân hàng của GV A không hiện câu riêng của GV B; ẩn/hiện câu của B → 404.
- [ ] BGH lọc được theo giáo viên.
- [ ] Migration EF chạy được trên DB hiện có, không mất dữ liệu.
- [ ] Test backend cho lọc luyện tập + ngân hàng theo quyền; test web (mock) cho bộ lọc.
- [ ] Cập nhật `backend/README.md` và hướng dẫn web giáo viên.

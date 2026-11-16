# Đề xuất tiêu chí xếp màu 🟢🟡🔴 cho học sinh

> **Trả lời cho câu 6.5** trong `docs/cau-hoi-cho-khach.md`
> **Ngày soạn:** 16/11/2026 · **Trạng thái:** ✅ Đã chốt ngày 17/11/2026 (xem mục "Quyết định đã chốt" ở cuối)
> **Liên quan:** `docs/de-xuat-tu-dong-va-duyet.md` (đã chốt: màu do hệ thống tự xếp, giáo viên đổi được kèm lý do)

---

## Màu dùng để làm gì

Trên **bảng theo dõi lớp**, mỗi học sinh có một màu. Nhờ đó giáo viên mở máy ra là biết ngay **em nào cần để ý trước**, không phải đọc từng hồ sơ.

Màu được tính từ **2 thông tin** mà giáo viên nào cũng hiểu được:

| Thông tin | Nghĩa là gì |
|---|---|
| **Điểm năng lực từng kỹ năng** (0–100) | Em đang ở mức nào ở từng kỹ năng trong 6 kỹ năng đã chốt. **Dưới 50** được coi là **kỹ năng yếu** (giống mức "ôn lại, hỗ trợ nhiều" trong file đề tài gốc) |
| **Xu hướng so với tuần trước** | Điểm trung bình 6 kỹ năng của em tăng, giảm hay đi ngang so với lần đánh giá tuần trước |

> Cách tính chính xác "điểm năng lực" (công thức ALS) do dev kỹ thuật đề xuất riêng. Tài liệu này chỉ quy định **từ điểm đó xếp màu thế nào**.

---

## 1. Mũi tên xu hướng ↑ → ↓

So **điểm trung bình 6 kỹ năng** tuần này với tuần trước:

| Mũi tên | Khi nào |
|---|---|
| **↑ Tăng** | Tăng từ 5 điểm trở lên |
| **→ Đi ngang** | Thay đổi dưới 5 điểm (tăng hoặc giảm) |
| **↓ Giảm** | Giảm từ 5 điểm trở lên |

Mỗi kỹ năng riêng cũng có mũi tên theo cùng quy tắc, hiện trong trang chi tiết của học sinh. Tuần đầu tiên chưa có tuần trước để so nên **chưa có mũi tên**.

---

## 2. Quy tắc xếp màu

Hệ thống xét **từ trên xuống**. Học sinh khớp điều kiện nào trước thì nhận màu đó.

| Màu | Tên | Điều kiện (chỉ cần khớp **một** điều kiện) |
|---|---|---|
| ⚪ | **Chưa đủ dữ liệu** | Em chưa làm bài đánh giá đầu vào |
| 🔴 | **Cần hỗ trợ** | • Có **từ 2 kỹ năng yếu** (dưới 50) <br>• Có **1 kỹ năng yếu** và kỹ năng đó **không tăng 2 tuần liền** <br>• Điểm trung bình **giảm từ 10 điểm trở lên** so với tuần trước |
| 🟡 | **Cần theo dõi** | • Có **1 kỹ năng yếu** nhưng đang tăng, hoặc mới yếu tuần đầu <br>• Điểm trung bình **giảm từ 5 đến dưới 10 điểm** <br>• Tuần này em làm **chưa được một nửa** số bài được giao |
| 🟢 | **Học tốt** | Còn lại: không có kỹ năng nào dưới 50, điểm không giảm đáng kể, làm đủ bài |

Mỗi màu luôn đi kèm **một dòng lý do**, để giáo viên biết vì sao em bị xếp như vậy. Ví dụ:
> 🔴 *Có 3 kỹ năng dưới 50: Xác định ý chính 40, Diễn đạt 45, Nhận biết thông tin 48.*

---

## 3. Khi nào màu thay đổi

- Màu được tính lại **mỗi tuần một lần**, sau bài đánh giá lại hằng tuần, và **khi giáo viên bấm nút đánh giá lại**.
- Màu **không** đổi sau từng bài tập, để bảng theo dõi không nhảy màu liên tục chỉ vì một bài làm tốt hay làm kém.
- Giáo viên **đổi được màu** cho một em, kèm lý do. Màu đó giữ tới lần đánh giá lại tuần sau (đã chốt).
- Em ở màu 🔴 **2 tuần liền** thì hệ thống đề nghị giáo viên gặp riêng em (đã chốt, đề xuất số 3.5).

---

## 4. Ví dụ: một lớp có 5 học sinh

Viết tắt 6 kỹ năng: **NB** Nhận biết thông tin · **YC** Xác định ý chính · **NN** Hiểu nguyên nhân · **SX** Sắp xếp sự kiện · **DĐ** Diễn đạt · **LN** Trả lời bằng lời nói

| Học sinh | NB | YC | NN | SX | DĐ | LN | TB tuần này | TB tuần trước | Xu hướng | Màu | Lý do |
|---|---|---|---|---|---|---|---|---|---|---|---|
| An | 78 | 72 | 80 | 70 | 75 | 68 | 74 | 69 | ↑ | 🟢 | Không có kỹ năng yếu, đang tăng |
| Bình | 65 | 58 | **45** | 60 | 70 | 62 | 60 | 54 | ↑ | 🟡 | Hiểu nguyên nhân 45, nhưng đang tăng |
| Cường | **48** | **40** | 52 | 55 | **45** | 60 | 50 | 51 | → | 🔴 | 3 kỹ năng dưới 50 |
| Dũng | 85 | 80 | 78 | 82 | 76 | 74 | 79 | 88 | ↓ | 🟡 | Điểm trung bình giảm 9 điểm |
| Hoa | – | – | – | – | – | – | – | – | – | ⚪ | Chưa làm bài đánh giá đầu vào |

Dũng học tốt hơn Bình, nhưng **vẫn được xếp 🟡** vì điểm giảm khá mạnh trong một tuần. Đây đúng là tinh thần **"phát hiện sớm"** của đề tài: giáo viên được báo ngay khi một em đang đi xuống, kể cả khi em vẫn còn điểm cao.

### Bảng theo dõi lớp hiển thị thế nào

```
Lớp 7A  ·  35 học sinh  ·  Tuần 3
🔴 5 cần hỗ trợ   🟡 10 cần theo dõi   🟢 18 học tốt   ⚪ 2 chưa đủ dữ liệu

🔴 Cường      50 →   3 kỹ năng dưới 50
🔴 ...
🟡 Dũng       79 ↓   Điểm trung bình giảm 9 điểm
🟡 Bình       60 ↑   Hiểu nguyên nhân 45, đang tăng
🟢 An         74 ↑
⚪ Hoa         –     Chưa làm bài đánh giá đầu vào
```

Danh sách tự xếp **🔴 lên đầu**, rồi tới 🟡, 🟢, ⚪.

---

## Quyết định đã chốt (17/11/2026)

| # | Câu hỏi | Quyết định |
|---|---|---|
| 1 | Quy tắc xếp màu và ngưỡng 50 điểm cho "kỹ năng yếu" | **Đồng ý**, giữ nguyên quy tắc ở mục 2 và ngưỡng 50 điểm |
| 2 | Thêm màu ⚪ "Chưa đủ dữ liệu" | **Có** |
| 3 | Tên màu 🟢 | **"Học tốt"** (thay cho "Đang tiến bộ" trong file đề tài gốc) |
| 4 | Màu chỉ tính lại mỗi tuần và khi giáo viên bấm đánh giá lại | **Đồng ý** |
| 5 | Làm chưa được một nửa số bài được giao thì xếp 🟡 | **Giữ** |
| 6 | Ngưỡng mũi tên ±5 điểm, mức "giảm mạnh" 10 điểm | **Hợp lý**, giữ nguyên |

**Bốn màu chính thức:** ⚪ Chưa đủ dữ liệu · 🔴 Cần hỗ trợ · 🟡 Cần theo dõi · 🟢 Học tốt

---

## ⚠️ Cần dev kỹ thuật quyết định

- **Các ngưỡng (50 điểm, ±5, 10 điểm) phụ thuộc cách tính điểm năng lực (ALS).** Khi dev chốt công thức ALS, cần chạy thử trên dữ liệu thật hoặc dữ liệu giả lập để xem tỷ lệ 🟢🟡🔴 trong một lớp có hợp lý không. Ví dụ không nên có 80% lớp bị 🔴.
- **Hệ thống phải lưu điểm từng kỹ năng theo từng tuần** để tính được điều kiện "không tăng 2 tuần liền" và vẽ mũi tên xu hướng.
- **Tính "số bài được giao"** khi kế hoạch tuần do giáo viên chỉnh sửa hoặc không áp dụng (đã chốt ở `docs/de-xuat-tu-dong-va-duyet.md`).

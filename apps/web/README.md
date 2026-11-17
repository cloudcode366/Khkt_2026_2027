# Web giáo viên và ban giám hiệu (demo)

Vite + React + TypeScript + React Router + Tailwind CSS + Vitest. Hiện chạy bằng **dữ liệu giả lập (mock)** trong bộ nhớ: tải lại trang thì dữ liệu về như cũ.

## Chạy

```bash
cd apps/web
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck (tsc -b) + build
npm run lint       # oxlint
npm test           # vitest run
```

Tài khoản demo (mật khẩu `123456`):

| Tài khoản | Vai trò |
|---|---|
| `gv.lan` | Giáo viên Nguyễn Thị Lan, lớp 7A: xem, đổi màu, sửa điểm, duyệt đề xuất |
| `bgh.hung` | Ban giám hiệu: chỉ xem, chỉ thấy đề xuất đã duyệt |

## Màn hình

- `/lop`: bảng theo dõi lớp. Đếm 🔴🟡🟢⚪, danh sách sắp 🔴 → 🟡 → 🟢 → ⚪, giáo viên đổi màu kèm lý do bắt buộc.
- `/hoc-sinh/:id`: 6 kỹ năng kèm mũi tên, biểu đồ điểm trung bình theo tuần, bài làm kèm mã và tên loại lỗi.
- `/can-xem-lai` (chỉ giáo viên): sửa từng tiêu chí 7/2/1 và loại lỗi. Câu nói máy nghe không rõ được tô nổi.
- `/de-xuat`: [Đồng ý] / [Chỉnh sửa] / [Không áp dụng]. Đề xuất chưa xử lý từ 3 ngày trở lên có nhãn nhắc.

## Cấu trúc

```
src/
  domain/   kiểu dữ liệu chung (types.ts chép từ design.md), xếp màu (status.ts), rubric, ALS tạm (skillScorer.ts) và unit test
  api/      interface (types.ts), chọn bản cài đặt (index.ts), mock/ (seed.ts chứa toàn bộ dữ liệu giả lập)
  auth/     đăng nhập (context)
  pages/    các màn hình
  components/
```

Chọn API qua biến môi trường `VITE_API_MODE` (`mock` mặc định; `http` chưa làm), xem `.env.example`.

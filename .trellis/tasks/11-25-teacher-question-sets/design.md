# Thiết kế: Bộ câu hỏi riêng theo giáo viên

## Mô hình dữ liệu

### `QuestionEntity` — thêm `OwnerTeacherId` (string?, có index)
- `null` = câu chung (seed hoặc BGH nhập). Khác null = câu riêng của giáo viên đó.
- Lý do không suy từ `CreatedBy` + role lúc truy vấn: tách "ai nhập" (audit) khỏi "thuộc bộ nào"; truy vấn luyện tập không phải join `users`; sau này chia sẻ câu chỉ cần set `OwnerTeacherId = null`.
- `Hidden` giữ nguyên cột, đổi nghĩa: **BGH ẩn toàn trường**. Chỉ BGH đổi được.

### Bảng mới `question_hides` (`QuestionHideEntity`)
| Cột | Kiểu | Ghi chú |
|---|---|---|
| TeacherId | string | PK (ghép) |
| QuestionId | string | PK (ghép), index |
| CreatedAt | DateTimeOffset | |

Giáo viên ẩn câu = thêm dòng; bỏ ẩn = xoá dòng.

### Migration `AddTeacherQuestionSets`
1. `AddColumn OwnerTeacherId` + index.
2. `CreateTable question_hides`.
3. Dữ liệu (SQL): `UPDATE questions SET "OwnerTeacherId" = "CreatedBy" WHERE "CreatedBy" IN (SELECT "Id" FROM users WHERE "Role" = 'TEACHER')`.
   Câu BGH nhập / seed giữ null. `Hidden` không đổi. Down: drop table + column.

## Quy tắc (một chỗ: `QuestionScope` static helper trong `Domain` hoặc trong `QuestionBankService`)
- **Giáo viên thấy câu** q ⇔ `q.OwnerTeacherId == null || q.OwnerTeacherId == teacher.Id`.
- **Ẩn với giáo viên** t ⇔ `q.Hidden || hides(t, q)`.
- **Luyện tập** cho học sinh s: `teachers = classes.Where(c => c.StudentIds.Contains(s.Id)).Select(c => c.TeacherId)`.
  Ứng viên: `!q.Hidden && (q.OwnerTeacherId == null || teachers ∋ q.OwnerTeacherId) && !∃ hide(t ∈ teachers, q)`
  rồi áp tiếp luật bài đầu vào như hiện có. Học sinh không thuộc lớp nào → chỉ câu chung không bị BGH ẩn.
- Import: TEACHER → `OwnerTeacherId = actor.Id`; PRINCIPAL → `null`. `CreatedBy` vẫn = actor.Id.

## Hợp đồng API

### `QuestionBankItem` (thêm trường, giữ trường cũ)
```
{ question, hidden, attemptCount, createdBy?, createdAt?,
  ownerId?: string,          // không có = câu chung
  ownerName?: string,        // tên giáo viên sở hữu (chỉ khi có ownerId)
  hiddenBySchool: boolean }  // BGH ẩn toàn trường
```
- `hidden` = trạng thái ẩn **với người xem**: giáo viên → `Hidden || mình đã ẩn`; BGH → `Hidden`.

### `GET /api/questions` — thêm `scope`, `ownerId`
- `scope`: `all` (mặc định) | `shared` | `mine` (câu chính người xem nhập, theo `CreatedBy`). Giá trị khác → 400. Web của BGH không hiện lựa chọn `mine`; BGH lọc theo giáo viên bằng `ownerId`.
- `ownerId`: chỉ BGH; lọc câu riêng của giáo viên đó. Giáo viên gửi `ownerId` khác mình → trả rỗng (không lộ).
- Giáo viên luôn bị giới hạn bởi quy tắc "thấy câu". `includeHidden=false` loại câu `hidden` (theo người xem).
- `GET /api/questions/topics`: giáo viên chỉ lấy chủ đề từ câu mình thấy.

### `PUT /api/questions/{id}/hidden` `{ hidden }`
- Giáo viên: câu không thấy được → 404. Thêm/xoá dòng `question_hides`. Bỏ ẩn câu có `Hidden = true` → 409 "Câu này đã được ban giám hiệu ẩn toàn trường." (không đổi gì). Ẩn câu đã bị BGH ẩn → vẫn ghi dòng riêng (để khi BGH bỏ ẩn, lớp mình vẫn ẩn).
- BGH: đổi `Hidden` (toàn trường) như hiện tại.

### Import
- Không đổi hình dạng. Kiểm trùng mã vẫn trên toàn ngân hàng (R9).

## Web (`apps/web`)
- `api/types.ts`: thêm trường item + `QuestionFilter.scope?: 'all'|'shared'|'mine'`, `ownerId?: string`.
- `api/http`: truyền `scope`, `ownerId`.
- `api/mock`: mô phỏng cùng quy tắc (owner theo người nhập là TEACHER, hide theo giáo viên, BGH ẩn toàn trường) để chạy demo/test không cần server.
- `QuestionBankPage`:
  - Giáo viên: select "Nguồn": Tất cả / Câu chung / Câu của tôi.
  - BGH: select "Nguồn": Tất cả / Câu chung / từng giáo viên (`api.accounts.listTeachers()`).
  - Cột/nhãn nguồn: "Có sẵn" / "BGH nhập" / "Của tôi" / tên giáo viên. Chi tiết câu hiện nguồn.
  - Câu `hiddenBySchool` với giáo viên: nhãn "BGH đã ẩn", không có nút "Hiện lại".
  - Mô tả đầu trang theo vai trò (GV: ẩn chỉ ảnh hưởng lớp của mình; BGH: ẩn áp dụng toàn trường; câu bạn nhập chỉ giao cho lớp bạn).

## App học sinh
Không đổi: server đã lọc trong `/api/practice/session`.

## Tương thích / rollback
- Trường mới đều thêm, không bỏ trường cũ → app/web cũ vẫn chạy.
- Rollback: `dotnet ef database update AddQuestionBank` (Down xoá bảng + cột; mất trạng thái ẩn theo giáo viên, không mất câu/bài làm).

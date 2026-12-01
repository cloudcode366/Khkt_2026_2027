# Kế hoạch triển khai

## Backend (`backend/src/Khkt.Api`)
1. [ ] `Data/Entities.cs`: thêm `QuestionEntity.OwnerTeacherId`, `QuestionHideEntity`; cập nhật XML doc của `Hidden` (BGH ẩn toàn trường).
2. [ ] `Data/AppDbContext.cs`: `DbSet<QuestionHideEntity> QuestionHides`, bảng `question_hides`, PK ghép, index `QuestionId`; index `questions.OwnerTeacherId`.
3. [ ] Migration `AddTeacherQuestionSets` (`dotnet ef migrations add` qua `DesignTimeFactory`), thêm `migrationBuilder.Sql` backfill owner từ `CreatedBy` của giáo viên.
4. [ ] `QuestionBankService`: `QuestionFilter` thêm `Scope`, `OwnerId`; lọc theo quyền; `ToItem` thêm `OwnerId`, `OwnerName`, `HiddenBySchool`, `hidden` theo người xem; `TopicsAsync` theo quyền; `ImportAsync` set owner; `SetHiddenAsync` tách GV/BGH (404/409).
5. [ ] `ApiEndpoints.cs`: nhận `scope`, `ownerId` query.
6. [ ] `PracticeService`: lọc ứng viên theo giáo viên của học sinh + hides.
7. [ ] Tests (`backend/tests/Khkt.Api.Tests`): `QuestionBankTests` (GV A không thấy câu B, scope, ownerId BGH, hide riêng, 404, 409, BGH ẩn toàn trường, BGH import = câu chung, topics); `PracticeTests` (lớp A/B, hide A không ảnh hưởng B, đổi giáo viên lớp).

## Web (`apps/web`)
8. [ ] `api/types.ts`, `api/http/index.ts`, `api/mock/index.ts` (+ `mock.test.ts`).
9. [ ] `pages/QuestionBankPage.tsx`: bộ lọc nguồn theo vai trò, nhãn nguồn, "BGH đã ẩn".
10. [ ] Smoke test nếu có kịch bản ngân hàng trong `App.smoke.test.tsx`.

## Tài liệu
11. [ ] `backend/README.md`: bảng endpoint `/api/questions*`, `/api/practice/session`.
12. [ ] `docs/huong-dan/web-giao-vien.md`: mục Ngân hàng (câu chung/câu của tôi, ẩn chỉ ảnh hưởng lớp mình). Lưu ý file đang có thay đổi chưa commit của người dùng — chỉ sửa đúng mục.

## Kiểm tra
- `cd backend && dotnet build && dotnet test`
- `cd apps/web && npm run lint && npx tsc -b && npm test` (theo script có trong package.json)
- Kiểm migration: `dotnet ef migrations script AddQuestionBank AddTeacherQuestionSets` xem SQL.

## Rollback
- Code: revert commit. DB: `dotnet ef database update AddQuestionBank`.

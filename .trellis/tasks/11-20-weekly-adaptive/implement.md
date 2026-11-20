# Kế hoạch thực hiện

1. Backend domain: `WeeklyScoring` (điểm tuần theo khoảng ngày + mang điểm tuần trước), `ErrorCounter`, `ProposalRules` (hàm thuần, test trước).
2. Data: `SnapshotSource.Weekly/Manual`, cột `Proposal.Data`, `Proposal.WeekStart`; migration `AddWeeklyAdaptive`.
3. Services: `WeeklyCloseService` (job), `ReevaluateAsync` trong ClassService, tính assigned/done thật trong dashboard, `overdueProposals`, bộ đếm lỗi + điểm trong tuần ở student detail, `editedPlan` khi duyệt.
4. Endpoint `POST /api/classes/{id}/reevaluate` (GV lớp) + README.
5. Web: types, http + mock, nút "Đánh giá lại", dòng nhắc, bộ đếm lỗi ở chi tiết học sinh, ô số bài khi chỉnh sửa kế hoạch tuần.
6. Kiểm tra: `cd backend && dotnet build Khkt.sln && dotnet test`; `cd apps/web && npm run typecheck && npm run lint && npm test`; `cd apps/mobile && npx tsc --noEmit && npm test`; chạy thử migration trên Postgres tạm (Docker) nếu có.

Điểm quay lui: migration chỉ thêm cột → gỡ được bằng migration ngược; job tắt được bằng `Weekly:JobEnabled=false`.

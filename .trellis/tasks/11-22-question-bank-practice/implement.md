# Kế hoạch
1. Song song: 3 agent nội dung (mỗi agent ~100 câu, có nguồn) · agent BANK · agent PRACTICE.
2. BANK: Topic/Hidden + migration `AddQuestionBank`; validator + ContentSeeder đọc `Seed/questions/*.json`; API ngân hàng; web trang ngân hàng + Excel mẫu/nhập; test.
3. PRACTICE: PracticeService + `GET /api/practice/session`; mobile màn luyện tập + home; hàm chọn câu thuần + test.
4. Phiên chính: nối (lọc Hidden trong luyện tập), chạy validator trên 3 file nội dung, trellis-check toàn bộ.
5. Kiểm tra: `cd backend && dotnet build Khkt.sln && dotnet test`; `cd apps/web && npm run typecheck && npm run lint && npm test`; `cd apps/mobile && npx tsc --noEmit && npm run lint && npm test`.
6. Deploy: backup DB → migration → api/web/student; OTA Android.
Quay lui: migration chỉ thêm cột; ẩn câu thay vì xoá.

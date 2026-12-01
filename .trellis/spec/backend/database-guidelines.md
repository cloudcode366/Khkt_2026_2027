# Database Guidelines

> Database patterns and conventions for this project.

---

## Overview

<!--
Document your project's database conventions here.

Questions to answer:
- What ORM/query library do you use?
- How are migrations managed?
- What are the naming conventions for tables/columns?
- How do you handle transactions?
-->

(To be filled by the team)

---


---

## Migrations

- EF Core + Npgsql. Migration nằm ở `backend/src/Khkt.Api/Data/Migrations`, app tự `MigrateAsync()` lúc khởi động (test dùng InMemory → `EnsureCreated`, **không** chạy migration).
- Tạo: `cd backend/src/Khkt.Api && dotnet ef migrations add <Tên> -o Data/Migrations` (dùng `DesignTimeFactory`, không cần DB).
- Chuyển dữ liệu cũ (backfill) viết bằng `migrationBuilder.Sql(...)` ngay trong migration, tên cột phải để trong ngoặc kép (`"OwnerTeacherId"`), enum lưu dạng chuỗi (`"Role" = 'TEACHER'`). Ví dụ: `20261125094743_AddTeacherQuestionSets`.
- Vì test không chạy migration, kiểm SQL bằng `dotnet ef migrations script <Trước> <Mới>` và nên chạy thử up/down trên Postgres tạm (`docker run --rm postgres:17-alpine`, `dotnet ef database update --connection ...`).

## Query Patterns

- Cột JSON (`HasJson()`: `ClassEntity.StudentIds`, `UserEntity.ClassIds`, `QuestionEntity.Data`…) **không** dịch được sang SQL → tải về rồi lọc trong bộ nhớ (dữ liệu nhỏ). `List<string>.Contains(cột text)` thì dịch được.

---

## Naming Conventions

<!-- Table names, column names, index names -->

(To be filled by the team)

---

## Common Mistakes

<!-- Database-related mistakes your team has made -->

(To be filled by the team)

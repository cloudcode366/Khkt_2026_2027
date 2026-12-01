using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Khkt.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddTeacherQuestionSets : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "OwnerTeacherId",
                table: "questions",
                type: "text",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "question_hides",
                columns: table => new
                {
                    TeacherId = table.Column<string>(type: "text", nullable: false),
                    QuestionId = table.Column<string>(type: "text", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_question_hides", x => new { x.TeacherId, x.QuestionId });
                });

            migrationBuilder.CreateIndex(
                name: "IX_questions_OwnerTeacherId",
                table: "questions",
                column: "OwnerTeacherId");

            migrationBuilder.CreateIndex(
                name: "IX_question_hides_QuestionId",
                table: "question_hides",
                column: "QuestionId");

            // Dữ liệu cũ: câu giáo viên đã nhập thành câu riêng của giáo viên đó; câu BGH nhập / có sẵn giữ là câu chung.
            // Cờ Hidden cũ giữ nguyên, nghĩa mới là "BGH ẩn toàn trường".
            migrationBuilder.Sql(
                """
                UPDATE questions SET "OwnerTeacherId" = "CreatedBy"
                WHERE "CreatedBy" IN (SELECT "Id" FROM users WHERE "Role" = 'TEACHER');
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "question_hides");

            migrationBuilder.DropIndex(
                name: "IX_questions_OwnerTeacherId",
                table: "questions");

            migrationBuilder.DropColumn(
                name: "OwnerTeacherId",
                table: "questions");
        }
    }
}

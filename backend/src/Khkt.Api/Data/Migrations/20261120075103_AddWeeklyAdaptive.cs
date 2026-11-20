using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Khkt.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddWeeklyAdaptive : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Assigned",
                table: "weekly_snapshots",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Completed",
                table: "weekly_snapshots",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Data",
                table: "proposals",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "WeekStart",
                table: "proposals",
                type: "text",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "weekly_closes",
                columns: table => new
                {
                    ClassId = table.Column<string>(type: "text", nullable: false),
                    WeekStart = table.Column<string>(type: "text", nullable: false),
                    ClosedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Baseline = table.Column<bool>(type: "boolean", nullable: false),
                    ProposalsCreated = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_weekly_closes", x => new { x.ClassId, x.WeekStart });
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "weekly_closes");

            migrationBuilder.DropColumn(
                name: "Assigned",
                table: "weekly_snapshots");

            migrationBuilder.DropColumn(
                name: "Completed",
                table: "weekly_snapshots");

            migrationBuilder.DropColumn(
                name: "Data",
                table: "proposals");

            migrationBuilder.DropColumn(
                name: "WeekStart",
                table: "proposals");
        }
    }
}

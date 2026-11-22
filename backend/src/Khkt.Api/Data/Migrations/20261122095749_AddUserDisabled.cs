using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Khkt.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddUserDisabled : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "DisabledAt",
                table: "users",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DisabledAt",
                table: "users");
        }
    }
}

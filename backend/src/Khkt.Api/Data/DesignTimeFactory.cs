using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Khkt.Api.Data;

/// <summary>Chỉ dùng cho `dotnet ef migrations add` (không kết nối DB thật).</summary>
public sealed class DesignTimeFactory : IDesignTimeDbContextFactory<AppDbContext>
{
    public AppDbContext CreateDbContext(string[] args) =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseNpgsql("Host=localhost;Database=khkt2627;Username=khkt2627;Password=design-time-only")
            .Options);
}

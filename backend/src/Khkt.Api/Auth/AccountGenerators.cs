using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Khkt.Api.Auth;

/// <summary>Sinh tên đăng nhập từ họ tên: "Nguyễn Văn An" → "annv" (tên + chữ cái đầu họ, đệm; không dấu, chữ thường).</summary>
public static class UsernameGenerator
{
    /// <summary>Tên đăng nhập rỗng (họ tên không có chữ cái nào) thì dùng tiền tố này.</summary>
    public const string Fallback = "hs";
    private const int MaxBaseLength = 30;

    /// <summary>Bỏ dấu tiếng Việt (đ/Đ → d), chữ thường, chỉ giữ a–z và khoảng trắng.</summary>
    public static string Fold(string text)
    {
        var decomposed = text.Replace('đ', 'd').Replace('Đ', 'd').Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);
        foreach (var ch in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) == UnicodeCategory.NonSpacingMark) continue;
            var c = char.ToLowerInvariant(ch);
            if (c is >= 'a' and <= 'z') sb.Append(c);
            else if (char.IsWhiteSpace(c)) sb.Append(' ');
        }
        return sb.ToString();
    }

    public static string Base(string fullName)
    {
        var words = Fold(fullName).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (words.Length == 0) return Fallback;
        var result = words[^1] + string.Concat(words[..^1].Select(w => w[0]));
        return result.Length > MaxBaseLength ? result[..MaxBaseLength] : result;
    }

    /// <summary>
    /// Tên đăng nhập chưa có trong <paramref name="taken"/>: base, base2, base3… và thêm luôn vào <paramref name="taken"/>
    /// (để các tài khoản trong cùng một lô không trùng nhau).
    /// </summary>
    public static string Unique(string baseName, ISet<string> taken)
    {
        var candidate = baseName;
        for (var n = 2; taken.Contains(candidate); n++) candidate = baseName + n.ToString(CultureInfo.InvariantCulture);
        taken.Add(candidate);
        return candidate;
    }
}

/// <summary>Mật khẩu tạm 8 ký tự, bỏ các ký tự dễ nhầm (0/O/1/l/I). Không bao giờ ghi log hay lưu dạng rõ.</summary>
public static class TempPassword
{
    public const string Alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
    public const int Length = 8;

    public static string Generate() => RandomNumberGenerator.GetString(Alphabet, Length);
}

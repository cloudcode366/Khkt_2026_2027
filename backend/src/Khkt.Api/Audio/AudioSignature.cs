using System.Text;

namespace Khkt.Api.Audio;

/// <summary>
/// Nhận dạng định dạng ghi âm theo "magic bytes" ở đầu file (không tin đuôi file do client gửi).
/// Chỉ nhận các định dạng trong <see cref="AudioStorage.ContentTypes"/>.
/// </summary>
public static class AudioSignature
{
    /// <summary>Số byte đầu file cần đọc để nhận dạng.</summary>
    public const int HeaderLength = 12;

    /// <summary>Nhóm định dạng → các đuôi file thuộc nhóm đó (đuôi đầu tiên là đuôi chuẩn).</summary>
    private static readonly Dictionary<string, string[]> Families = new()
    {
        ["mp4"] = [".m4a", ".mp4", ".3gp"], // ISO BMFF (m4a, mp4, 3gp đều là hộp "ftyp")
        ["mp3"] = [".mp3"],
        ["aac"] = [".aac"],
        ["wav"] = [".wav"],
        ["webm"] = [".webm"],
        ["ogg"] = [".ogg"],
        ["caf"] = [".caf"],
    };

    /// <summary>Nhóm định dạng nhận ra từ đầu file, hoặc null nếu không phải âm thanh được hỗ trợ.</summary>
    public static string? Detect(ReadOnlySpan<byte> h)
    {
        if (h.Length >= 8 && IsAscii(h[4..8], "ftyp")) return "mp4";
        if (h.Length >= 12 && IsAscii(h[..4], "RIFF") && IsAscii(h[8..12], "WAVE")) return "wav";
        if (h.Length >= 4 && h[0] == 0x1A && h[1] == 0x45 && h[2] == 0xDF && h[3] == 0xA3) return "webm"; // EBML
        if (h.Length >= 4 && IsAscii(h[..4], "OggS")) return "ogg";
        if (h.Length >= 4 && IsAscii(h[..4], "caff")) return "caf";
        if (h.Length >= 4 && IsAscii(h[..4], "ADIF")) return "aac";
        if (h.Length >= 2 && h[0] == 0xFF && (h[1] & 0xF6) == 0xF0) return "aac"; // ADTS (layer = 0)
        if (h.Length >= 3 && IsAscii(h[..3], "ID3")) return "mp3"; // thẻ ID3 (mp3; aac có ID3 hiếm, xử lý ở Resolve)
        if (h.Length >= 2 && h[0] == 0xFF && (h[1] & 0xE0) == 0xE0) return "mp3"; // khung MPEG audio
        return null;
    }

    /// <summary>
    /// Đuôi file dùng để lưu: giữ đuôi client gửi nếu khớp nội dung, nếu không thì dùng đuôi chuẩn của định dạng nhận ra.
    /// Null khi nội dung không phải định dạng âm thanh được hỗ trợ.
    /// </summary>
    public static string? ResolveExtension(string? clientExtension, ReadOnlySpan<byte> header)
    {
        var family = Detect(header);
        if (family is null) return null;
        var ext = clientExtension?.ToLowerInvariant();
        if (ext is not null && Families[family].Contains(ext)) return ext;
        if (family == "mp3" && ext == ".aac" && header.Length >= 3 && IsAscii(header[..3], "ID3")) return ext;
        return Families[family][0];
    }

    private static bool IsAscii(ReadOnlySpan<byte> bytes, string text) =>
        bytes.Length == text.Length && bytes.SequenceEqual(Encoding.ASCII.GetBytes(text));
}

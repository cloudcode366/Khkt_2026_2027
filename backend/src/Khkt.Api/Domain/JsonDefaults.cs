using System.Text.Json;
using System.Text.Json.Serialization;

namespace Khkt.Api.Domain;

/// <summary>Cấu hình JSON dùng chung cho API, SignalR và cột JSON trong DB: camelCase, enum dạng chuỗi, bỏ trường null.</summary>
public static class JsonDefaults
{
    public static void Apply(JsonSerializerOptions o)
    {
        o.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
        o.DictionaryKeyPolicy = null; // giữ nguyên khoá 'NB', 'YC'...
        o.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
        o.PropertyNameCaseInsensitive = true;
        if (!o.Converters.OfType<JsonStringEnumConverter>().Any()) o.Converters.Add(new JsonStringEnumConverter());
    }

    public static readonly JsonSerializerOptions Options = Create();

    private static JsonSerializerOptions Create()
    {
        var o = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        Apply(o);
        return o;
    }
}

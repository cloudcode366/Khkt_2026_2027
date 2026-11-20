using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Khkt.Api.Audio;
using Khkt.Api.Data;
using Khkt.Api.Domain;
using Khkt.Api.Endpoints;
using Khkt.Api.Grading;
using Khkt.Api.Realtime;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Khkt.Api.Tests;

public class AuthAndRoleTests : IDisposable
{
    private readonly ApiFactory factory = new();
    public void Dispose() => factory.Dispose();

    [Fact]
    public async Task Login_WrongPassword_401_And_AppRestriction()
    {
        var client = factory.CreateClient();
        var bad = await client.PostAsJsonAsync("/api/auth/login", new { username = "gv.lan", password = "sai" });
        Assert.Equal(HttpStatusCode.Unauthorized, bad.StatusCode);

        var teacherOnMobile = await client.PostAsJsonAsync("/api/auth/login", new { username = "gv.lan", password = "123456", app = "MOBILE" });
        Assert.Equal(HttpStatusCode.Forbidden, teacherOnMobile.StatusCode);
        var studentOnWeb = await client.PostAsJsonAsync("/api/auth/login", new { username = "an.150313", password = "123456", app = "WEB" });
        Assert.Equal(HttpStatusCode.Forbidden, studentOnWeb.StatusCode);

        var (_, auth) = await factory.LoginAsync("GV.LAN ");
        Assert.Equal(Role.TEACHER, auth.User.Role);
    }

    [Fact]
    public async Task ChangePassword_FirstLogin()
    {
        using var factory = new ApiFactory { ClearMustChangePassword = false };
        var (client, auth) = await factory.LoginAsync("an.150313");
        Assert.True(auth.User.MustChangePassword);

        var weak = await client.PostAsJsonAsync("/api/auth/change-password", new { oldPassword = "123456", newPassword = "123" });
        Assert.Equal(HttpStatusCode.BadRequest, weak.StatusCode);

        var ok = await client.PostAsJsonAsync("/api/auth/change-password", new { oldPassword = "123456", newPassword = "matkhau-moi" });
        ok.EnsureSuccessStatusCode();
        var changed = (await ok.Content.ReadFromJsonAsync<AuthResponse>(ApiFactory.Json))!;
        Assert.False(changed.User.MustChangePassword);

        var old = await factory.CreateClient().PostAsJsonAsync("/api/auth/login", new { username = "an.150313", password = "123456" });
        Assert.Equal(HttpStatusCode.Unauthorized, old.StatusCode);
        await factory.LoginAsync("an.150313", "matkhau-moi");
    }

    [Fact]
    public async Task Roles_AreCheckedOnServer()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().GetAsync("/api/classes/class-7a/dashboard")).StatusCode);

        var (student, _) = await factory.LoginAsync("an.150313");
        Assert.Equal(HttpStatusCode.Forbidden, (await student.GetAsync("/api/classes/class-7a/dashboard")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await student.GetAsync("/api/students/hs-binh/snapshots/latest")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await student.GetAsync("/api/students/hs-an/detail")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await student.GetAsync("/api/students/hs-an/snapshots/latest")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await student.GetAsync("/api/classes")).StatusCode);

        var (principal, _) = await factory.LoginAsync("bgh.hung");
        Assert.Equal(HttpStatusCode.OK, (await principal.GetAsync("/api/classes/class-7a/dashboard")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await principal.PutAsJsonAsync("/api/students/hs-an/status-override", new { color = "RED", reason = "x" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await principal.PostAsJsonAsync("/api/proposals/prop-1/decision", new { decision = "ACCEPTED" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await principal.GetAsync("/api/classes/class-7a/reviews")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await principal.PostAsJsonAsync("/api/attempts/batch", new { attempts = Array.Empty<object>() })).StatusCode);

        // BGH chỉ thấy đề xuất đã duyệt.
        var forPrincipal = await principal.GetFromJsonAsync<List<ProposalDto>>("/api/classes/class-7a/proposals", ApiFactory.Json);
        Assert.Equal(["prop-6"], forPrincipal!.Select(p => p.Id));
        var (teacher, _) = await factory.LoginAsync("gv.lan");
        var forTeacher = await teacher.GetFromJsonAsync<List<ProposalDto>>("/api/classes/class-7a/proposals", ApiFactory.Json);
        Assert.Equal(6, forTeacher!.Count);
    }
}

public class StudentFlowTests : IDisposable
{
    private readonly ApiFactory factory = new();
    public void Dispose() => factory.Dispose();

    private static object Attempt(string id, string studentId, string questionId, object answer, bool? correct = null, int seconds = 30) => new
    {
        id, studentId, questionId, answer,
        startedAt = "2026-11-17T09:00:00+07:00",
        submittedAt = $"2026-11-17T09:00:{seconds:00}+07:00",
        durationMs = seconds * 1000,
        correct,
        errorCodes = Array.Empty<string>(),
        gradingStatus = "LOCAL",
        synced = false,
    };

    [Fact]
    public async Task Placement_ReturnsMobileQuestionSet()
    {
        var (client, _) = await factory.LoginAsync("hoa.040513");
        // Chưa có điểm tuần → body là JSON "null" (đúng kiểu WeeklySnapshot | null).
        Assert.Equal("null", await client.GetStringAsync("/api/students/hs-hoa/snapshots/latest"));
        var a = await client.GetFromJsonAsync<AssessmentDto>("/api/assessments/placement", ApiFactory.Json);
        Assert.Equal("placement-nha-tran-v1", a!.Id);
        Assert.Equal(20, a.Questions.Count);
        // Học sinh không nhận ý chính / đáp án mẫu / ghi chú người chấm của câu viết, nói; vẫn có đáp án MCQ để chấm offline.
        Assert.Contains(a.Questions, q => q.Id == "write-1" && q.Type == QuestionType.WRITE);
        Assert.All(a.Questions, q => Assert.True(q.KeyPoints is null && q.SampleAnswer is null && q.GraderNote is null));
        Assert.Contains(a.Questions, q => q.Type == QuestionType.MCQ && q.CorrectOptionId is not null);
        var raw = await client.GetStringAsync("/api/assessments/placement");
        Assert.DoesNotContain("sampleAnswer", raw, StringComparison.Ordinal);

        var (teacher, _) = await factory.LoginAsync("gv.lan");
        var full = await teacher.GetFromJsonAsync<AssessmentDto>("/api/assessments/placement", ApiFactory.Json);
        Assert.Contains(full!.Questions, q => q.Id == "write-1" && q.KeyPoints!.Count == 3);
    }

    [Fact]
    public async Task Batch_IsIdempotent_AndServerRegradesObjective()
    {
        var (client, _) = await factory.LoginAsync("hoa.040513");
        // Client khai "đúng" nhưng chọn phương án sai → server chấm lại là sai, lỗi A1.
        var body = new { attempts = new[] { Attempt("hoa-nb-1", "hs-hoa", "nb-1", new { optionId = "b" }, correct: true) } };

        var first = await (await client.PostAsJsonAsync("/api/attempts/batch", body)).Content.ReadFromJsonAsync<BatchResponse>(ApiFactory.Json);
        var second = await (await client.PostAsJsonAsync("/api/attempts/batch", body)).Content.ReadFromJsonAsync<BatchResponse>(ApiFactory.Json);
        Assert.Equal(IngestStatus.ACCEPTED, first!.Results.Single().Status);
        Assert.Equal(IngestStatus.DUPLICATE, second!.Results.Single().Status);

        // Cùng id lặp trong một lô cũng không tạo trùng.
        var dupInBatch = new { attempts = new[] { Attempt("hoa-nb-2", "hs-hoa", "nb-2", new { optionId = "b" }), Attempt("hoa-nb-2", "hs-hoa", "nb-2", new { optionId = "b" }) } };
        var third = await (await client.PostAsJsonAsync("/api/attempts/batch", dupInBatch)).Content.ReadFromJsonAsync<BatchResponse>(ApiFactory.Json);
        Assert.Equal([IngestStatus.ACCEPTED, IngestStatus.DUPLICATE], third!.Results.Select(r => r.Status));

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var saved = await db.Attempts.Where(a => a.Id == "hoa-nb-1" || a.Id == "hoa-nb-2").ToListAsync();
        Assert.Equal(2, saved.Count);
        var nb1 = saved.Single(a => a.Id == "hoa-nb-1");
        Assert.False(nb1.Correct);
        Assert.Equal([ErrorCode.A1], nb1.ErrorCodes);

        // Gửi bài mang id của học sinh khác → bị từ chối.
        var foreign = new { attempts = new[] { Attempt("x-1", "hs-an", "nb-1", new { optionId = "a" }) } };
        var rejected = await (await client.PostAsJsonAsync("/api/attempts/batch", foreign)).Content.ReadFromJsonAsync<BatchResponse>(ApiFactory.Json);
        Assert.Equal(IngestStatus.REJECTED, rejected!.Results.Single().Status);

        // Mã bài có ký tự lạ (dùng làm tên file ghi âm) → từ chối.
        var badId = new { attempts = new[] { Attempt("../hoa nb", "hs-hoa", "nb-3", new { optionId = "a" }) } };
        var badRes = await (await client.PostAsJsonAsync("/api/attempts/batch", badId)).Content.ReadFromJsonAsync<BatchResponse>(ApiFactory.Json);
        Assert.Equal(IngestStatus.REJECTED, badRes!.Results.Single().Status);

        // Học sinh chưa có điểm tuần → làm bài đầu vào xong có hồ sơ năng lực.
        var snap = await client.GetFromJsonAsync<WeeklySnapshotDto>("/api/students/hs-hoa/snapshots/latest", ApiFactory.Json);
        Assert.Equal(50, snap!.Scores[SkillCode.NB]);
    }

    [Fact]
    public async Task WritePipeline_GradesInBackground_AndPushesSignalR()
    {
        var (student, studentAuth) = await factory.LoginAsync("hoa.040513");
        var (_, teacherAuth) = await factory.LoginAsync("gv.lan");

        var studentEvent = new TaskCompletionSource<GradingUpdateDto>(TaskCreationOptions.RunContinuationsAsynchronously);
        var teacherEvent = new TaskCompletionSource<AttemptGradedEvent>(TaskCreationOptions.RunContinuationsAsynchronously);
        await using var studentHub = Connect(studentAuth.Token);
        await using var teacherHub = Connect(teacherAuth.Token);
        studentHub.On<GradingUpdateDto>(GradingHub.GradingUpdated, u => studentEvent.TrySetResult(u));
        teacherHub.On<AttemptGradedEvent>(GradingHub.AttemptGraded, e => teacherEvent.TrySetResult(e));
        await studentHub.StartAsync();
        await teacherHub.StartAsync();

        const string text = "Nhà Trần thắng vì cả nước đoàn kết, quyết tâm đánh giặc. Trần Hưng Đạo lãnh đạo tài giỏi và dùng kế vườn không nhà trống.";
        var res = await student.PostAsJsonAsync("/api/attempts", Attempt("hoa-w-1", "hs-hoa", "write-1", new { text }));
        res.EnsureSuccessStatusCode();
        Assert.Equal(GradingStatus.PENDING, (await res.Content.ReadFromJsonAsync<IngestResult>(ApiFactory.Json))!.GradingStatus);

        var update = await studentEvent.Task.WaitAsync(TimeSpan.FromSeconds(10));
        Assert.Equal("hoa-w-1", update.Id);
        Assert.Equal(GradingStatus.GRADED, update.GradingStatus);
        Assert.NotNull(update.Rubric);
        Assert.Equal(Rubric.RoundToHalf(update.Rubric!.Content + update.Rubric.Focus + update.Rubric.Expression), update.Rubric.Total);

        var evt = await teacherEvent.Task.WaitAsync(TimeSpan.FromSeconds(10));
        Assert.Equal(("hoa-w-1", "hs-hoa"), (evt.AttemptId, evt.StudentId));

        // Đường dự phòng (poll) trả cùng kết quả.
        var polled = await student.GetFromJsonAsync<List<GradingUpdateDto>>("/api/attempts/grading-updates?ids=hoa-w-1,khong-co", ApiFactory.Json);
        Assert.Equal(update.Rubric, polled!.Single().Rubric);

        // K6: cùng câu trả lời → dùng lại kết quả cache.
        using var scope = factory.Services.CreateScope();
        Assert.Equal(1, await scope.ServiceProvider.GetRequiredService<AppDbContext>().GradingCache.CountAsync());
    }

    [Fact]
    public async Task SpeakPipeline_UnclearAudio_NeedsReview_ThenTeacherReview_AndRetention()
    {
        var (student, _) = await factory.LoginAsync("hoa.040513");
        (await student.PostAsJsonAsync("/api/attempts", Attempt("hoa-s-1", "hs-hoa", "speak-1", new { audioUri = "file:///local/a.m4a" }))).EnsureSuccessStatusCode();
        (await student.PostAsJsonAsync("/api/attempts", Attempt("hoa-s-2", "hs-hoa", "speak-1", new { audioUri = "file:///local/b.m4a" }))).EnsureSuccessStatusCode();

        // File < 1 KB: bản Fake coi như máy nghe không rõ → không chấm (K8).
        await Upload(student, "hoa-s-1", ApiFactory.FakeM4a(200));
        await Upload(student, "hoa-s-2", ApiFactory.FakeM4a(4096));

        var updates = await WaitForUpdates(student, "hoa-s-1,hoa-s-2", 2);
        Assert.Equal(GradingStatus.NEEDS_REVIEW, updates.Single(u => u.Id == "hoa-s-1").GradingStatus);
        Assert.Null(updates.Single(u => u.Id == "hoa-s-1").Rubric);
        Assert.Equal(GradingStatus.GRADED, updates.Single(u => u.Id == "hoa-s-2").GradingStatus);

        // Giáo viên thấy bài cần nghe lại ở đầu danh sách, nghe được ghi âm, sửa điểm.
        var (teacher, _) = await factory.LoginAsync("gv.lan");
        var reviews = await teacher.GetFromJsonAsync<List<ReviewItem>>("/api/classes/class-7a/reviews", ApiFactory.Json);
        Assert.Equal(GradingStatus.NEEDS_REVIEW, reviews![0].Attempt.GradingStatus);
        Assert.Contains(reviews, r => r.Attempt.Id == "hoa-s-1");
        var audio = await teacher.GetAsync("/api/attempts/hoa-s-1/audio");
        Assert.Equal(HttpStatusCode.OK, audio.StatusCode);
        Assert.Equal(200, (await audio.Content.ReadAsByteArrayAsync()).Length);

        var invalid = await teacher.PutAsJsonAsync("/api/attempts/hoa-s-1/review", new { rubric = new { content = 5, focus = 1.5, expression = 1 }, errorCodes = Array.Empty<string>() });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        var saved = await teacher.PutAsJsonAsync("/api/attempts/hoa-s-1/review",
            new { rubric = new { content = 4.67, focus = 2, expression = 0.5 }, errorCodes = new[] { "C4" } });
        saved.EnsureSuccessStatusCode();
        var attempt = (await saved.Content.ReadFromJsonAsync<AttemptDto>(ApiFactory.Json))!;
        Assert.Equal(GradingStatus.TEACHER_EDITED, attempt.GradingStatus);
        Assert.Equal(new RubricScore(4.7, 2, 0.5, 7), attempt.Rubric);
        Assert.Equal(AttemptResult.PARTIAL, attempt.Result);
        reviews = await teacher.GetFromJsonAsync<List<ReviewItem>>("/api/classes/class-7a/reviews", ApiFactory.Json);
        Assert.DoesNotContain(reviews!, r => r.Attempt.Id == "hoa-s-1");

        // Job xoá ghi âm: sau 30 ngày file bị xoá và bài không còn audioUri.
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var storage = scope.ServiceProvider.GetRequiredService<AudioStorage>();
        Assert.Equal(0, await AudioRetentionService.PurgeAsync(db, storage, DateTimeOffset.UtcNow.AddDays(29), CancellationToken.None));
        Assert.Equal(2, await AudioRetentionService.PurgeAsync(db, storage, DateTimeOffset.UtcNow.AddDays(31), CancellationToken.None));
        Assert.Equal(HttpStatusCode.NotFound, (await teacher.GetAsync("/api/attempts/hoa-s-1/audio")).StatusCode);
    }

    [Fact]
    public async Task StudentPayloads_NeverContainErrorCodes()
    {
        var (student, studentAuth) = await factory.LoginAsync("hoa.040513");
        var pushed = new TaskCompletionSource<JsonElement>(TaskCreationOptions.RunContinuationsAsynchronously);
        await using var hub = Connect(studentAuth.Token);
        hub.On<JsonElement>(GradingHub.GradingUpdated, e => pushed.TrySetResult(e));
        await hub.StartAsync();

        // MCQ chọn sai → server lưu mã lỗi A1, nhưng không được gửi cho học sinh.
        var batch = new
        {
            attempts = new[]
            {
                Attempt("hoa-ec-mcq", "hs-hoa", "nb-1", new { optionId = "b" }),
                Attempt("hoa-ec-w", "hs-hoa", "write-1", new { text = "Vì quân giặc mạnh." }),
                Attempt("hoa-ec-s", "hs-hoa", "speak-1", new { audioUri = "file:///local/c.m4a" }),
            },
        };
        var batchJson = await (await student.PostAsJsonAsync("/api/attempts/batch", batch)).Content.ReadAsStringAsync();
        Assert.DoesNotContain("errorCodes", batchJson, StringComparison.OrdinalIgnoreCase);

        using var form = new MultipartFormDataContent { { new ByteArrayContent(ApiFactory.FakeM4a(4096)), "file", "answer.m4a" } };
        var upload = await student.PostAsync("/api/attempts/hoa-ec-s/audio", form);
        upload.EnsureSuccessStatusCode();
        Assert.DoesNotContain("errorCodes", await upload.Content.ReadAsStringAsync(), StringComparison.OrdinalIgnoreCase);

        var evt = await pushed.Task.WaitAsync(TimeSpan.FromSeconds(10));
        Assert.False(evt.TryGetProperty("errorCodes", out _));
        Assert.True(evt.TryGetProperty("gradingStatus", out _));

        await WaitForUpdates(student, "hoa-ec-mcq,hoa-ec-w,hoa-ec-s", 3);
        var polled = await student.GetStringAsync("/api/attempts/grading-updates?ids=hoa-ec-mcq,hoa-ec-w,hoa-ec-s");
        Assert.Contains("hoa-ec-mcq", polled);
        Assert.DoesNotContain("errorCodes", polled, StringComparison.OrdinalIgnoreCase);

        // Giáo viên vẫn thấy mã lỗi.
        var (teacher, _) = await factory.LoginAsync("gv.lan");
        var detail = await teacher.GetStringAsync("/api/students/hs-hoa/detail");
        Assert.Contains("\"errorCodes\":[\"A1\"]", detail);
    }

    [Fact]
    public async Task SpeakWithoutAudio_TimesOutToNeedsReview_AndLateFileIsStillGraded()
    {
        var (student, studentAuth) = await factory.LoginAsync("hoa.040513");
        var (teacher, teacherAuth) = await factory.LoginAsync("gv.lan");
        var studentEvents = new List<GradingUpdateDto>();
        var teacherEvents = new List<AttemptGradedEvent>();
        await using var studentHub = Connect(studentAuth.Token);
        await using var teacherHub = Connect(teacherAuth.Token);
        studentHub.On<GradingUpdateDto>(GradingHub.GradingUpdated, u => { lock (studentEvents) studentEvents.Add(u); });
        teacherHub.On<AttemptGradedEvent>(GradingHub.AttemptGraded, e => { lock (teacherEvents) teacherEvents.Add(e); });
        await studentHub.StartAsync();
        await teacherHub.StartAsync();

        string[] speakIds = ["hoa-wait-1", "hoa-wait-2"];
        foreach (var id in speakIds)
            (await student.PostAsJsonAsync("/api/attempts", Attempt(id, "hs-hoa", "speak-1", new { audioUri = "file:///local/x.m4a" }))).EnsureSuccessStatusCode();
        // Câu viết đang chờ chấm không bị job này đụng tới.
        const string text = "Nhà Trần thắng vì cả nước đoàn kết, quyết tâm đánh giặc. Trần Hưng Đạo lãnh đạo tài giỏi.";
        (await student.PostAsJsonAsync("/api/attempts", Attempt("hoa-wait-w", "hs-hoa", "write-1", new { text }))).EnsureSuccessStatusCode();
        await WaitForUpdates(student, "hoa-wait-w", 1);

        var timeout = TimeSpan.FromHours(1);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var notifier = scope.ServiceProvider.GetRequiredService<IGradingNotifier>();

            // Chưa quá hạn → giữ nguyên PENDING.
            Assert.Equal(0, await AudioWaitService.ExpireAsync(db, notifier, DateTimeOffset.UtcNow.AddMinutes(30), timeout, CancellationToken.None));
            var waiting = await db.Attempts.AsNoTracking().Where(a => speakIds.Contains(a.Id)).ToListAsync();
            Assert.All(waiting, a => Assert.Equal(GradingStatus.PENDING, a.GradingStatus));

            // Quá hạn → NEEDS_REVIEW + ghi chú cho giáo viên.
            Assert.Equal(2, await AudioWaitService.ExpireAsync(db, notifier, DateTimeOffset.UtcNow.AddHours(2), timeout, CancellationToken.None));
            var expired = await db.Attempts.AsNoTracking().SingleAsync(a => a.Id == "hoa-wait-1");
            Assert.Equal(GradingStatus.NEEDS_REVIEW, expired.GradingStatus);
            Assert.Equal(AudioWaitService.MissingAudioNote, expired.GradingNotes?.Summary);
        }

        await WaitUntil(() =>
        {
            lock (studentEvents)
                lock (teacherEvents)
                    return studentEvents.Count(u => speakIds.Contains(u.Id) && u.GradingStatus == GradingStatus.NEEDS_REVIEW) == 2
                        && teacherEvents.Count(e => speakIds.Contains(e.AttemptId) && e.GradingStatus == GradingStatus.NEEDS_REVIEW) == 2;
        });

        var reviews = await teacher.GetFromJsonAsync<List<ReviewItem>>("/api/classes/class-7a/reviews", ApiFactory.Json);
        Assert.Contains(reviews!, r => r.Attempt.Id == "hoa-wait-1" && r.Attempt.GradingNotes?.Summary == AudioWaitService.MissingAudioNote);
        // Chưa có file → GV nhận 404 (web hiện "Không có file ghi âm").
        Assert.Equal(HttpStatusCode.NotFound, (await teacher.GetAsync("/api/attempts/hoa-wait-1/audio")).StatusCode);

        // Giáo viên đã chấm bài 2 → file tới muộn bị bỏ qua, giữ điểm giáo viên.
        (await teacher.PutAsJsonAsync("/api/attempts/hoa-wait-2/review",
            new { rubric = new { content = 3, focus = 1, expression = 0.5 }, errorCodes = Array.Empty<string>() })).EnsureSuccessStatusCode();

        // File bài 1 tới muộn → được chấm lại bình thường.
        await Upload(student, "hoa-wait-1", ApiFactory.FakeM4a(4096));
        await Upload(student, "hoa-wait-2", ApiFactory.FakeM4a(4096));
        for (var i = 0; ; i++)
        {
            var list = await student.GetFromJsonAsync<List<GradingUpdateDto>>("/api/attempts/grading-updates?ids=hoa-wait-1", ApiFactory.Json);
            if (list!.SingleOrDefault()?.GradingStatus == GradingStatus.GRADED) break;
            if (i > 100) throw new TimeoutException("Bài nói gửi file muộn chưa được chấm.");
            await Task.Delay(100);
        }
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var late = await db.Attempts.AsNoTracking().SingleAsync(a => a.Id == "hoa-wait-1");
            Assert.NotNull(late.AudioPath);
            Assert.NotEqual(AudioWaitService.MissingAudioNote, late.GradingNotes?.Summary);
            var edited = await db.Attempts.AsNoTracking().SingleAsync(a => a.Id == "hoa-wait-2");
            Assert.Equal(GradingStatus.TEACHER_EDITED, edited.GradingStatus);
            Assert.Null(edited.AudioPath);
        }
    }

    private static async Task WaitUntil(Func<bool> condition)
    {
        for (var i = 0; i < 100; i++)
        {
            if (condition()) return;
            await Task.Delay(100);
        }
        throw new TimeoutException("Không nhận được sự kiện SignalR mong đợi.");
    }

    private static async Task Upload(HttpClient client, string attemptId, byte[] bytes)
    {
        using var form = new MultipartFormDataContent { { new ByteArrayContent(bytes), "file", "answer.m4a" } };
        (await client.PostAsync($"/api/attempts/{attemptId}/audio", form)).EnsureSuccessStatusCode();
    }

    private static async Task<List<GradingUpdateDto>> WaitForUpdates(HttpClient client, string ids, int count)
    {
        for (var i = 0; i < 100; i++)
        {
            var list = await client.GetFromJsonAsync<List<GradingUpdateDto>>($"/api/attempts/grading-updates?ids={ids}", ApiFactory.Json);
            if (list!.Count >= count) return list;
            await Task.Delay(100);
        }
        throw new TimeoutException("Chấm nền không xong trong thời gian chờ.");
    }

    private HubConnection Connect(string token) => new HubConnectionBuilder()
        .WithUrl(new Uri(factory.Server.BaseAddress, GradingHub.Path.TrimStart('/')), o =>
        {
            o.HttpMessageHandlerFactory = _ => factory.Server.CreateHandler();
            o.AccessTokenProvider = () => Task.FromResult<string?>(token);
            o.Transports = HttpTransportType.LongPolling;
        })
        .AddJsonProtocol(o => JsonDefaults.Apply(o.PayloadSerializerOptions))
        .Build();
}

public class GradingRaceTests : IDisposable
{
    private readonly ApiFactory factory = new();
    public void Dispose() => factory.Dispose();

    /// <summary>Bộ chấm giả: trong lúc "chờ AI", giáo viên sửa điểm bài đó.</summary>
    private sealed class TeacherEditsWhileGrading(IServiceProvider root, string attemptId) : IAnswerGrader
    {
        public string Name => "race-test";

        public async Task<GraderOutput> GradeAsync(GradingRequest request, CancellationToken ct)
        {
            using var scope = root.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var a = await db.Attempts.SingleAsync(x => x.Id == attemptId, ct);
            a.GradingStatus = GradingStatus.TEACHER_EDITED;
            a.Rubric = Rubric.Build(3, 1, 0.5);
            await db.SaveChangesAsync(ct);
            return new GraderOutput(request.KeyPoints.Select(_ => KeyPointLevel.FULL).ToList(), 2, 1, [], new GradingNotes(null, null, null, null));
        }
    }

    [Fact]
    public async Task AiResult_DoesNotOverwrite_TeacherEditMadeDuringGrading()
    {
        const string id = "race-w-1";
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Attempts.Add(new AttemptEntity
            {
                Id = id, StudentId = "hs-hoa", QuestionId = "write-1", Answer = new AttemptAnswer { Text = "Vì nhà Trần đoàn kết." },
                StartedAt = "2026-11-17T09:00:00+07:00", SubmittedAt = "2026-11-17T09:01:00+07:00",
                SubmittedAtUtc = DateTimeOffset.UtcNow, GradingStatus = GradingStatus.PENDING, ReceivedAt = DateTimeOffset.UtcNow,
            });
            await db.SaveChangesAsync();
        }

        using (var scope = factory.Services.CreateScope())
        {
            var processor = ActivatorUtilities.CreateInstance<GradingProcessor>(scope.ServiceProvider,
                (IAnswerGrader)new TeacherEditsWhileGrading(factory.Services, id));
            await processor.ProcessAsync(id, CancellationToken.None);
        }

        using (var scope = factory.Services.CreateScope())
        {
            var saved = await scope.ServiceProvider.GetRequiredService<AppDbContext>().Attempts.AsNoTracking().SingleAsync(a => a.Id == id);
            Assert.Equal(GradingStatus.TEACHER_EDITED, saved.GradingStatus);
            Assert.Equal(4.5, saved.Rubric!.Total);
        }
    }
}

public class TeacherFlowTests : IDisposable
{
    private readonly ApiFactory factory = new();
    public void Dispose() => factory.Dispose();

    [Fact]
    public async Task Dashboard_ColorsMatchDocumentExample_AndSortedRedFirst()
    {
        var (teacher, _) = await factory.LoginAsync("gv.lan");
        var d = (await teacher.GetFromJsonAsync<ClassDashboard>("/api/classes/class-7a/dashboard", ApiFactory.Json))!;
        Assert.Equal(("2026-11-16", 3, 15), (d.WeekStart, d.WeekNumber, d.Rows.Count));
        StudentStatusDto Of(string id) => d.Rows.Single(r => r.Student.Id == id).Status;

        Assert.Equal((StatusColor.GREEN, 74.0, Trend.UP), (Of("hs-an").Color, Of("hs-an").Average!.Value, Of("hs-an").Trend!.Value));
        Assert.Equal((StatusColor.YELLOW, "Hiểu nguyên nhân 45, nhưng đang tăng"), (Of("hs-binh").Color, Of("hs-binh").Reason));
        Assert.Equal((StatusColor.RED, "3 kỹ năng dưới 50"), (Of("hs-cuong").Color, Of("hs-cuong").Reason));
        Assert.Equal((StatusColor.YELLOW, "Điểm trung bình giảm 9 điểm"), (Of("hs-dung").Color, Of("hs-dung").Reason));
        Assert.Equal(StatusColor.NO_DATA, Of("hs-hoa").Color);
        Assert.Equal(StatusColor.RED, d.Rows[0].Status.Color);
        Assert.Equal(StatusColor.NO_DATA, d.Rows[^1].Status.Color);
    }

    [Fact]
    public async Task Override_RequiresReason_AndAppearsOnDashboard()
    {
        var (teacher, _) = await factory.LoginAsync("gv.lan");
        var noReason = await teacher.PutAsJsonAsync("/api/students/hs-an/status-override", new { color = "RED", reason = "  " });
        Assert.Equal(HttpStatusCode.BadRequest, noReason.StatusCode);

        var ok = await teacher.PutAsJsonAsync("/api/students/hs-an/status-override", new { color = "RED", reason = "Em đang ốm" });
        Assert.Equal(HttpStatusCode.NoContent, ok.StatusCode);
        var detail = (await teacher.GetFromJsonAsync<StudentDetail>("/api/students/hs-an/detail", ApiFactory.Json))!;
        Assert.Equal(new TeacherOverride(StatusColor.RED, "Em đang ốm"), detail.Status.OverriddenByTeacher);
        Assert.Equal(StatusColor.GREEN, detail.Status.Color);

        Assert.Equal(HttpStatusCode.NoContent, (await teacher.DeleteAsync("/api/students/hs-an/status-override")).StatusCode);
        detail = (await teacher.GetFromJsonAsync<StudentDetail>("/api/students/hs-an/detail", ApiFactory.Json))!;
        Assert.Null(detail.Status.OverriddenByTeacher);
        Assert.Equal(3, detail.History.Count);
        Assert.Equal("2026-11-02", detail.History[0].WeekStart);
    }

    [Fact]
    public async Task Proposals_OnlyPendingCanBeDecided()
    {
        var (teacher, _) = await factory.LoginAsync("gv.lan");
        var emptyEdit = await teacher.PostAsJsonAsync("/api/proposals/prop-3/decision", new { decision = "EDITED", editedBody = " " });
        Assert.Equal(HttpStatusCode.BadRequest, emptyEdit.StatusCode);

        var edited = await teacher.PostAsJsonAsync("/api/proposals/prop-3/decision", new { decision = "EDITED", editedBody = "Em An tiến bộ." });
        edited.EnsureSuccessStatusCode();
        Assert.Equal("Em An tiến bộ.", (await edited.Content.ReadFromJsonAsync<ProposalDto>(ApiFactory.Json))!.EditedBody);

        var again = await teacher.PostAsJsonAsync("/api/proposals/prop-3/decision", new { decision = "ACCEPTED" });
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);

        var rejected = await teacher.PostAsJsonAsync("/api/proposals/prop-1/decision", new { decision = "REJECTED", rejectReason = "Tôi sẽ dạy trực tiếp trên lớp" });
        Assert.Equal(ProposalDecision.REJECTED, (await rejected.Content.ReadFromJsonAsync<ProposalDto>(ApiFactory.Json))!.Decision);

        // Nhận xét AI vừa được duyệt hiện trong hồ sơ học sinh và BGH thấy được.
        var detail = (await teacher.GetFromJsonAsync<StudentDetail>("/api/students/hs-an/detail", ApiFactory.Json))!;
        Assert.Contains(detail.ApprovedComments, p => p.Id == "prop-3");
        var (principal, _) = await factory.LoginAsync("bgh.hung");
        var visible = await principal.GetFromJsonAsync<List<ProposalDto>>("/api/classes/class-7a/proposals", ApiFactory.Json);
        Assert.Equal(["prop-6", "prop-3"], visible!.Select(p => p.Id));
    }

    [Fact]
    public async Task Json_IsCamelCase_WithStringEnums()
    {
        var (teacher, _) = await factory.LoginAsync("gv.lan");
        var raw = await teacher.GetStringAsync("/api/classes/class-7a/dashboard");
        Assert.Contains("\"classRoom\":", raw);
        Assert.Contains("\"color\":\"NO_DATA\"", raw);
        Assert.Contains("\"trend\":null", raw);
        Assert.Contains("\"role\":\"STUDENT\"", raw);
    }
}

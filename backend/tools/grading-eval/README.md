# grading-eval (K6)

Công cụ dòng lệnh đánh giá bộ chấm AI trên bài mẫu:

1. **Độ ổn định:** chấm lại cùng một bài N lần (mặc định 2), không dùng cache, xem có ra cùng điểm không.
2. **Độ chính xác:** so điểm AI với mức kỳ vọng của người soạn (`samples.json`) và cột "Điểm GV" để giáo viên tự điền.

Dùng **đúng** `ClaudeAnswerGrader` / `FakeAnswerGrader` + `GradingRules` và câu hỏi trong `seed.json` của `Khkt.Api`
(không chép lại prompt, không dùng DB). Bài mẫu không có thông tin cá nhân.

## Tham số

| Tham số | Mặc định | Ý nghĩa |
|---|---|---|
| `--samples <file>` | `samples.json` cạnh file chạy | Bộ bài mẫu |
| `--runs <n>` | `2` | Số lần chấm mỗi bài |
| `--out <file.csv>` | `k6.csv` | File CSV kết quả (UTF-8 BOM, mở bằng Excel). Tóm tắt ghi kèm `<file>.summary.txt` |
| `--real` | tắt | Gọi Claude thật. Chỉ có hiệu lực khi có biến `ANTHROPIC_API_KEY`; thiếu một trong hai thì dùng bộ chấm Fake |
| `--price-in` / `--price-out` | `0.10` / `0.50` | Giá USD mỗi 1M token vào/ra để ước tính chi phí |

## Chạy trên máy dev (bản Fake, không tốn tiền)

```bash
cd backend
dotnet run --project tools/grading-eval -- --out k6.csv
```

## Chạy thật trên server (Docker, không cần cài .NET)

```bash
# Build (context là backend/; dùng tools/grading-eval/Dockerfile.dockerignore riêng)
docker build -f backend/tools/grading-eval/Dockerfile -t khkt2627-grading-eval backend

# Chạy: chỉ đọc ANTHROPIC_API_KEY trong .env, các biến khác bị bỏ qua
mkdir -p /root/khkt2627/k6
docker run --rm --env-file /root/khkt2627/.env -v /root/khkt2627/k6:/out \
  khkt2627-grading-eval --real --out /out/k6.csv
```

Khoảng 26 bài × 2 lần = 52 lượt gọi, chi phí ước tính khoảng 0,01–0,02 USD.

## Đọc kết quả

- Mỗi dòng CSV là một bài. Với từng lần chấm `L1`, `L2`...: điểm Nội dung/Trọng tâm/Diễn đạt/Tổng, kết quả (PASS/PARTIAL/FAIL),
  mức từng ý chính, trạng thái (GRADED/NEEDS_REVIEW/ERROR), mã lỗi, lý do, thời gian, token vào/ra.
- `Lệch điểm giữa các lần`: tổng điểm hoặc trạng thái khác nhau giữa các lần. `Lệch chi tiết`: khác mức ý chính, trọng tâm, diễn đạt hoặc mã lỗi.
- `Lệch kỳ vọng`: có lần chấm ra kết quả (đạt / đạt một phần / chưa đạt) khác mức kỳ vọng.
- Cột `Điểm GV`, `Ghi chú GV` để trống cho giáo viên chấm tay rồi so với điểm AI.
- Số trong CSV dùng dấu chấm thập phân (ví dụ `6.5`).

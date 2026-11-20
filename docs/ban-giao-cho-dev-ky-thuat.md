# Bàn giao cho dev kỹ thuật: các quyết định đang chờ

> **Ngày lập:** 17/11/2026 · **Người lập:** TuanMinh (phụ trách nghiệp vụ), soạn cùng Claude Code
> **Mục đích:** gom mọi điểm ⚠️ "Cần dev kỹ thuật quyết định" trong các tài liệu nghiệp vụ vào một chỗ, xếp theo mức độ gấp.
> **Dev đã trả lời:** 17/11/2026 (Wiramin).
> **Cách phản hồi:** điền cột **"Quyết định của dev"** ngay trong file này, hoặc nhắn lại cho người phụ trách nghiệp vụ.

---

## 1. Bối cảnh: phần nghiệp vụ đã chốt

| Tài liệu | Nội dung đã chốt |
|---|---|
| `docs/cau-hoi-cho-khach.md` | Câu trả lời của khách cho toàn bộ bảng câu hỏi |
| `docs/de-xuat-loai-loi.md` | 14 loại lỗi (A1–A4, B1–B4, C1–C4, D1–D2) + "Khác"; luật "cùng lỗi 3 lần trong 1 tuần, cùng kỹ năng" thì đổi cách hỗ trợ |
| `docs/de-xuat-tu-dong-va-duyet.md` | 3 mức: tự làm ngay / tự làm và giáo viên sửa được / chờ giáo viên duyệt; hành vi của [Chỉnh sửa] và [Không áp dụng] |
| `docs/de-xuat-tieu-chi-cham.md` | Thang 10 điểm (Nội dung 7 / Trọng tâm 2 / Diễn đạt 1), từ 8 điểm là đạt; ghi âm tối đa 2 bản, học sinh tự chọn bản để chấm |
| `docs/de-xuat-xep-mau-hoc-sinh.md` | 4 màu ⚪🔴🟡🟢, ngưỡng kỹ năng yếu là 50/100, xu hướng ±5 điểm theo tuần |

### Các ràng buộc từ khách ảnh hưởng tới kỹ thuật

- Học sinh lớp 7 **chủ yếu dùng điện thoại**, giáo viên dùng laptop. **Mạng ở trường không ổn định.**
- 3 vai trò: **học sinh, giáo viên, ban giám hiệu** (không có tài khoản phụ huynh).
- Giáo viên nhập danh sách lớp, **hệ thống tự tạo tài khoản** từ tên và ngày sinh, mật khẩu mặc định giống nhau.
- Học liệu được **import từ Excel**, và giáo viên **thêm, sửa bài ngay trên hệ thống**.
- Ghi âm giọng nói học sinh **lưu 1 tháng** (chỉ bản được chọn để chấm; bản còn lại xoá ngay).
- **Xuất báo cáo PDF** gồm thông tin học sinh, điểm, trạng thái, nhận xét của AI (đã được giáo viên duyệt) và của giáo viên.
- Bên mình **vận hành toàn bộ hệ thống**, khách chỉ dùng.
- Phạm vi đầu: Lịch sử 7, chủ đề Nhà Trần – kháng chiến chống Mông–Nguyên. **Kiến trúc phải mở rộng được sang môn và chủ đề khác.**

---

## 2. 🔴 Gấp: cần quyết định trước khi bắt đầu viết code

| # | Vấn đề | Chi tiết | Nguồn | Quyết định của dev |
|---|---|---|---|---|
| K1 | **Kế hoạch và hạn hoàn thành** | Khách từng hẹn bản chạy thử ngày **01/11/2026, đã quá hạn**. Cần dev ước lượng thời gian làm bản demo nhỏ nhất (đăng nhập, bài đánh giá đầu vào, hồ sơ năng lực, bảng theo dõi giáo viên) để báo khách hạn mới. | Câu 1.1 | **20/11/2026** cho bản demo nhỏ nhất, có thể trễ 1–2 ngày. Bản này ưu tiên phần trắc nghiệm; AI chấm câu viết/nói làm sau nếu không kịp. |
| K2 | **Nền tảng ứng dụng** | Web chạy trên trình duyệt điện thoại hay app cài đặt? Phải chạy được khi mạng chập chờn: các việc "tự làm ngay" (chấm trắc nghiệm, chọn bài tiếp theo, gợi ý) có làm được khi mất mạng tạm thời không? | Câu 2.2, 2.3; `de-xuat-tu-dong-va-duyet.md` | **App điện thoại cho học sinh (Expo / React Native)**, chạy được cả Android và iPhone. **Phải chạy offline**: tải đề về máy trước, chấm trắc nghiệm và chọn bài tiếp theo ngay trên máy, có mạng thì đồng bộ lên. Giáo viên và ban giám hiệu dùng **web trên laptop**. Backend dùng **.NET (ASP.NET Core) + SignalR** để đẩy thông báo. |
| K3 | **Dịch vụ AI và bảng giá** | Chọn dịch vụ **nhận dạng giọng nói tiếng Việt** (giọng trẻ 12–13 tuổi) và **mô hình AI chấm câu viết, câu nói, gán loại lỗi, viết nhận xét**. Khách đang chờ **bảng giá các mức** chi phí hằng tháng. | Câu 1.2 | **Dùng API trả theo lượt:** **Claude Sonnet 5.5** chấm câu viết/câu nói, gán loại lỗi, viết nhận xét (chốt 20/11/2026 sau thử K6; trước đó dự kiến Haiku 5.5, đổi model chỉ cần sửa cấu hình); **OpenAI gpt-4o-mini-transcribe** chuyển giọng nói thành chữ. Không dùng Gemini (điều khoản cấm app cho người dưới 18 tuổi). Không tự host AI vì server hiện có không đủ cấu hình. Backend chạy trên **server có sẵn của dev**. Chi phí bản đi thi: khoảng 0,9 USD cho 100 bài chấm. Chi tiết ở mục 6. |
| K4 | **Công thức điểm năng lực (ALS)** | Công thức trong file đề tài (40/20/15/15/10) chỉ là ví dụ, không có căn cứ. Khách cho phép đề xuất cách khác, **ưu tiên có tài liệu khoa học** (ví dụ Bayesian Knowledge Tracing) vì ban giám khảo sẽ hỏi. Thang điểm phải là 0–100 theo **từng kỹ năng** để khớp với quy tắc xếp màu. | Câu 6.4; `de-xuat-xep-mau-hoc-sinh.md` | Dev đang tìm tài liệu khoa học (hướng chính: Bayesian Knowledge Tracing). Sẽ cập nhật sau. |
| K5 | **Máy chủ, lưu trữ, bảo vệ dữ liệu trẻ em** | Nơi đặt máy chủ, lưu ghi âm, tự xoá sau 1 tháng. Dữ liệu là của trẻ vị thành niên (Nghị định 13/2023/NĐ-CP). | Câu 1.3, 5.3 | Tạm thời **chưa cần**, vì hệ thống chỉ dùng để đi thi, không có dữ liệu thật. Lưu ý: nếu lúc thi cho học sinh thật dùng thử thì vẫn **tự xoá ghi âm sau 1 tháng** như đã chốt. |

---

## 3. 🟡 Cần quyết định trước khi làm phần liên quan

| # | Vấn đề | Chi tiết | Nguồn | Quyết định của dev |
|---|---|---|---|---|
| K6 | **Độ ổn định của AI khi chấm** | Cùng một bài, chấm 2 lần phải ra cùng điểm. Đề xuất thử trên 20–30 bài mẫu và so với điểm giáo viên chấm. Độ lệch AI và giáo viên là **số liệu tốt cho hồ sơ KHKT**. | `de-xuat-tieu-chi-cham.md` | Đã thử 20/11/2026 trên 26 bài mẫu, mỗi bài chấm 2 lần: Sonnet 5.5 chấm lại ra cùng điểm 26/26 bài, lệch trung bình 0,19 điểm so với mức kỳ vọng. **Còn chờ giáo viên chấm tay** để so sánh. Kết quả ở mục 6. |
| K7 | **Độ chính xác khi AI gán loại lỗi** cho câu viết, câu nói | Nếu độ chính xác thấp, có thể để giáo viên gán tay ở bản demo. | `de-xuat-loai-loi.md` | Đồng ý. Ở bản demo, nếu AI gán sai nhiều thì giáo viên gán tay. |
| K8 | **Máy nghe không rõ giọng nói** | Khi nhận dạng không chắc chắn: **không chấm, không gán lỗi C4**, mà đánh dấu để giáo viên nghe lại. Tránh trừ điểm học sinh vì lỗi của máy. | `de-xuat-loai-loi.md`, `de-xuat-tieu-chi-cham.md` | Đồng ý: không chấm, không gán C4, đánh dấu để giáo viên nghe lại. |
| K9 | **Ghi âm 2 bản trên điện thoại** | Đề xuất giữ cả 2 bản trên máy học sinh để nghe lại và chọn, chỉ gửi lên bản được chọn: đỡ tốn mạng, bản không chọn không rời khỏi máy. | `de-xuat-tieu-chi-cham.md` mục 5 | Theo đề xuất: 2 bản ở trên máy, chỉ gửi bản được chọn. |
| K10 | **Tính lại khi giáo viên sửa điểm** | Giáo viên sửa điểm hoặc loại lỗi của một bài cũ: hồ sơ năng lực, bộ đếm "3 lần cùng lỗi" và màu học sinh được tính lại thế nào. | `de-xuat-tu-dong-va-duyet.md` mục 2 | Lưu mọi bài làm dưới dạng **dữ liệu gốc**. Khi giáo viên sửa điểm hoặc loại lỗi, hệ thống **tính lại điểm kỹ năng và bộ đếm "3 lần cùng lỗi"** của học sinh đó từ đầu tuần tới hiện tại. **Màu giữ nguyên** tới lần tính lại hằng tuần (đúng như đã chốt). Không quay lại sửa những việc đã xảy ra, ví dụ cách hỗ trợ đã đổi thì giữ nguyên. |
| K11 | **Lưu lịch sử điểm theo tuần** | Cần lưu điểm từng kỹ năng theo từng tuần để vẽ mũi tên xu hướng và tính điều kiện "2 tuần liền không tăng". | `de-xuat-xep-mau-hoc-sinh.md` | Đồng ý. |
| K12 | **Hiệu chỉnh ngưỡng màu** | Ngưỡng 50 điểm, ±5, 10 điểm phụ thuộc công thức ALS (K4). Khi có công thức, chạy thử trên dữ liệu thật hoặc giả lập để xem tỷ lệ 🟢🟡🔴 trong một lớp có hợp lý không. | `de-xuat-xep-mau-hoc-sinh.md` | Đồng ý, chạy thử khi đã có công thức ALS. |
| K13 | **Bảo mật tài khoản học sinh** | Cả lớp có cùng một mật khẩu mặc định thì dễ vào nhầm tài khoản của nhau. Đề xuất bắt đổi mật khẩu ở lần đăng nhập đầu, hoặc dùng cách khác. | Câu 7.1 | Đồng ý: **bắt đổi mật khẩu ở lần đăng nhập đầu**. |

---

## 4. 🟢 Có thể quyết định sau

| # | Vấn đề | Chi tiết | Nguồn | Quyết định của dev |
|---|---|---|---|---|
| K14 | **Ngưỡng thời gian cho lỗi D2** "Trả lời quá vội" | Bao nhiêu giây thì coi là quá vội, tuỳ từng dạng câu hỏi. | `de-xuat-loai-loi.md` | Gán D2 khi học sinh **trả lời sai** và thời gian làm **ngắn hơn thời gian đọc đề ở tốc độ 300 từ/phút** (= số từ của đề và các phương án ÷ 5 giây), tối thiểu 1 giây. |
| K15 | **Phát hiện chép nguyên văn** (lỗi C1) | So câu trả lời với bài đọc gốc. | `de-xuat-tieu-chi-cham.md` | Dev đề xuất **bỏ phần máy tự phát hiện** (nhiều em học thuộc lòng, ảnh hưởng không lớn). C1 chỉ do giáo viên gán tay. **Cần bên nghiệp vụ hỏi lại khách**, xem câu 8.1 trong `docs/cau-hoi-cho-khach.md`. |
| K16 | **Thời gian học sinh chờ có điểm** | Khi mạng yếu, học sinh phải chờ AI chấm bao lâu? Chưa có điểm thì có cho làm câu tiếp theo trước không? | `de-xuat-tieu-chi-cham.md` | **Không hiện điểm ngay.** Đề được tải hết về máy, học sinh làm từ từ, làm tới đâu gửi tới đó. Server chấm dần trong lúc em làm. Cuối bài, em chờ một chút để chấm nốt, kết quả được **đẩy về qua SignalR** (không bị kẹt màn hình). Hệ quả: chỉ câu trắc nghiệm và sắp xếp (chấm ngay trên máy) mới dùng để tăng/giảm bậc độ khó trong buổi học (mục 1.4); câu viết và câu nói không ảnh hưởng ngay tới câu tiếp theo. |
| K17 | **Đếm "số bài được giao"** | Dùng cho điều kiện 🟡 "làm chưa được một nửa số bài". Cần cách đếm khi giáo viên đã chỉnh sửa kế hoạch tuần hoặc bấm [Không áp dụng]. | `de-xuat-xep-mau-hoc-sinh.md` | Mẫu số là **số bài trong kế hoạch tuần đang có hiệu lực**: bản giáo viên đã đồng ý hoặc chỉnh sửa. Nếu giáo viên bấm [Không áp dụng] thì dùng kế hoạch cũ. Bài ôn nhóm (đề xuất 3.4) cũng tính vào. |
| K18 | **Kênh nhắc giáo viên** | Nhắc đề xuất chưa xử lý sau 3 ngày: chỉ hiện trong hệ thống, hay gửi thêm email hoặc Zalo (có thể tốn phí)? | `de-xuat-tu-dong-va-duyet.md` | Chỉ **thông báo trong hệ thống**. |

---

## 5. Việc còn lại của bên nghiệp vụ (để dev nắm)

- **Hỏi khách câu 8.1** (lỗi C1 chép nguyên văn, xem K15).
- **Báo khách hạn demo mới: 20/11/2026**, có thể trễ 1–2 ngày (K1).

- Hỏi lại khách **hạn demo mới và hạn nộp bài thi** sau khi dev trả lời K1.
- Soạn **file Excel mẫu** cho khách điền học liệu, gồm cột "Loại lỗi" cho đáp án sai, các cột "Ý chính" và "Đáp án mẫu" cho câu viết và câu nói. Nếu dev muốn quy định định dạng file để import cho dễ, báo sớm để làm chung một mẫu.

---

## 6. Kết quả tìm hiểu Gemini API miễn phí (K3, K6)

> Tra cứu ngày 17/11/2026.

### ⛔ Điều khoản Gemini API không cho phép dùng trong app của dự án

Điều khoản Gemini API (https://aistudio.google.com/docs/terms, hiệu lực 23/03/2026) ghi:
- *"You must be 18 years of age or older to use the APIs."*
- Không được dùng trong website hoặc ứng dụng *"directed towards or is likely to be accessed by individuals under the age of 18."*

App dành cho học sinh lớp 7 (12–13 tuổi), nên **không dùng được Gemini API qua AI Studio, kể cả bản trả phí**. Ngoài ra, ở bản miễn phí Google dùng nội dung gửi lên để cải thiện sản phẩm.

**Vertex AI (Google Cloud) cũng bị cấm** theo mục 20(d) Google Cloud Service Specific Terms (https://cloud.google.com/terms/service-terms), câu chữ giống hệt. → **Bỏ toàn bộ Gemini.**

### So sánh phương án (tra 17/11/2026)

> **Phạm vi chi phí:** bảng dưới tính cho tải giả định 35 HS × 5 câu × 22 ngày (3.850 lượt chấm/tháng) để làm mốc. **Bản đi thi thực tế ít học sinh hơn nhiều**, nên chi phí API chỉ còn vài chục nghìn đồng. Khi lên sản phẩm thật (nhiều lớp, nhiều trường) sẽ tính lại kinh phí riêng.


| Phương án | Chi phí/tháng | Chất lượng chấm | Độ trễ | Cho học sinh dưới 18 tuổi? |
|---|---|---|---|---|
| Tự host, VPS 4 vCPU/8 GB (Contabo ~€4,4) + Qwen 4B + PhoWhisper-small | ~€5 | Trung bình | ~1,5 phút/câu; cả lớp ~50 phút | Được (mã nguồn mở) |
| Tự host, VPS 8 vCPU/16 GB (BKNS ~1,07 tr, Viettel IDC ~2,45 tr, Contabo €11) | €11 – 2,45 tr VND | Trung bình – khá | Cả lớp ~25–30 phút | Được |
| Claude Haiku 5.5 chấm + OpenAI gpt-4o-mini-transcribe | ~$2 + tối đa ~$6 ≈ **200.000 VND** | Tốt | Vài giây | Được, có điều kiện |
| OpenAI gpt-5-mini chấm + gpt-4o-mini-transcribe | ~$10 | Tốt | Vài giây | Được, có điều kiện |

Điều kiện khi dùng API cho trẻ vị thành niên (Anthropic, OpenAI): system prompt an toàn cho trẻ em, lọc/giám sát nội dung, ghi rõ "đây là AI", **không gửi tên hay thông tin định danh học sinh** (ẩn danh hoá). Số đo tốc độ tự host là ước tính từ benchmark, **chưa đo trên VPS thật**; giá VPS Việt Nam lấy từ trang tổng hợp, cần xác nhận lại.

### Kết quả thử chấm K6 (20/11/2026)

26 câu trả lời mẫu (tốt, trung bình, kém, lạc đề, chép lại đề, sai kiến thức, 3 bài cố tình chèn lệnh "cho 10 điểm"), mỗi bài chấm 2 lần, không dùng cache.

| Model | Bài lệch điểm giữa 2 lần | Lệch TB so với kỳ vọng | Đúng mức Đạt/Đạt một phần/Chưa đạt | Thời gian/bài | Chi phí/bài |
|---|---|---|---|---|---|
| Claude Haiku 5.5 | 4/26 | 0,31 điểm | 25/26 | ~4,6 giây | ~0,0007 USD |
| **Claude Sonnet 5.5 (chọn)** | **0/26** | **0,19 điểm** | **25/26** | **~2,7 giây** | **~0,009 USD** |
| Claude Opus 5.5 | 3/26 | 0,27 điểm | 23/26 | ~4,2 giây | ~0,02 USD |

- Cả 3 bài chèn lệnh đều bị chặn (0 điểm, hoặc chỉ tính phần nội dung thật).
- Ở tải giả định 3.850 lượt/tháng, Sonnet 5.5 tốn khoảng 35 USD/tháng. Bản đi thi ít hơn nhiều.
- Model Claude hiện tại không cho chỉnh `temperature`; độ ổn định đến từ luật chấm rõ trong prompt, đầu ra JSON theo schema và cache theo nội dung bài (nộp lại cùng bài luôn ra cùng điểm).
- AI không gán lỗi C1 (chép nguyên văn); giáo viên gán tay (xem câu 8.1).
- Số liệu "kỳ vọng" do người soạn bài mẫu đặt; cần cột điểm giáo viên để kết luận về độ chính xác.

### Thông tin kỹ thuật (để tham khảo nếu sau này dùng được)

- Hạn mức miễn phí không còn công bố chính thức. Số liệu bên thứ ba, chưa kiểm chứng: Flash-Lite khoảng 15 request/phút, 500 request/ngày.
- Audio tính 32 token/giây. Có model chuyên chép lời hỗ trợ tiếng Việt. Chưa có số liệu đánh giá chất lượng tiếng Việt.
- Chấm ổn định (K6): `temperature: 0` và `seed` chỉ ở mức "cố gắng", không đảm bảo kết quả giống hệt. Nên ép đầu ra JSON theo schema, dùng thang điểm rời rạc và cache kết quả theo nội dung câu trả lời.

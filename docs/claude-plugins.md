# Plugin Claude Code dùng trong dự án

Tài liệu này liệt kê các plugin Claude Code mà người phụ trách dự án đang bật, kèm cách cài để cả nhóm dùng cùng một bộ công cụ.

> Cập nhật: 16/11/2026. Kiểm tra trên máy bạn bằng lệnh `/plugin` trong Claude Code (tab **Installed**).

## 1. Đồng bộ tự động qua `.claude/settings.json`

File `.claude/settings.json` của repo đã khai báo sẵn `extraKnownMarketplaces` và `enabledPlugins`. Khi bạn mở dự án bằng Claude Code lần đầu và chọn **Trust** thư mục, Claude Code sẽ hỏi có cài marketplace và plugin hay không. Bạn chọn đồng ý.

Cách này **không** áp dụng được cho các plugin ở mục 3 (Plugin Directory) và mục 4 (plugin local). Những plugin đó phải cài tay.

## 2. Plugin từ marketplace chính thức và marketplace GitHub

| Plugin | Marketplace | Tác dụng | Cần đăng nhập/tài khoản |
|---|---|---|---|
| `atlassian` | `claude-plugins-official` | Kết nối Jira và Confluence: tìm, tạo, sửa issue; đọc và ghi tài liệu; báo cáo sprint | Có (Atlassian) |
| `figma` | `claude-plugins-official` | Figma MCP server và các skill chuyển design thành code, đẩy UI vào Figma, vẽ sơ đồ FigJam | Có (Figma) |
| `vercel` | `claude-plugins-official` | Build và deploy web app lên Vercel, quản lý env, kèm skill Next.js, AI SDK, storage... | Có (Vercel) |
| `postman` | `claude-plugins-official` | Thiết kế, mock, test, monitor và viết tài liệu API bằng Postman | Có (Postman) |
| `evon` | `evondevkit` (GitHub `evondev/evondevKit`) | Skill `evon:ui-ux`: định hướng UI/UX cho app (dashboard, form, bảng, modal...), đưa wireframe để chọn trước khi dựng | Không |

### Cách cài

Chạy trong Claude Code:

```
/plugin marketplace add anthropics/claude-plugins-official
/plugin marketplace add evondev/evondevKit

/plugin install atlassian@claude-plugins-official
/plugin install figma@claude-plugins-official
/plugin install vercel@claude-plugins-official
/plugin install postman@claude-plugins-official
/plugin install evon@evondevkit
```

Nếu dùng terminal ngoài Claude Code, thay `/plugin` bằng `claude plugin`, ví dụ `claude plugin install figma@claude-plugins-official`.

Plugin nào cần tài khoản thì lần đầu dùng sẽ hiện bước đăng nhập (OAuth). Bạn cũng có thể vào `/mcp` để đăng nhập trước.

## 3. Plugin từ Anthropic Plugin Directory

Các plugin này nằm trong Plugin Directory dựng sẵn của Claude Code, không thuộc một marketplace mà bạn tự thêm.

| Plugin | Nguồn | Tác dụng |
|---|---|---|
| `cloudflare` | `github.com/cloudflare/skills` | Skill về Cloudflare: Workers, Wrangler, Durable Objects, Agents SDK, Next.js trên Cloudflare, tối ưu hiệu năng web |
| `qa-bug-hunter` | `github.com/martinhar/qa-bug-hunter` | Lệnh `/qa-bug-hunter:hunt`: dò lỗi trong codebase, tái hiện rồi xác nhận lỗi. Chỉ đọc, không tự sửa |
| `qa-my-app` | `github.com/elwizard33/qa-my-app` | Quét các route của app, sinh kịch bản QA chi tiết cho từng trang, chạy kiểm thử và theo dõi khi code thay đổi |
| `e2e-test-generator-playwright-and-cypress-tests` | `github.com/petrovicistefan/claude-code-plugins` (thư mục `e2e-test-generator`) | Lệnh `/e2e-test-generator:e2e-map` và `/e2e-test-generator:e2e-write`: lập bản đồ trang/form/selector, viết test E2E bằng Playwright hoặc Cypress |

### Cách cài

1. Trong Claude Code, gõ `/plugin`, mở tab **Discover**.
2. Tìm theo tên plugin ở bảng trên (`cloudflare`, `qa-bug-hunter`, `qa-my-app`, `e2e-test-generator`).
3. Chọn **Install**, phạm vi **User**.

## 4. Plugin local (không cài được từ Internet)

| Plugin | Tác dụng |
|---|---|
| `questions@simple-question-server` | Skill `questions:hoi-dap`: Claude xuất danh sách câu hỏi ra trang HTML chạy trên máy local, người dùng trả lời bằng điện thoại cùng mạng Wi-Fi, Claude đọc lại câu trả lời |

Plugin này được cài từ một thư mục trên máy của người phụ trách (`D:\Project\SimpleServer`), chưa đưa lên GitHub. **Plugin không bắt buộc**: thiếu nó thì Claude vẫn hỏi bình thường trong terminal. Ai cần dùng thì xin mã nguồn từ người phụ trách rồi chạy:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install.ps1
```

## 5. Trellis (bắt buộc)

Dự án quản lý quy trình làm việc với AI bằng [Trellis](https://www.npmjs.com/package/@mindfoldhq/trellis). Trellis tổ chức công việc theo task (`prd.md`, `design.md`, `implement.md`), lưu coding spec và journal của từng dev. Trellis không phải plugin Claude Code: phần tích hợp với Claude nằm sẵn trong repo, gồm:

| Thành phần | Vị trí |
|---|---|
| Workflow, spec, task, journal, script | `.trellis/` |
| Skill (`trellis-brainstorm`, `trellis-check`...) | `.claude/skills/trellis-*` |
| Lệnh `/trellis:continue`, `/trellis:finish-work` | `.claude/commands/trellis/` |
| Sub-agent `trellis-implement`, `trellis-check`, `trellis-research` | `.claude/agents/` |
| Hook nạp ngữ cảnh khi mở phiên | `.claude/hooks/` (khai báo trong `.claude/settings.json`) |

### Cách cài

1. **Python 3** phải có trong `PATH`, vì hook và script của Trellis chạy bằng lệnh `python`. Kiểm tra bằng `python --version`.
2. **Node.js** và **Trellis CLI** (dự án đang dùng bản **0.6.17**):
   ```bash
   npm install -g @mindfoldhq/trellis@0.6.17
   trellis --version
   ```
   Các lệnh `trellis mem`, `trellis channel` và `trellis update` cần CLI này. Riêng workflow hằng ngày dùng script Python trong repo nên vẫn chạy được khi chưa có CLI.
3. **Khai báo danh tính dev** (làm một lần trên mỗi máy, ở thư mục gốc dự án):
   ```bash
   python ./.trellis/scripts/init_developer.py <ten-cua-ban>
   ```
   Lệnh này tạo `.trellis/.developer` (gitignored, không đẩy lên git) và thư mục journal `.trellis/workspace/<ten-cua-ban>/`.
4. Mở Claude Code trong dự án. Nếu thấy thông báo nạp ngữ cảnh Trellis SessionStart ở đầu phiên là cài thành công.

### Lưu ý

- **Không chạy `trellis init`** lại trong repo này. Dự án đã được khởi tạo rồi, và cấu hình tiếng Việt đã được chỉnh tay.
- Chỉ chạy `trellis update` sau khi cả nhóm thống nhất, vì lệnh này có thể ghi đè file trong `.claude/` và `.trellis/`.

## 6. Thành phần khác có sẵn trong repo

- Quy ước ngôn ngữ và hướng dẫn cho AI nằm trong `CLAUDE.md` và `AGENTS.md`: giao tiếp và viết tài liệu bằng tiếng Việt, code giữ tiếng Anh.

## 7. Kiểm tra sau khi cài

1. Khởi động lại Claude Code trong thư mục dự án.
2. Gõ `/plugin` và xem tab **Installed**: các plugin ở mục 2 và 3 phải ở trạng thái *enabled*.
3. Gõ `/mcp` và đăng nhập các server còn báo *needs authentication* (Atlassian, Figma, Vercel, Postman).

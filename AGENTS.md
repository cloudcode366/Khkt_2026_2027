<!-- TRELLIS:START -->
# Trellis Instructions

These instructions are for AI assistants working in this project.

This project is managed by Trellis. The working knowledge you need lives under `.trellis/`:

- `.trellis/workflow.md` — development phases, when to create tasks, skill routing
- `.trellis/spec/` — package- and layer-scoped coding guidelines (read before writing code in a given layer)
- `.trellis/workspace/` — per-developer journals and session traces
- `.trellis/tasks/` — active and archived tasks (PRDs, research, jsonl context)

If a Trellis command is available on your platform (e.g. `/trellis:finish-work`, `/trellis:continue`), prefer it over manual steps. Not every platform exposes every command.

If you're using Codex or another agent-capable tool, additional project-scoped helpers may live in:
- `.agents/skills/` — reusable Trellis skills
- `.codex/agents/` — optional custom subagents

Managed by Trellis. Edits outside this block are preserved; edits inside may be overwritten by a future `trellis update`.

<!-- TRELLIS:END -->

## Ngôn ngữ (Language)

- LUÔN giao tiếp với người dùng bằng **tiếng Việt**. Tuyệt đối không trả lời bằng tiếng Trung, kể cả khi template/skill của Trellis có ví dụ tiếng Trung.
- Tài liệu task (prd.md, design.md, implement.md), journal và spec viết bằng tiếng Việt.
- Code, tên biến/hàm/file, lệnh terminal và thuật ngữ kỹ thuật giữ nguyên tiếng Anh.

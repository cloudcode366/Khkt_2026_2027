"""Kiểm tra cấu trúc file câu hỏi seed. Dùng: python -I -X utf8 validate_questions.py <file.json> [...]"""
import json
import re
import sys
from collections import Counter

SKILLS = {"NB", "YC", "NN", "SX", "DD", "LN"}
TYPES = {"MCQ", "ORDER", "WRITE", "SPEAK"}
MCQ_ERR = {"A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4", "C1", "C2", "C3", "C4"}
ID_RE = re.compile(r"^[a-z0-9-]+$")


def check(q, errs):
    qid = q.get("id", "?")
    e = lambda m: errs.append(f"{qid}: {m}")
    if not isinstance(q.get("id"), str) or not ID_RE.match(q["id"]):
        e("id không hợp lệ")
    if q.get("type") not in TYPES:
        e("type sai")
    if q.get("skill") not in SKILLS:
        e("skill sai")
    if q.get("level") not in (1, 2, 3):
        e("level sai")
    if not q.get("topic"):
        e("thiếu topic")
    p = q.get("prompt") or ""
    if not p.strip() or len(p) > 500:
        e("prompt rỗng hoặc > 500")
    if len(q.get("passage") or "") > 1500:
        e("passage > 1500")
    if len(q.get("hint") or "") > 300:
        e("hint > 300")
    t = q.get("type")
    if t == "MCQ":
        opts = q.get("options") or []
        ids = [o.get("id") for o in opts]
        if not 3 <= len(opts) <= 4 or len(set(ids)) != len(ids):
            e("MCQ cần 3–4 đáp án, id khác nhau")
        if q.get("correctOptionId") not in ids:
            e("correctOptionId không thuộc options")
        for o in opts:
            if not (o.get("text") or "").strip():
                e("đáp án rỗng")
            if o.get("id") == q.get("correctOptionId"):
                if o.get("errorCode"):
                    e("đáp án đúng không được có errorCode")
            elif o.get("errorCode") not in MCQ_ERR:
                e(f"đáp án sai {o.get('id')} thiếu/sai errorCode")
    elif t == "ORDER":
        items = q.get("items") or []
        ids = [i.get("id") for i in items]
        if not 3 <= len(items) <= 5 or len(set(ids)) != len(ids):
            e("ORDER cần 3–5 sự kiện, id khác nhau")
        if sorted(q.get("correctOrder") or []) != sorted(ids):
            e("correctOrder không phải hoán vị của items")
        if q.get("orderErrorCode", "B4") not in MCQ_ERR:
            e("orderErrorCode sai")
    elif t in ("WRITE", "SPEAK"):
        kp = q.get("keyPoints") or []
        if not 1 <= len(kp) <= 3:
            e("cần 1–3 keyPoints")
        if not (q.get("sampleAnswer") or "").strip():
            e("thiếu sampleAnswer")


def main(paths):
    errs, seen, all_q = [], Counter(), []
    for path in paths:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, list):
            errs.append(f"{path}: phải là mảng")
            continue
        for q in data:
            check(q, errs)
            seen[q.get("id")] += 1
            all_q.append(q)
    errs += [f"{i}: id trùng" for i, n in seen.items() if n > 1]
    print(f"{len(all_q)} câu")
    print("type:", dict(Counter(q.get("type") for q in all_q)))
    print("skill×level:", dict(sorted(Counter(f"{q.get('skill')}{q.get('level')}" for q in all_q).items())))
    if errs:
        print(f"{len(errs)} LỖI:")
        print("\n".join(errs[:200]))
        sys.exit(1)
    print("OK")


if __name__ == "__main__":
    main(sys.argv[1:])

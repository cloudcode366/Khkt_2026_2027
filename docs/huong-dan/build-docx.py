"""Xuất hướng dẫn sử dụng ra .docx (cần pandoc và python-docx).

Chạy: python docs/huong-dan/build-docx.py
Kết quả: docs/huong-dan/dist/*.docx
"""
import os
import re
import subprocess
import tempfile
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor

HERE = Path(__file__).resolve().parent
OUT = Path(os.environ.get('OUT_DIR', HERE / 'dist'))
FONT = 'Arial'

DOCS = [
    ('Huong-dan-web-giao-vien.docx', 'Hướng dẫn sử dụng web giáo viên', ['README.md', 'web-giao-vien.md']),
    ('Huong-dan-app-hoc-sinh.docx', 'Hướng dẫn cài đặt và sử dụng app học sinh', ['README.md', 'app-hoc-sinh.md']),
]


def prepare(md: str) -> str:
    # Bỏ tiêu đề cấp 1 (tiêu đề đã nằm trong metadata) và hạ một cấp các tiêu đề còn lại không cần.
    md = re.sub(r'^# .*\n', '', md, count=1, flags=re.M)
    # Link nội bộ (#…, *.md) không dùng được trong Word → giữ chữ.
    md = re.sub(r'\[([^\]]+)\]\((?:#|[\w-]+\.md)[^)]*\)', r'\1', md)
    # Đặt cỡ ảnh: ảnh điện thoại (hs-*) hẹp, ảnh máy tính rộng hết trang.
    def size(m):
        alt, path = m.group(1), m.group(2)
        line_start = m.string.rfind('\n', 0, m.start()) + 1
        line_end = m.string.find('\n', m.start())
        line = m.string[line_start:line_end if line_end != -1 else None]
        in_table = line.lstrip().startswith('|')
        per_row = line.count('![')
        if Path(path).name.startswith('hs-'):
            w = ('5cm' if per_row >= 3 else '6cm') if in_table else '6.5cm'
        else:
            w = '16cm'
        return f'![{alt}]({path}){{width={w}}}'
    md = re.sub(r'!\[([^\]]*)\]\(([^)]+)\)', size, md)
    return md


def build_md(title: str, parts: list[str]) -> str:
    readme = (HERE / parts[0]).read_text(encoding='utf-8')
    body = (HERE / parts[1]).read_text(encoding='utf-8')
    overview = prepare(readme).strip()
    # Nâng tiêu đề phần chính lên một cấp để ngang hàng với "Tổng quan".
    main = re.sub(r'^#(#+) ', r'\1 ', prepare(body).strip(), flags=re.M)
    return (
        f'---\ntitle: "{title}"\nsubtitle: "Học tập thích ứng"\nlang: vi-VN\ntoc-title: "Mục lục"\n---\n\n'
        f'# Tổng quan\n\n{overview}\n\n{main}\n'
    )


def set_font(style, size=None, bold=None, color=None):
    style.font.name = FONT
    rpr = style.element.get_or_add_rPr()
    fonts = rpr.find(qn('w:rFonts'))
    if fonts is None:
        fonts = OxmlElement('w:rFonts')
        rpr.append(fonts)
    for k in ('w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia'):
        fonts.set(qn(k), FONT)
    for k in ('w:asciiTheme', 'w:hAnsiTheme', 'w:cstheme', 'w:eastAsiaTheme'):
        if fonts.get(qn(k)) is not None:
            del fonts.attrib[qn(k)]
    if size:
        style.font.size = Pt(size)
    if bold is not None:
        style.font.bold = bold
    if color:
        style.font.color.rgb = RGBColor.from_string(color)


def polish(path: Path):
    doc = Document(path)
    styles = {s.name: s for s in doc.styles}
    for name in ('Normal', 'Body Text', 'First Paragraph', 'Compact', 'Block Text'):
        if name in styles:
            set_font(styles[name], size=11.5)
    for name, size in (('Title', 24), ('Subtitle', 14), ('Heading 1', 18), ('Heading 2', 14), ('Heading 3', 12.5)):
        if name in styles:
            set_font(styles[name], size=size, bold=name != 'Subtitle', color='1F4E9C')
    for t in doc.tables:
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl_pr = t._tbl.tblPr
        borders = OxmlElement('w:tblBorders')
        for edge in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
            el = OxmlElement(f'w:{edge}')
            el.set(qn('w:val'), 'single')
            el.set(qn('w:sz'), '4')
            el.set(qn('w:color'), 'BFC7D5')
            borders.append(el)
        # Đúng thứ tự schema OOXML: tblBorders phải đứng trước shd/tblLayout/tblCellMar/tblLook.
        old = tbl_pr.find(qn('w:tblBorders'))
        if old is not None:
            tbl_pr.remove(old)
        after = next((c for c in tbl_pr if c.tag in {qn('w:shd'), qn('w:tblLayout'), qn('w:tblCellMar'), qn('w:tblLook')}), None)
        if after is not None:
            after.addprevious(borders)
        else:
            tbl_pr.append(borders)
        # Giữ hàng tiêu đề và hàng ảnh trên cùng một trang.
        for row in t.rows[:-1]:
            for cell in row.cells:
                for para in cell.paragraphs:
                    para.paragraph_format.keep_with_next = True
        for row in t.rows:
            tr_pr = row._tr.get_or_add_trPr()
            # cantSplit phải đứng trước trHeight/tblHeader/jc… trong trPr.
            if tr_pr.find(qn('w:cantSplit')) is None:
                tr_pr.insert(0, OxmlElement('w:cantSplit'))
    for section in doc.sections:
        section.left_margin = section.right_margin = Pt(54)
        section.top_margin = section.bottom_margin = Pt(54)
    doc.save(path)


def main():
    OUT.mkdir(exist_ok=True)
    for filename, title, parts in DOCS:
        with tempfile.NamedTemporaryFile('w', suffix='.md', delete=False, encoding='utf-8') as f:
            f.write(build_md(title, parts))
            tmp = f.name
        target = OUT / filename
        subprocess.run(
            ['pandoc', tmp, '-f', 'markdown', '-o', str(target), '--toc', '--toc-depth=2',
             '--resource-path', str(HERE)],
            check=True,
        )
        Path(tmp).unlink()
        polish(target)
        print('->', target)


if __name__ == '__main__':
    main()

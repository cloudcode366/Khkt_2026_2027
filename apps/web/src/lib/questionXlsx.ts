// Đọc / ghi file .xlsx của ngân hàng câu hỏi ngay trên trình duyệt (không gửi file lên server).
// Dùng read-excel-file / write-excel-file bản "universal" (chạy được cả trình duyệt lẫn node khi test).
import { readSheet, SheetNotFoundError } from 'read-excel-file/universal';
import writeXlsxFile from 'write-excel-file/universal';
import { COLUMNS, GUIDE_SHEET, QUESTION_SHEET, parseQuestionSheet, templateGuideRows, templateQuestionRows, type ParsedQuestionSheet, type SheetRows } from './questionExcel';

/** File mẫu: sheet "Câu hỏi" (tiêu đề + ví dụ mỗi loại câu) và sheet "Hướng dẫn". */
export function buildTemplateBlob(): Promise<Blob> {
  const [header, ...examples] = templateQuestionRows();
  const guide = templateGuideRows();
  return writeXlsxFile([
    {
      sheet: QUESTION_SHEET,
      data: [
        header.map((value) => ({ value: String(value), fontWeight: 'bold' as const, backgroundColor: '#E0F2FE', wrap: true })),
        ...examples.map((row) => row.map((value) => (value === '' ? null : { value, wrap: true }))),
      ],
      columns: COLUMNS.map((c) => ({ width: c.width })),
      stickyRowsCount: 1,
    },
    {
      sheet: GUIDE_SHEET,
      data: guide.map(([a, b], i) => {
        const heading = i === 0 || b === 'Cách điền' || b === 'Tên kỹ năng' || b === 'Ý nghĩa';
        return [
          a ? { value: a, fontWeight: heading || i < 5 ? ('bold' as const) : undefined } : null,
          b ? { value: b, wrap: true, fontWeight: heading ? ('bold' as const) : undefined } : null,
        ];
      }),
      columns: [{ width: 24 }, { width: 100 }],
    },
  ]).toBlob();
}

/** Đọc sheet "Câu hỏi" (không có thì sheet đầu tiên) rồi ánh xạ thành câu hỏi. */
export async function readQuestionFile(file: Blob): Promise<ParsedQuestionSheet> {
  let data: SheetRows;
  try {
    try {
      data = await readSheet(file, QUESTION_SHEET);
    } catch (e) {
      if (!(e instanceof SheetNotFoundError)) throw e;
      data = await readSheet(file);
    }
  } catch {
    return { rows: [], fileErrors: ['Không đọc được file. Hãy chọn file Excel .xlsx (tải file mẫu để điền).'] };
  }
  return parseQuestionSheet(data);
}

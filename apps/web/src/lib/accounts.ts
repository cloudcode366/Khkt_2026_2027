// Hàm thuần cho quản lý tài khoản: phân tích danh sách học sinh dán vào, xuất CSV, sinh tên đăng nhập / mật khẩu (mock).
import { MAX_FULL_NAME_LENGTH, MAX_STUDENTS_PER_BATCH, MIN_FULL_NAME_LENGTH } from '../domain/limits';

export interface ParsedStudent {
  /** Số dòng trong ô nhập (bắt đầu từ 1). */
  line: number;
  fullName: string;
  /** yyyy-MM-dd (định dạng User.dateOfBirth của API). */
  dateOfBirth?: string;
}

export interface ParseIssue {
  line: number;
  text: string;
  message: string;
}

export interface ParsedStudentList {
  students: ParsedStudent[];
  errors: ParseIssue[];
}

const HEADER_NAMES = new Set(['ho va ten', 'ho ten', 'hoten', 'ten', 'ho va ten hoc sinh']);

/** Bỏ dấu tiếng Việt (đ → d), chữ thường. */
export function foldVietnamese(text: string): string {
  return text
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .toLowerCase();
}

/** "15/03/2013", "5/3/2013", "15-03-2013", "15.03.2013" → "2013-03-15"; sai → null. */
export function parseDateOfBirth(text: string, today = new Date()): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  if (y < 1900 || date.getTime() > today.getTime()) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** "2013-03-15" → "15/03/2013". */
export function formatDateOfBirth(iso: string | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/**
 * Phân tích danh sách dán vào: mỗi dòng `Họ và tên` hoặc `Họ và tên; dd/mm/yyyy` (chấp nhận tab khi dán từ Excel).
 * Bỏ dòng trống, dòng tiêu đề ("Họ và tên") và cột/tiền tố số thứ tự ("1", "1.", "1)").
 */
export function parseStudentList(text: string, today = new Date()): ParsedStudentList {
  const students: ParsedStudent[] = [];
  const errors: ParseIssue[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim()) return;
    let cells = raw.split(/[;\t]/).map((c) => c.trim());
    if (cells.some((c) => HEADER_NAMES.has(foldVietnamese(c)))) return; // dòng tiêu đề khi dán cả hàng đầu của Excel
    if (cells.length > 1 && /^\d+[.)]?$/.test(cells[0])) cells = cells.slice(1); // cột STT từ Excel
    cells = cells.filter((c, idx) => idx === 0 || c !== ''); // ô trống ở cuối dòng Excel
    const fullName = cells[0].replace(/^\d+[.)]\s+/, '').replace(/\s+/g, ' ').trim();

    const fail = (message: string) => errors.push({ line, text: raw.trim(), message });
    if (cells.length > 2) return fail('Mỗi dòng chỉ gồm họ tên và ngày sinh.');
    if (fullName.length < MIN_FULL_NAME_LENGTH || fullName.length > MAX_FULL_NAME_LENGTH)
      return fail(`Họ và tên cần dài ${MIN_FULL_NAME_LENGTH}–${MAX_FULL_NAME_LENGTH} ký tự.`);
    if (!/\p{L}/u.test(fullName)) return fail('Họ và tên phải có chữ cái.');
    let dateOfBirth: string | undefined;
    if (cells.length === 2) {
      const parsed = parseDateOfBirth(cells[1], today);
      if (!parsed) return fail(`Ngày sinh "${cells[1]}" không hợp lệ (dd/mm/yyyy).`);
      dateOfBirth = parsed;
    }
    students.push({ line, fullName, dateOfBirth });
  });
  if (students.length > MAX_STUDENTS_PER_BATCH) {
    errors.push({ line: 0, text: '', message: `Mỗi lần thêm tối đa ${MAX_STUDENTS_PER_BATCH} học sinh (đang có ${students.length}).` });
  }
  return { students, errors };
}

/** Tên đăng nhập gốc giống server (UsernameGenerator.Base): "Nguyễn Văn An" → "annv". */
export function baseUsername(fullName: string): string {
  const words = foldVietnamese(fullName)
    .replace(/[^a-z\s]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'hs';
  return (words[words.length - 1] + words.slice(0, -1).map((w) => w[0]).join('')).slice(0, 30);
}

/** base, base2, base3… chưa có trong `taken` (và thêm luôn vào `taken`). */
export function uniqueUsername(base: string, taken: Set<string>): string {
  let candidate = base;
  for (let n = 2; taken.has(candidate); n++) candidate = `${base}${n}`;
  taken.add(candidate);
  return candidate;
}

const PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** Mật khẩu tạm 8 ký tự (chỉ dùng cho bản mock; bản http do server sinh). */
export function generateTempPassword(): string {
  const bytes = crypto.getRandomValues(new Uint32Array(8));
  return Array.from(bytes, (b) => PASSWORD_ALPHABET[b % PASSWORD_ALPHABET.length]).join('');
}

/** Ô CSV: bọc ngoặc kép khi cần; chặn công thức Excel (=, +, -, @) bằng dấu nháy đơn. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV có BOM UTF-8 để Excel đọc đúng tiếng Việt. */
export function toCsv(header: string[], rows: string[][]): string {
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

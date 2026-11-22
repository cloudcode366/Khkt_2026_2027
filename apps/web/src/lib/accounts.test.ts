import { describe, expect, it } from 'vitest';
import { baseUsername, csvCell, generateTempPassword, parseDateOfBirth, parseStudentList, toCsv, uniqueUsername } from './accounts';

const TODAY = new Date('2026-11-22T00:00:00Z');

describe('parseStudentList', () => {
  it('đọc họ tên, ngày sinh dd/mm/yyyy (dấu ; hoặc tab từ Excel), bỏ dòng trống', () => {
    const r = parseStudentList('Nguyễn Văn An; 15/03/2013\n\n  Trần   Thị Bình  \r\nLê Văn Cường\t9/1/2013\t\n', TODAY);
    expect(r.errors).toEqual([]);
    expect(r.students).toEqual([
      { line: 1, fullName: 'Nguyễn Văn An', dateOfBirth: '2013-03-15' },
      { line: 3, fullName: 'Trần Thị Bình', dateOfBirth: undefined },
      { line: 4, fullName: 'Lê Văn Cường', dateOfBirth: '2013-01-09' },
    ]);
  });

  it('bỏ dòng tiêu đề và cột / tiền tố số thứ tự', () => {
    const r = parseStudentList('STT\tHọ và tên\tNgày sinh\n1\tPhạm Minh Dũng\t30/11/2013\n2. Đỗ Thu Hoa', TODAY);
    expect(r.students.map((s) => s.fullName)).toEqual(['Phạm Minh Dũng', 'Đỗ Thu Hoa']);
    expect(r.errors).toEqual([]);
    expect(parseStudentList('Họ và tên\nAn Nhiên', TODAY)).toEqual({
      students: [{ line: 2, fullName: 'An Nhiên', dateOfBirth: undefined }],
      errors: [],
    });
  });

  it('báo lỗi theo dòng: tên quá ngắn / quá dài / không có chữ, ngày sinh sai, thừa cột', () => {
    const r = parseStudentList(
      ['A', 'x'.repeat(81), '12345', 'Lan Anh; 31/02/2013', 'Lan Anh; 01/01/2030', 'Lan Anh; 2013-01-01', 'Lan; 1/1/2013; 7A'].join('\n'),
      TODAY,
    );
    expect(r.students).toEqual([]);
    expect(r.errors.map((e) => e.line)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(r.errors[0].message).toBe('Họ và tên cần dài 2–80 ký tự.');
    expect(r.errors[3].message).toContain('31/02/2013');
  });

  it('quá 60 học sinh → lỗi chung', () => {
    const r = parseStudentList(Array.from({ length: 61 }, (_, i) => `Học Sinh ${i + 1}`).join('\n'), TODAY);
    expect(r.students).toHaveLength(61);
    expect(r.errors).toEqual([{ line: 0, text: '', message: 'Mỗi lần thêm tối đa 60 học sinh (đang có 61).' }]);
  });
});

describe('parseDateOfBirth', () => {
  it('chấp nhận / - . và bỏ số 0 đầu; từ chối ngày không tồn tại', () => {
    expect(parseDateOfBirth('15/03/2013', TODAY)).toBe('2013-03-15');
    expect(parseDateOfBirth('5-3-2013', TODAY)).toBe('2013-03-05');
    expect(parseDateOfBirth('29.02.2012', TODAY)).toBe('2012-02-29');
    expect(parseDateOfBirth('29/02/2013', TODAY)).toBeNull();
    expect(parseDateOfBirth('15/03/13', TODAY)).toBeNull();
  });
});

describe('tên đăng nhập, mật khẩu tạm, CSV', () => {
  it('giống server: tên + chữ cái đầu họ đệm, bỏ dấu, đ → d; trùng thì thêm số', () => {
    expect(baseUsername('Nguyễn Văn An')).toBe('annv');
    expect(baseUsername('Đặng Thị Đào')).toBe('daodt');
    expect(baseUsername('123')).toBe('hs');
    const taken = new Set(['annv']);
    expect(uniqueUsername('annv', taken)).toBe('annv2');
    expect(uniqueUsername('annv', taken)).toBe('annv3');
  });

  it('mật khẩu tạm 8 ký tự, không có ký tự dễ nhầm', () => {
    for (let i = 0; i < 200; i++) expect(generateTempPassword()).toMatch(/^[a-hjkmnp-z2-9]{8}$/);
  });

  it('CSV có BOM UTF-8, bọc ngoặc khi cần, chặn công thức Excel', () => {
    expect(csvCell('Nguyễn Văn An')).toBe('Nguyễn Văn An');
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(toCsv(['Họ và tên', 'Mật khẩu'], [['An', 'abc23456']])).toBe('﻿Họ và tên,Mật khẩu\r\nAn,abc23456\r\n');
  });
});

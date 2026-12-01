// @vitest-environment jsdom
// Kiểm tra khói: các màn hình chính render được với dữ liệu mock.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from './App';
import { api } from './api';
import { SELECTED_CLASS_KEY } from './classes/selectedClass';

function openAs(userId: string, path: string) {
  sessionStorage.setItem('teacher-web.userId', userId);
  window.history.pushState({}, '', path);
  render(<App />);
}

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
});

describe('App', () => {
  it('chưa đăng nhập thì về trang đăng nhập', async () => {
    window.history.pushState({}, '', '/lop');
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Đăng nhập' })).toBeTruthy();
  });

  it('giáo viên xem bảng theo dõi lớp', async () => {
    openAs('gv-lan', '/lop');
    expect(await screen.findByText('Lê Văn Cường')).toBeTruthy();
    expect(screen.getByText('3 kỹ năng dưới 50')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Đổi màu' })).toHaveLength(15);
  });

  it('giáo viên xem chi tiết học sinh có mã và tên loại lỗi', async () => {
    openAs('gv-lan', '/hoc-sinh/hs-cuong');
    expect(await screen.findByText('Bài làm gần đây')).toBeTruthy();
    expect(screen.getAllByText(/Nhầm nhân vật/).length).toBeGreaterThan(0);
  });

  it('giáo viên mở "Cần xem lại" và đề xuất', async () => {
    openAs('gv-lan', '/can-xem-lai');
    expect(await screen.findByText(/Máy nghe không rõ giọng nói/)).toBeTruthy();
    cleanup();
    openAs('gv-lan', '/de-xuat');
    expect(await screen.findByText(/ngày chưa xử lý/)).toBeTruthy();
  });

  it('giáo viên mở ngân hàng câu hỏi, xem chi tiết và ẩn câu', async () => {
    openAs('gv-lan', '/ngan-hang');
    expect(await screen.findByRole('heading', { name: 'Ngân hàng câu hỏi' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tải file mẫu' })).toBeTruthy();
    const view = (await screen.findAllByRole('button', { name: 'Xem' }))[0];
    fireEvent.click(view);
    expect(await screen.findByRole('dialog', { name: 'Chi tiết câu hỏi' })).toBeTruthy();
    const before = screen.getAllByRole('button', { name: 'Xem' }).length;
    fireEvent.click(screen.getAllByRole('button', { name: 'Ẩn' })[0]);
    expect(await screen.findByText('Đã ẩn')).toBeTruthy();
    await screen.findByText(`${before - 1} câu`);
  });

  it('ngân hàng: lọc theo nguồn (giáo viên: câu của tôi; BGH: theo giáo viên)', async () => {
    openAs('gv-lan', '/ngan-hang');
    const source = (await screen.findByRole('combobox', { name: 'Lọc theo nguồn' })) as HTMLSelectElement;
    expect([...source.options].map((o) => o.textContent)).toEqual(['Tất cả', 'Câu chung', 'Câu của tôi']);
    expect((await screen.findAllByText('Có sẵn')).length).toBeGreaterThan(0);
    fireEvent.change(source, { target: { value: 'mine' } });
    expect(await screen.findByText('Không có câu hỏi nào khớp bộ lọc.')).toBeTruthy();
    cleanup();

    openAs('bgh-hung', '/ngan-hang');
    const bghSource = (await screen.findByRole('combobox', { name: 'Lọc theo nguồn' })) as HTMLSelectElement;
    await screen.findByRole('option', { name: 'Nguyễn Thị Lan' });
    expect([...bghSource.options].map((o) => o.textContent)).not.toContain('Câu của tôi');
  });

  it('ban giám hiệu chỉ xem, không thấy đề xuất chưa duyệt', async () => {
    openAs('bgh-hung', '/lop');
    expect(await screen.findByText('Lê Văn Cường')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Đổi màu' })).toBeNull();
    expect(screen.queryByText('Cần xem lại')).toBeNull();
    cleanup();
    openAs('bgh-hung', '/de-xuat');
    expect(await screen.findByText(/Nhận xét về em Vũ Đức Huy/)).toBeTruthy();
    expect(screen.queryByText(/Gặp riêng em Trịnh Minh Quân/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Đồng ý' })).toBeNull();
  });

  it('mở trang đổi mật khẩu', async () => {
    openAs('gv-lan', '/doi-mat-khau');
    expect(await screen.findByRole('heading', { name: 'Đổi mật khẩu' })).toBeTruthy();
    expect(screen.getByLabelText('Nhập lại mật khẩu mới')).toBeTruthy();
  });

  it('giáo viên mở trang học sinh của lớp, dán danh sách thấy xem trước', async () => {
    openAs('gv-lan', '/lop/class-7a/hoc-sinh');
    expect(await screen.findByText('an.150313')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Thêm học sinh' }));
    fireEvent.change(screen.getByLabelText('Danh sách học sinh'), {
      target: { value: 'Nguyễn Văn Mới; 01/02/2013\nA' },
    });
    expect(screen.getByText('Xem trước: 1 học sinh')).toBeTruthy();
    expect(screen.getByText(/Họ và tên cần dài/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Tạo 1 tài khoản' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('ban giám hiệu mở trang quản trị; giáo viên không vào được', async () => {
    openAs('bgh-hung', '/quan-tri');
    expect(await screen.findByRole('heading', { name: 'Quản trị tài khoản và lớp' })).toBeTruthy();
    expect(await screen.findByText('gv.lan')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Ban giám hiệu' })).toBeTruthy();
    expect(screen.getByText('bgh.hung')).toBeTruthy();
    expect(screen.getByText('(bạn)')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Thêm tài khoản ban giám hiệu' })).toBeTruthy();
    cleanup();
    openAs('gv-lan', '/quan-tri');
    expect(await screen.findByText('Lê Văn Cường')).toBeTruthy();
    expect(screen.queryByText('Quản trị')).toBeNull();
  });

  // Chạy sau cùng: tạo thêm lớp 7B trong api mock dùng chung (dữ liệu giữ tới hết file test).
  it('một lớp thì không có ô chọn lớp; nhiều lớp thì chọn được, nhớ lựa chọn và dùng cho mọi trang', async () => {
    openAs('gv-lan', '/lop');
    expect(await screen.findByText('Lê Văn Cường')).toBeTruthy();
    expect(screen.queryByLabelText('Chọn lớp')).toBeNull();
    cleanup();

    await api.auth.login('bgh.hung', '123456');
    await api.accounts.createClass('7B', 'gv-lan');

    openAs('gv-lan', '/lop');
    const select = (await screen.findByLabelText('Chọn lớp')) as HTMLSelectElement;
    expect(Array.from(select.options, (o) => o.text)).toEqual(['7A', '7B']);
    expect(await screen.findByText('Lê Văn Cường')).toBeTruthy();
    fireEvent.change(select, { target: { value: select.options[1].value } });
    expect(await screen.findByText(/Lớp 7B/)).toBeTruthy();
    expect(screen.queryByText('Lê Văn Cường')).toBeNull();
    expect(localStorage.getItem(SELECTED_CLASS_KEY)).toBe(select.options[1].value);
    const class7b = select.options[1].value;
    cleanup();

    // Mở lại: vẫn lớp 7B, trang học sinh của lớp theo lớp đang chọn.
    localStorage.setItem(SELECTED_CLASS_KEY, class7b);
    openAs('gv-lan', '/lop');
    expect(await screen.findByText(/Lớp 7B/)).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Học sinh của lớp' }));
    expect(await screen.findByText(/Lớp chưa có học sinh/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Chọn lớp'), { target: { value: 'class-7a' } });
    expect(await screen.findByText('an.150313')).toBeTruthy();
    expect(window.location.pathname).toBe('/lop/class-7a/hoc-sinh');
    cleanup();

    // Lớp đã nhớ không còn thuộc tài khoản → về lớp đầu tiên.
    localStorage.setItem(SELECTED_CLASS_KEY, 'class-khong-co');
    openAs('gv-lan', '/lop');
    expect(await screen.findByText('Lê Văn Cường')).toBeTruthy();
  });
});

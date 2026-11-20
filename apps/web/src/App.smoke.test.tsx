// @vitest-environment jsdom
// Kiểm tra khói: các màn hình chính render được với dữ liệu mock.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from './App';

function openAs(userId: string, path: string) {
  sessionStorage.setItem('teacher-web.userId', userId);
  window.history.pushState({}, '', path);
  render(<App />);
}

afterEach(() => {
  cleanup();
  sessionStorage.clear();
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
});

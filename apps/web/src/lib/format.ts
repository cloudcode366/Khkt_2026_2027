const dateFmt = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' });
const dateTimeFmt = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTimeFmt.format(new Date(iso));

/** Số kiểu Việt Nam: 6,5 */
export const formatScore = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

/** "16/11 – 22/11" từ ngày thứ Hai đầu tuần. */
export function formatWeekRange(weekStart: string): string {
  const start = new Date(`${weekStart}T00:00:00`);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return `${dateFmt.format(start)} – ${dateFmt.format(end)}`;
}

export function daysSince(iso: string, now = new Date()): number {
  return Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
}

export const firstName = (fullName: string) => fullName.trim().split(/\s+/).at(-1) ?? fullName;

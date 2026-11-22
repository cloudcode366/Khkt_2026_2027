import { createPortal } from 'react-dom';
import { toCsv } from '../lib/accounts';
import { Button, Card } from './ui';

export interface Credential {
  fullName: string;
  username: string;
  tempPassword: string;
}

const APP_NAME = 'Học tập thích ứng';

/** Địa chỉ app học sinh in trên phiếu (VITE_STUDENT_APP_URL). Trống → bỏ dòng đó. */
const STUDENT_APP_URL: string = import.meta.env.VITE_STUDENT_APP_URL ?? '';

function downloadCsv(fileName: string, rows: Credential[], classLabel?: string) {
  const header = ['Họ và tên', 'Tên đăng nhập', 'Mật khẩu tạm', ...(classLabel ? ['Lớp'] : [])];
  const body = rows.map((r) => [r.fullName, r.username, r.tempPassword, ...(classLabel ? [classLabel] : [])]);
  const blob = new Blob([toCsv(header, body)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Bảng tên đăng nhập + mật khẩu tạm vừa tạo / vừa cấp lại. Mật khẩu chỉ hiện một lần (server không lưu dạng rõ):
 * có nút In phiếu (mỗi người một phiếu cắt được) và Tải CSV.
 */
export function CredentialsPanel({
  title,
  accounts,
  classLabel,
  audience = 'học sinh',
  onClose,
}: {
  title: string;
  accounts: Credential[];
  /** Tên lớp in trên phiếu / CSV (nếu có). */
  classLabel?: string;
  audience?: string;
  onClose: () => void;
}) {
  const fileName = `tai-khoan${classLabel ? `-lop-${classLabel.replace(/[^\p{L}\p{N}]+/gu, '')}` : ''}.csv`;
  return (
    <Card className="border-l-4 border-amber-400">
      <div className="mb-3 flex flex-wrap items-start gap-3">
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-amber-900">
            ⚠️ Mật khẩu tạm <strong>chỉ hiện một lần</strong>. Hãy in phiếu hoặc tải CSV trước khi đóng. Quên thì cấp
            lại mật khẩu mới. {audience[0].toUpperCase() + audience.slice(1)} phải đổi mật khẩu ở lần đăng nhập đầu.
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <Button onClick={() => window.print()}>In phiếu</Button>
          <Button variant="secondary" onClick={() => downloadCsv(fileName, accounts, classLabel)}>
            Tải CSV
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2">Họ và tên</th>
            <th className="px-3 py-2">Tên đăng nhập</th>
            <th className="px-3 py-2">Mật khẩu tạm</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {accounts.map((a) => (
            <tr key={a.username}>
              <td className="px-3 py-2">{a.fullName}</td>
              <td className="px-3 py-2 font-mono">{a.username}</td>
              <td className="px-3 py-2 font-mono">{a.tempPassword}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {createPortal(
        // Địa chỉ app học sinh chỉ in trên phiếu của học sinh (giáo viên dùng bản web).
        <PrintSlips accounts={accounts} classLabel={classLabel} showAppUrl={audience === 'học sinh'} />,
        document.body,
      )}
    </Card>
  );
}

/** Phiếu in (chỉ hiện khi in, xem index.css `.print-slips`). */
function PrintSlips({
  accounts,
  classLabel,
  showAppUrl,
}: {
  accounts: Credential[];
  classLabel?: string;
  showAppUrl: boolean;
}) {
  return (
    <div className="print-slips">
      {accounts.map((a) => (
        <div key={a.username} className="print-slip">
          <div className="print-slip-title">{APP_NAME}</div>
          {showAppUrl && STUDENT_APP_URL && <div>Địa chỉ: {STUDENT_APP_URL}</div>}
          <div>
            Họ và tên: <strong>{a.fullName}</strong>
            {classLabel ? ` · Lớp ${classLabel}` : ''}
          </div>
          <div>
            Tên đăng nhập: <span className="print-slip-code">{a.username}</span>
          </div>
          <div>
            Mật khẩu: <span className="print-slip-code">{a.tempPassword}</span>
          </div>
          <div className="print-slip-note">Đăng nhập lần đầu sẽ được yêu cầu đổi mật khẩu.</div>
        </div>
      ))}
    </div>
  );
}

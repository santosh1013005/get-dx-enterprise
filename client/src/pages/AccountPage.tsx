import { useState, type FormEvent } from 'react';
import { apiSend } from '../lib/api';
import { ROLE_LABELS, useAuth } from '../lib/auth';
import { useMeta } from '../lib/meta';
import { Card, PageHeader } from '../components/ui';

const INPUT = 'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100';

export default function AccountPage() {
  const { user } = useAuth();
  const { meta } = useMeta();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  const team = meta?.teams.find((t) => t.id === user.teamId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (next !== confirm) return setStatus({ ok: false, text: 'New passwords do not match' });
    setBusy(true);
    try {
      await apiSend('POST', '/auth/password', { currentPassword: current, newPassword: next });
      setStatus({ ok: true, text: 'Password updated. Other sessions have been signed out.' });
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (err) {
      setStatus({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Account" subtitle="Your profile and sign-in settings" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Profile">
          <dl className="grid grid-cols-3 gap-y-3 text-sm">
            <dt className="text-slate-500">Name</dt>
            <dd className="col-span-2 font-medium">{user.name}</dd>
            <dt className="text-slate-500">Email</dt>
            <dd className="col-span-2">{user.email}</dd>
            <dt className="text-slate-500">Role</dt>
            <dd className="col-span-2">{ROLE_LABELS[user.role]}</dd>
            {user.role === 'team_viewer' && (
              <>
                <dt className="text-slate-500">Team</dt>
                <dd className="col-span-2">{team?.name ?? `#${user.teamId}`}</dd>
              </>
            )}
          </dl>
        </Card>
        <Card title="Change password" subtitle="At least 12 characters">
          <form onSubmit={submit} className="space-y-3">
            <input type="password" required autoComplete="current-password" placeholder="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} className={INPUT} />
            <input type="password" required minLength={12} autoComplete="new-password" placeholder="New password" value={next} onChange={(e) => setNext(e.target.value)} className={INPUT} />
            <input type="password" required minLength={12} autoComplete="new-password" placeholder="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={INPUT} />
            {status && <p className={status.ok ? 'text-xs text-emerald-700' : 'text-xs text-rose-700'}>{status.text}</p>}
            <button type="submit" disabled={busy} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60">
              Update password
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}

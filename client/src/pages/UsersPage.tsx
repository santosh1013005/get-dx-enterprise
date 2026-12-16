import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { apiGet, apiSend, type AuthUser, type Role } from '../lib/api';
import { ROLE_LABELS, useAuth } from '../lib/auth';
import { useMeta } from '../lib/meta';
import { Card, ErrorState, Loading, PageHeader } from '../components/ui';

const INPUT = 'rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100';
const ROLES = Object.keys(ROLE_LABELS) as Role[];

export default function UsersPage() {
  const { user: me } = useAuth();
  const { meta } = useMeta();
  const [users, setUsers] = useState<AuthUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState({ email: '', name: '', password: '', role: 'org_viewer' as Role, teamId: '' });

  const load = useCallback(() => {
    apiGet<AuthUser[]>('/users').then(setUsers, (err: Error) => setError(err.message));
  }, []);
  useEffect(load, [load]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      setNotice({ ok: true, text: success });
      load();
      return true;
    } catch (err) {
      setNotice({ ok: false, text: (err as Error).message });
      return false;
    }
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const body = { ...form, teamId: form.role === 'team_viewer' ? Number(form.teamId) : null };
    if (await run(() => apiSend('POST', '/users', body), `Created ${form.email}`)) {
      setForm({ email: '', name: '', password: '', role: 'org_viewer', teamId: '' });
    }
  };

  const update = (u: AuthUser, patch: Partial<{ role: Role; teamId: number | null; disabled: boolean; password: string }>) =>
    run(() => apiSend('PATCH', `/users/${u.id}`, patch), `Updated ${u.email}`);

  const changeRole = (u: AuthUser, role: Role) => {
    if (role === 'team_viewer') {
      const teamId = u.teamId ?? meta?.teams[0]?.id ?? null;
      return update(u, { role, teamId });
    }
    return update(u, { role });
  };

  const resetPassword = (u: AuthUser) => {
    const password = window.prompt(`New password for ${u.email} (min 12 characters)`);
    if (password) update(u, { password });
  };

  const remove = (u: AuthUser) => {
    if (window.confirm(`Delete ${u.email}? This cannot be undone.`)) run(() => apiSend('DELETE', `/users/${u.id}`), `Deleted ${u.email}`);
  };

  if (error) return <ErrorState message={error} />;
  if (!users || !meta) return <Loading />;

  const teamSelect = (value: number | string | null, onChange: (id: number) => void, disabled = false) => (
    <select aria-label="Team" value={value ?? ''} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className={INPUT}>
      <option value="" disabled>
        Select team
      </option>
      {meta.teams.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name}
        </option>
      ))}
    </select>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Users" subtitle={`${users.length} users · changing role, team, status or password signs the user out`} />
      {notice && <p className={notice.ok ? 'text-sm text-emerald-700' : 'text-sm text-rose-700'}>{notice.text}</p>}

      <Card title="Add user">
        <form onSubmit={create} className="flex flex-wrap items-end gap-3">
          <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={INPUT} />
          <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT} />
          <input required type="password" minLength={12} autoComplete="new-password" placeholder="Initial password (12+ chars)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={INPUT} />
          <select aria-label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })} className={INPUT}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          {form.role === 'team_viewer' && teamSelect(form.teamId, (id) => setForm({ ...form, teamId: String(id) }))}
          <button type="submit" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700">
            Add user
          </button>
        </form>
      </Card>

      <Card bodyClassName="p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-100 text-left text-xs text-slate-500">
            <tr>
              <th className="px-5 py-3 font-medium">User</th>
              <th className="px-3 py-3 font-medium">Role</th>
              <th className="px-3 py-3 font-medium">Team</th>
              <th className="px-3 py-3 font-medium">Last sign-in</th>
              <th className="px-3 py-3 font-medium">Status</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => {
              const self = u.id === me?.id;
              return (
                <tr key={u.id} className={u.disabled ? 'text-slate-400' : undefined}>
                  <td className="px-5 py-2.5">
                    <div className="font-medium">
                      {u.name} {self && <span className="text-xs text-slate-400">(you)</span>}
                    </div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <select aria-label={`Role for ${u.email}`} value={u.role} disabled={self} onChange={(e) => changeRole(u, e.target.value as Role)} className={INPUT}>
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2.5">{u.role === 'team_viewer' ? teamSelect(u.teamId, (id) => update(u, { teamId: id })) : <span className="text-xs text-slate-400">All teams</span>}</td>
                  <td className="px-3 py-2.5 text-xs">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}</td>
                  <td className="px-3 py-2.5">
                    <button type="button" disabled={self} onClick={() => update(u, { disabled: !u.disabled })} className="text-xs font-medium text-indigo-600 hover:underline disabled:text-slate-300 disabled:no-underline">
                      {u.disabled ? 'Disabled · enable' : 'Active · disable'}
                    </button>
                  </td>
                  <td className="space-x-3 whitespace-nowrap px-5 py-2.5 text-right">
                    <button type="button" onClick={() => resetPassword(u)} className="text-xs font-medium text-slate-600 hover:underline">
                      Reset password
                    </button>
                    <button type="button" aria-label={`Delete ${u.email}`} disabled={self} onClick={() => remove(u)} className="text-rose-500 hover:text-rose-700 disabled:text-slate-300">
                      <Trash2 className="inline h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

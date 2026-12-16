import clsx from 'clsx';
import { useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Bot, FileDown, Gauge, GitPullRequest, LayoutDashboard, LogOut, Rocket, Search, Settings, ShieldCheck, SquareKanban, Users } from 'lucide-react';
import { ROLE_LABELS, useAuth } from '../lib/auth';
import { useMeta } from '../lib/meta';
import { useFilters, WEEK_OPTIONS } from '../lib/filters';
import { weekEndLabel } from '../lib/format';
import { Segmented } from './ui';

const NAV = [
  {
    section: 'Dashboards',
    items: [
      { to: '/dashboard/org', label: 'Organization', icon: LayoutDashboard },
      { to: '/dashboard/dora', label: 'DORA metrics', icon: Rocket },
      { to: '/dashboard/dxi', label: 'Developer experience', icon: Gauge },
      { to: '/dashboard/ai', label: 'AI impact', icon: Bot },
    ],
  },
  {
    section: 'Data sources',
    items: [
      { to: '/dashboard/git', label: 'Git metrics', icon: GitPullRequest },
      { to: '/dashboard/jira', label: 'Jira metrics', icon: SquareKanban },
    ],
  },
  {
    section: 'Organization',
    items: [{ to: '/teams', label: 'Teams', icon: Users }],
  },
  {
    section: 'Reports',
    items: [{ to: '/reports', label: 'Reports', icon: FileDown }],
  },
];

const ADMIN_NAV = { section: 'Administration', items: [{ to: '/admin/users', label: 'Users', icon: ShieldCheck }] };

const TITLES: Record<string, string> = {
  '/dashboard/org': 'Organization',
  '/dashboard/dora': 'DORA metrics',
  '/dashboard/dxi': 'Developer experience',
  '/dashboard/ai': 'AI impact',
  '/dashboard/git': 'Git metrics',
  '/dashboard/jira': 'Jira metrics',
  '/teams': 'Teams',
  '/reports': 'Reports',
  '/account': 'Account',
  '/admin/users': 'Users',
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

function Sidebar() {
  const { search } = useLocation();
  const { user, enabled, logout } = useAuth();
  const keep = new URLSearchParams(search);
  keep.delete('snapshot');
  const qs = keep.toString() ? `?${keep.toString()}` : '';
  const nav = enabled && user?.role === 'admin' ? [...NAV, ADMIN_NAV] : NAV;

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
      <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white">DX</div>
        <div className="leading-tight">
          <div className="text-sm font-semibold">Engineering Org</div>
          <div className="text-[11px] text-slate-500">Enterprise workspace</div>
        </div>
      </div>
      <div className="px-3 pt-3">
        <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-400">
          <Search className="h-3.5 w-3.5" /> Search
        </div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {nav.map((group) => (
          <div key={group.section}>
            <div className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{group.section}</div>
            <ul className="space-y-0.5">
              {group.items.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavLink
                    to={{ pathname: to, search: qs }}
                    className={({ isActive }) =>
                      clsx(
                        'flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition',
                        isActive ? 'bg-indigo-50 font-medium text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                      )
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="flex items-center gap-2.5 border-t border-slate-200 px-4 py-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">{user ? initials(user.name) : ''}</div>
        <div className="min-w-0 flex-1 text-xs">
          <div className="truncate font-medium text-slate-800" title={user?.email}>
            {user?.name}
          </div>
          <div className="text-slate-500">{!enabled ? 'Sign-in disabled' : user ? ROLE_LABELS[user.role] : ''}</div>
        </div>
        {enabled && (
          <>
            <NavLink to="/account" aria-label="Account settings" className="text-slate-400 hover:text-slate-700">
              <Settings className="h-4 w-4" />
            </NavLink>
            <button type="button" onClick={logout} aria-label="Sign out" title="Sign out" className="text-slate-400 hover:text-slate-700">
              <LogOut className="h-4 w-4" />
            </button>
          </>
        )}
      </div>
    </aside>
  );
}

function TopBar() {
  const { pathname } = useLocation();
  const { meta } = useMeta();
  const { user } = useAuth();
  const { weeks, team, setWeeks, setTeam } = useFilters();
  const isDashboard = pathname.startsWith('/dashboard');
  const isReports = pathname === '/reports';
  const hasTeamFilter = isDashboard || isReports;
  const showWeeks = pathname !== '/dashboard/dxi' && pathname !== '/account' && !pathname.startsWith('/admin');
  const title = TITLES[pathname] ?? (pathname.startsWith('/teams/') ? 'Team' : '');
  const section = isDashboard ? 'Dashboards' : isReports ? 'Reports' : pathname.startsWith('/admin') ? 'Administration' : pathname === '/account' ? 'Settings' : 'Organization';
  const pinnedTeam = user?.role === 'team_viewer' ? meta?.teams[0] : undefined;

  useEffect(() => {
    if (pinnedTeam && team != null && team !== pinnedTeam.id) setTeam(null);
  }, [pinnedTeam, team, setTeam]);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-slate-400">{section}</span>
        <span className="text-slate-300">/</span>
        <span className="font-medium text-slate-800">{title}</span>
      </div>
      <div className="flex items-center gap-3">
        {meta?.source && (
          <span
            title={meta.source.syncedAt ? `Last synced ${new Date(meta.source.syncedAt).toLocaleString()}` : 'Generated sample data'}
            className={`hidden rounded-full px-2 py-0.5 text-[11px] font-medium lg:inline ${
              meta.source.kind === 'devlake' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
            }`}
          >
            {meta.source.kind === 'devlake' ? 'DevLake' : 'Sample data'}
          </span>
        )}
        {meta?.weeks.last && (
          <span className="hidden text-xs text-slate-400 lg:inline">Data through {weekEndLabel(meta.weeks.last)}</span>
        )}
        {hasTeamFilter && pinnedTeam && (
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700">{pinnedTeam.name}</span>
        )}
        {hasTeamFilter && meta && !pinnedTeam && (
          <select
            aria-label="Team"
            value={team ?? ''}
            onChange={(e) => setTeam(e.target.value ? Number(e.target.value) : null)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All teams</option>
            {meta.groups.map((g) => (
              <optgroup key={g} label={g}>
                {meta.teams
                  .filter((t) => t.group === g)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        )}
        {showWeeks && (
          <Segmented
            label="Time range"
            value={weeks}
            onChange={setWeeks}
            options={WEEK_OPTIONS.map((w) => ({ value: w as number, label: `${w}w` }))}
          />
        )}
      </div>
    </header>
  );
}

export function Layout() {
  return (
    <div className="flex h-full">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1400px] px-6 py-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

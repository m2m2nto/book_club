import type { PropsWithChildren } from 'react';
import { LogOut } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';

import type { CurrentUser } from '../hooks/use-auth';
import { cn } from '../lib/utils';

type AppShellProps = PropsWithChildren & {
  currentUser?: CurrentUser | null;
  onLogout?: () => void;
};

export const AppShell = ({
  children,
  currentUser = null,
  onLogout,
}: AppShellProps) => {
  const navigation = [
    { to: '/', label: 'Home' },
    { to: '/books', label: 'Books' },
    ...(currentUser?.role === 'admin'
      ? [{ to: '/manage', label: 'Manage' }]
      : []),
  ];

  return (
    <div className="app-shell">
      <header className="mb-8 border-b border-[color:var(--color-border-soft)] pb-3">
        <div className="flex items-center justify-between gap-3">
          <Link className="font-editorial text-xl font-semibold" to="/">
            Book Club
          </Link>
          {currentUser ? (
            <button
              className="inline-flex min-h-11 items-center gap-2 text-sm text-[color:var(--color-text-secondary)] hover:text-[color:var(--color-text-primary)]"
              onClick={onLogout}
              type="button"
            >
              <LogOut aria-hidden className="h-4 w-4" />
              Log out
            </button>
          ) : null}
        </div>
        <nav aria-label="Main" className="mt-1 flex gap-1">
          {navigation.map(({ to, label }) => (
            <NavLink
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center rounded-[var(--radius-pill)] px-4 text-sm font-semibold',
                  isActive
                    ? 'bg-[color:var(--color-accent-primary-soft)] text-[color:var(--color-text-accent)]'
                    : 'text-[color:var(--color-text-secondary)] hover:text-[color:var(--color-text-primary)]',
                )
              }
              key={to}
              to={to}
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main>{children}</main>
    </div>
  );
};

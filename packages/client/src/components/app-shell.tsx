import type { PropsWithChildren } from 'react';
import { House, LibraryBig, LogOut, Settings2, UserRound } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';

import type { CurrentUser } from '../hooks/use-auth';
import { t } from '../lib/i18n';

type AppShellProps = PropsWithChildren & {
  currentUser?: CurrentUser | null;
  onLogout?: () => void;
};

const accountActionClass =
  'inline-flex min-h-11 items-center gap-2 text-[color:var(--color-text-secondary)] hover:text-[color:var(--color-text-primary)]';

export const AppShell = ({
  children,
  currentUser = null,
  onLogout,
}: AppShellProps) => {
  const navigation = [
    { to: '/', label: t('Home'), Icon: House },
    { to: '/books', label: t('Books'), Icon: LibraryBig },
    ...(currentUser?.role === 'admin'
      ? [{ to: '/manage', label: t('Manage'), Icon: Settings2 }]
      : []),
  ];

  return (
    <div className="app-shell">
      <header className="flex min-h-16 items-center gap-6 sm:min-h-20">
        <Link className="mr-auto text-xl font-extrabold" to="/">
          Book Club
        </Link>
        <nav aria-label={t('Main')} className="menu">
          {navigation.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to}>
              <Icon aria-hidden className="h-5 w-5" />
              {label}
            </NavLink>
          ))}
        </nav>
        {currentUser ? (
          <Link className={accountActionClass} to="/settings">
            <UserRound aria-hidden className="h-4 w-4" />
            {t('Settings')}
          </Link>
        ) : null}
        {currentUser ? (
          <button
            className={accountActionClass}
            onClick={onLogout}
            type="button"
          >
            <LogOut aria-hidden className="h-4 w-4" />
            {t('Log out')}
          </button>
        ) : null}
      </header>
      <main>{children}</main>
    </div>
  );
};

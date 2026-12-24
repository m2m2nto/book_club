import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useToast } from '../components/ui/toast-provider';
import { useAuth } from '../hooks/use-auth';
import { apiFetch } from '../lib/api';
import { getLanguage, t } from '../lib/i18n';

type AdminUser = {
  id: number;
  email: string;
  name: string;
  avatarUrl: string | null;
  hasPassword: boolean;
  role: 'admin' | 'user';
  active: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type AuthLinkResponse = {
  success: boolean;
  expiresAt: string;
  deliveryMode: 'smtp' | 'dev-log' | 'manual';
  resetUrl: string | null;
};

const usersQueryKey = ['admin', 'users'] as const;

export const AdminUsersPage = () => {
  const authQuery = useAuth();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [form, setForm] = useState({
    email: '',
    name: '',
    role: 'user' as 'admin' | 'user',
  });

  const [authLink, setAuthLink] = useState<AuthLinkResponse | null>(null);

  const usersQuery = useQuery({
    queryKey: usersQueryKey,
    queryFn: () => apiFetch<AdminUser[]>('/api/users'),
    enabled: authQuery.data?.role === 'admin',
  });

  const refreshUsers = async () => {
    await queryClient.invalidateQueries({ queryKey: usersQueryKey });
  };

  const createUserMutation = useMutation({
    mutationFn: () =>
      apiFetch<AdminUser>('/api/users', {
        method: 'POST',
        body: JSON.stringify(form),
      }),
    onSuccess: async (createdUser) => {
      setForm({ email: '', name: '', role: 'user' });
      showToast({
        title: t('Created {email}.', { email: createdUser.email }),
        description: t('Send them an invite link so they can set a password.'),
        variant: 'success',
      });
      await refreshUsers();
    },
  });

  const patchUserMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: Record<string, unknown>;
    }) =>
      apiFetch<AdminUser>(`/api/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: refreshUsers,
  });

  const reactivateUserMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch<AdminUser>(`/api/users/${id}/reactivate`, { method: 'POST' }),
    onSuccess: refreshUsers,
  });

  const deleteUserMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch<{ success: boolean }>(`/api/users/${id}`, { method: 'DELETE' }),
    onSuccess: refreshUsers,
  });

  const sendInviteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch<AuthLinkResponse>(`/api/users/${id}/send-invite`, {
        method: 'POST',
      }),
    onSuccess: async (result) => {
      setAuthLink(result);
      showToast({
        title: result.resetUrl
          ? t('Invite link ready.')
          : t('Invite link sent.'),
        description: result.resetUrl
          ? t('Copy the link shown above the member list and share it.')
          : t(
              'The user can now open the link from their email to set a password.',
            ),
        variant: 'success',
      });
      await refreshUsers();
    },
  });

  const sendPasswordResetMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch<AuthLinkResponse>(`/api/users/${id}/send-password-reset`, {
        method: 'POST',
      }),
    onSuccess: async (result) => {
      setAuthLink(result);
      showToast({
        title: result.resetUrl
          ? t('Password reset link ready.')
          : t('Password reset sent.'),
        description: result.resetUrl
          ? t('Copy the link shown above the member list and share it.')
          : t('The user can now open the reset link from their email.'),
        variant: 'success',
      });
      await refreshUsers();
    },
  });

  if (authQuery.data?.role !== 'admin') {
    return (
      <div className="surface-base px-6 py-8 text-sm text-[color:var(--color-text-secondary)]">
        {t('Admin access is required to manage users.')}
      </div>
    );
  }

  return (
    <div className="page-stack">
      <h1 className="field field--sky page-title">{t('Members')}</h1>

      <section className="space-y-8">
        <form
          className="surface-base space-y-5 p-6"
          onSubmit={(event) => {
            event.preventDefault();
            createUserMutation.mutate(undefined, {
              onError: (error) => {
                showToast({
                  title: t('Could not add the user.'),
                  description:
                    error instanceof Error
                      ? error.message
                      : t('Please try again.'),
                  variant: 'error',
                });
              },
            });
          }}
        >
          <div>
            <h2 className="text-lg font-bold">{t('Invite someone')}</h2>
            <p className="mt-1 text-sm">
              {t(
                'Add them here, then send an invite link so they can set a password.',
              )}
            </p>
          </div>

          <label className="field-shell">
            {t('Name')}
            <input
              className="field-input"
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
            />
          </label>

          <label className="field-shell">
            {t('Email')}
            <input
              className="field-input"
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  email: event.target.value,
                }))
              }
            />
          </label>

          <label className="field-shell">
            {t('Role')}
            <select
              className="field-input"
              value={form.role}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  role: event.target.value === 'admin' ? 'admin' : 'user',
                }))
              }
            >
              <option value="user">{t('Member')}</option>
              <option value="admin">{t('Organizer')}</option>
            </select>
          </label>

          <button
            className="pressable w-full rounded-[var(--radius-pill)] border border-[color:var(--color-accent-primary)] bg-[color:var(--color-accent-primary)] px-4 py-3 text-sm font-semibold text-[color:var(--color-text-inverse)] hover:bg-[color:var(--color-accent-primary-hover)]"
            type="submit"
          >
            {createUserMutation.isPending ? t('Saving...') : t('Add member')}
          </button>
        </form>

        <section className="surface-base p-6">
          <h2 className="mb-3 text-lg font-bold">{t('Current members')}</h2>

          {authLink?.resetUrl ? (
            <div className="surface-tint mb-5 px-4 py-4 text-sm" role="status">
              <p className="text-[color:var(--color-text-secondary)]">
                {t(
                  'Share this link privately. It works once and expires on {date}.',
                  {
                    date: new Date(authLink.expiresAt).toLocaleString(
                      getLanguage() === 'fr' ? 'fr-FR' : undefined,
                    ),
                  },
                )}
              </p>
              <p className="mt-2 select-all break-all font-medium text-[color:var(--color-text-primary)]">
                {authLink.resetUrl}
              </p>
            </div>
          ) : null}

          <ul className="divide-y divide-[color:var(--color-border-soft)]">
            {usersQuery.data?.map((user) => {
              const isDeleted = Boolean(user.deletedAt);
              return (
                <li className="space-y-3 py-4" key={user.id}>
                  <div>
                    <p className="font-semibold text-[color:var(--color-text-primary)]">
                      {user.name}
                    </p>
                    <p className="mt-1 text-xs text-[color:var(--color-text-muted)]">
                      {user.email}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {user.role === 'admin' ? (
                      <span className="tag">{t('Organizer')}</span>
                    ) : null}
                    <span
                      className={
                        user.hasPassword
                          ? 'rounded-full border border-[rgba(15,118,110,0.16)] bg-[color:var(--color-success-soft)] px-3 py-1 text-sm font-semibold text-[color:var(--color-success-base)]'
                          : 'rounded-full border border-[color:var(--color-border-soft)] bg-[color:var(--color-canvas-subtle)] px-3 py-1 text-sm font-semibold text-[color:var(--color-text-secondary)]'
                      }
                    >
                      {user.hasPassword ? t('Password set') : t('Pending')}
                    </span>
                    <span
                      className={
                        isDeleted
                          ? 'rounded-full border border-[rgba(180,35,24,0.18)] bg-[color:var(--color-error-soft)] px-3 py-1 text-sm font-semibold text-[color:var(--color-error-base)]'
                          : user.active
                            ? 'rounded-full border border-[rgba(15,118,110,0.16)] bg-[color:var(--color-success-soft)] px-3 py-1 text-sm font-semibold text-[color:var(--color-success-base)]'
                            : 'rounded-full border border-[color:var(--color-border-soft)] bg-[color:var(--color-canvas-subtle)] px-3 py-1 text-sm font-semibold text-[color:var(--color-text-secondary)]'
                      }
                    >
                      {isDeleted
                        ? t('Removed')
                        : user.active
                          ? t('Active')
                          : t('Inactive')}
                    </span>
                  </div>
                  <div>
                    <div className="flex flex-wrap gap-2">
                      {!isDeleted ? (
                        <>
                          <button
                            className="pressable rounded-[var(--radius-pill)] border border-[color:var(--color-border-strong)] bg-white px-3 py-2 text-sm font-semibold text-[color:var(--color-text-secondary)] hover:bg-[color:var(--color-canvas-subtle)]"
                            onClick={() =>
                              sendInviteMutation.mutate(user.id, {
                                onError: (error) => {
                                  showToast({
                                    title: t('Could not send the invite.'),
                                    description:
                                      error instanceof Error
                                        ? error.message
                                        : t('Please try again.'),
                                    variant: 'error',
                                  });
                                },
                              })
                            }
                            type="button"
                          >
                            {t('Send invite')}
                          </button>
                          <button
                            className="pressable rounded-[var(--radius-pill)] border border-[color:var(--color-border-strong)] bg-white px-3 py-2 text-sm font-semibold text-[color:var(--color-text-secondary)] hover:bg-[color:var(--color-canvas-subtle)]"
                            onClick={() =>
                              sendPasswordResetMutation.mutate(user.id, {
                                onError: (error) => {
                                  showToast({
                                    title: t('Could not send the reset link.'),
                                    description:
                                      error instanceof Error
                                        ? error.message
                                        : t('Please try again.'),
                                    variant: 'error',
                                  });
                                },
                              })
                            }
                            type="button"
                          >
                            {t('Reset password')}
                          </button>
                          <button
                            className="pressable rounded-[var(--radius-pill)] border border-[color:var(--color-border-strong)] bg-white px-3 py-2 text-sm font-semibold text-[color:var(--color-text-secondary)] hover:bg-[color:var(--color-canvas-subtle)]"
                            onClick={() =>
                              patchUserMutation.mutate({
                                id: user.id,
                                payload: { active: !user.active },
                              })
                            }
                            type="button"
                          >
                            {user.active ? t('Deactivate') : t('Activate')}
                          </button>
                        </>
                      ) : null}
                      {isDeleted ? (
                        <button
                          className="pressable rounded-[var(--radius-pill)] border border-[rgba(15,118,110,0.16)] bg-[color:var(--color-success-soft)] px-3 py-2 text-sm font-semibold text-[color:var(--color-success-base)]"
                          onClick={() => reactivateUserMutation.mutate(user.id)}
                          type="button"
                        >
                          {t('Reactivate')}
                        </button>
                      ) : (
                        <button
                          className="pressable rounded-[var(--radius-pill)] border border-[rgba(180,35,24,0.18)] bg-[color:var(--color-error-soft)] px-3 py-2 text-sm font-semibold text-[color:var(--color-error-base)]"
                          onClick={() => {
                            if (
                              window.confirm(
                                t('Remove {name}?', { name: user.name }),
                              )
                            ) {
                              deleteUserMutation.mutate(user.id);
                            }
                          }}
                          type="button"
                        >
                          {t('Remove')}
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </section>
    </div>
  );
};

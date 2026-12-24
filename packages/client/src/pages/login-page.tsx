import { Mail, LogIn } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { Button } from '../components/ui/button';
import { useToast } from '../components/ui/toast-provider';
import { authQueryKey, useAuth } from '../hooks/use-auth';
import { apiFetch } from '../lib/api';
import { t, translateServerMessage } from '../lib/i18n';

export const LoginPage = () => {
  const authQuery = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [forgotEmail, setForgotEmail] = useState('');
  const nextPath = useMemo(
    () => searchParams.get('next') ?? '/',
    [searchParams],
  );

  useEffect(() => {
    if (searchParams.get('reset') === 'success') {
      showToast({
        title: t('Password updated.'),
        description: t('Sign in with your new password.'),
        variant: 'success',
      });
    }
  }, [searchParams, showToast]);

  const loginMutation = useMutation({
    mutationFn: async () =>
      apiFetch<{ success: boolean; user: unknown }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(loginForm),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: authQueryKey });
      navigate(nextPath, { replace: true });
    },
  });

  const forgotPasswordMutation = useMutation({
    mutationFn: async () =>
      apiFetch<{ success: boolean; message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      }),
    onSuccess: (result) => {
      showToast({
        title: t('Reset email requested.'),
        description: translateServerMessage(result.message),
        variant: 'success',
      });
      setMode('login');
    },
  });

  if (authQuery.data) {
    return <Navigate to={nextPath} replace />;
  }

  return (
    <div className="app-shell max-w-md">
      <div className="space-y-6 sm:pt-8">
        <h1 className="field field--pink page-title">
          {mode === 'login' ? 'Book Club' : t('Forgot your password?')}
        </h1>
        {mode === 'forgot' ? (
          <p>{t('We will email you a link to set a new one.')}</p>
        ) : null}
        {mode === 'login' ? (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              loginMutation.mutate(undefined, {
                onError: (error) => {
                  showToast({
                    title: t('Could not sign you in.'),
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
            <label className="field-shell">
              {t('Email')}
              <input
                className="field-input"
                type="email"
                autoComplete="email"
                required
                value={loginForm.email}
                onChange={(event) =>
                  setLoginForm((current) => ({
                    ...current,
                    email: event.target.value,
                  }))
                }
              />
            </label>

            <label className="field-shell">
              {t('Password')}
              <input
                className="field-input"
                type="password"
                autoComplete="current-password"
                required
                value={loginForm.password}
                onChange={(event) =>
                  setLoginForm((current) => ({
                    ...current,
                    password: event.target.value,
                  }))
                }
              />
            </label>

            <Button
              className="w-full justify-center gap-2 py-3 text-sm"
              type="submit"
            >
              <LogIn className="h-4 w-4" />
              {loginMutation.isPending ? t('Signing in…') : t('Sign in')}
            </Button>

            <Button
              className="w-full justify-center"
              onClick={() => setMode('forgot')}
              type="button"
              variant="ghost"
            >
              {t('Forgot your password?')}
            </Button>
          </form>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              forgotPasswordMutation.mutate(undefined, {
                onError: (error) => {
                  showToast({
                    title: t('Could not request the reset link.'),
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
            <label className="field-shell">
              {t('Email')}
              <input
                className="field-input"
                type="email"
                autoComplete="email"
                required
                value={forgotEmail}
                onChange={(event) => setForgotEmail(event.target.value)}
              />
            </label>

            <Button
              className="w-full justify-center gap-2 py-3 text-sm"
              type="submit"
            >
              <Mail className="h-4 w-4" />
              {forgotPasswordMutation.isPending
                ? t('Sending reset link…')
                : t('Send reset link')}
            </Button>

            <Button
              className="w-full justify-center"
              onClick={() => setMode('login')}
              type="button"
              variant="ghost"
            >
              {t('Back to sign in')}
            </Button>
          </form>
        )}

        <p className="text-sm">
          {t('New here? Ask your organizer for an invite link.')}
        </p>
      </div>
    </div>
  );
};

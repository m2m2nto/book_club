import { translateServerMessage } from './i18n';
export class ApiError extends Error {
  status: number;
  code: string | undefined;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let csrfTokenPromise: Promise<string> | null = null;

const isMutationMethod = (method?: string) => {
  const normalizedMethod = method?.toUpperCase() ?? 'GET';
  return !['GET', 'HEAD', 'OPTIONS'].includes(normalizedMethod);
};

const getCsrfToken = async () => {
  if (!csrfTokenPromise) {
    csrfTokenPromise = fetch('/auth/csrf')
      .then(async (response) => {
        const payload = (await response.json()) as {
          data: { csrfToken: string } | null;
          error: null | { code: string; message: string };
        };

        if (!response.ok || !payload.data?.csrfToken) {
          throw new ApiError(
            translateServerMessage(
              payload.error?.message ?? 'Failed to fetch CSRF token.',
            ),
            response.status,
            payload.error?.code,
          );
        }

        return payload.data.csrfToken;
      })
      .catch((error) => {
        csrfTokenPromise = null;
        throw error;
      });
  }

  return csrfTokenPromise;
};

export const apiFetch = async <T>(
  input: string,
  init?: RequestInit,
): Promise<T> => {
  try {
    return await sendRequest<T>(input, init);
  } catch (error) {
    // Signing in or out starts a new session, which makes the saved token stale.
    if (error instanceof ApiError && error.code === 'CSRF_TOKEN_INVALID') {
      csrfTokenPromise = null;
      return sendRequest<T>(input, init);
    }

    throw error;
  }
};

const sendRequest = async <T>(input: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers ?? {});

  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (isMutationMethod(init?.method)) {
    headers.set('x-csrf-token', await getCsrfToken());
  }

  const response = await fetch(input, {
    ...init,
    headers,
  });

  const payload = (await response.json()) as {
    data: T | null;
    error: null | { code: string; message: string };
  };

  if (!response.ok || payload.error) {
    throw new ApiError(
      translateServerMessage(payload.error?.message ?? 'Request failed.'),
      response.status,
      payload.error?.code,
    );
  }

  return payload.data as T;
};

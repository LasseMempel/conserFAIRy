/**
 * allauth headless API client for conserFAIRy.
 *
 * Session-based auth using the browser client and cookie/CSRF headers.
 * Requests use relative URLs to work through the Vite dev proxy.
 */

const ALLAUTH_API_BASE = '/_allauth/browser/v1';

/** Absolute URL the provider should redirect back to after OAuth. */
export const AUTH_CALLBACK_URL = `${window.location.origin}/auth/callback`;

/**
 * Extract the CSRF token from the csrftoken cookie.
 */
export function getCsrfToken(): string {
  for (const cookie of document.cookie.split(';')) {
    const [name, value] = cookie.trim().split('=');
    if (name === 'csrftoken') return value;
  }
  return '';
}

/**
 * Fetch wrapper that attaches the CSRF token for unsafe methods and always
 * sends cookies, as required for cookie/session-based authentication.
 */
export async function authFetch(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const url = endpoint.startsWith('http')
    ? endpoint
    : `${ALLAUTH_API_BASE}${endpoint}`;

  const headers: HeadersInit = { ...options.headers };
  const method = options.method?.toUpperCase() ?? 'GET';
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      (headers as Record<string, string>)['X-CSRFToken'] = csrfToken;
    }
  }

  return fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });
}

export interface Session {
  user: {
    id: string;
    email: string;
    name?: string;
    avatar?: string;
  } | null;
  isAuthenticated: boolean;
}

/**
 * Fetch the current authentication session from the server.
 */
export async function getSession(): Promise<Session> {
  const response = await authFetch('/auth/session');

  if (response.status === 200) {
    const result = await response.json();
    const userData = result.data?.user ?? null;
    return {
      user: userData
        ? {
            id: userData.id.toString(),
            email: userData.email,
            name: userData.display,
          }
        : null,
      isAuthenticated: result.meta?.is_authenticated ?? false,
    };
  }

  return { user: null, isAuthenticated: false };
}

/**
 * End the current session (logout).
 */
export async function logout(): Promise<void> {
  await authFetch('/auth/session', { method: 'DELETE' });
}

/**
 * Redirect the browser to a social provider's login page.
 *
 * POSTs to the headless redirect endpoint, which responds with a 302 to the
 * provider. Required when HEADLESS_ONLY = True in the Django settings.
 */
export function redirectToProvider(providerId: string, callbackUrl: string): void {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = `${ALLAUTH_API_BASE}/auth/provider/redirect`;
  form.style.display = 'none';

  const fields: Record<string, string> = {
    provider: providerId,
    callback_url: callbackUrl,
    process: 'login',
    csrfmiddlewaretoken: getCsrfToken(),
  };

  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}

/**
 * Complete a pending provider signup (e.g. when a social account is not yet
 * linked to a local user).
 */
export function completeProviderSignup(): Promise<Response> {
  return authFetch('/auth/provider/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
}

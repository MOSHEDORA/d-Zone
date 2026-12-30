export interface User {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  isAnonymous?: boolean;
  tenantId?: string | null;
  providerData?: { providerId?: string | null; email?: string | null; displayName?: string | null }[];
  getIdToken: () => Promise<string>;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

const TOKEN_STORAGE_KEY = 'dzone_jwt_token';
const USER_STORAGE_KEY = 'dzone_auth_user';
const SAVED_ACCOUNTS_STORAGE_KEY = 'dzone_saved_accounts_v1';

export interface SavedAccount {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  token: string;
  lastUsedAt: string;
}

type AuthListener = (user: User | null) => void;
const authListeners = new Set<AuthListener>();

let cachedToken: string | null =
  typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_STORAGE_KEY) : null;
let cachedRawUser: Omit<User, 'getIdToken'> | null = (() => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Omit<User, 'getIdToken'>) : null;
  } catch {
    return null;
  }
})();

export function getSavedAccounts(): SavedAccount[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNTS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as SavedAccount[]) : [];
    const list = Array.isArray(parsed)
      ? parsed.filter((a) => a && a.uid && a.token)
      : [];
    if (cachedToken && cachedRawUser?.uid && !list.some((a) => a.uid === cachedRawUser!.uid)) {
      const migrated: SavedAccount = {
        uid: cachedRawUser.uid,
        email: cachedRawUser.email || '',
        displayName: cachedRawUser.displayName || (cachedRawUser.email || 'Member').split('@')[0],
        emailVerified: cachedRawUser.emailVerified ?? true,
        token: cachedToken,
        lastUsedAt: new Date().toISOString(),
      };
      const next = [migrated, ...list];
      window.localStorage.setItem(SAVED_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
      return next;
    }
    return list;
  } catch {
    return [];
  }
}

function upsertSavedAccount(token: string, rawUser: Omit<User, 'getIdToken'>) {
  if (typeof window === 'undefined' || !rawUser.uid || !token) return;
  const entry: SavedAccount = {
    uid: rawUser.uid,
    email: rawUser.email || '',
    displayName: rawUser.displayName || (rawUser.email || 'Member').split('@')[0],
    emailVerified: rawUser.emailVerified ?? true,
    token,
    lastUsedAt: new Date().toISOString(),
  };
  const next = [entry, ...getSavedAccounts().filter((a) => a.uid !== rawUser.uid)];
  window.localStorage.setItem(SAVED_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
}

export function switchSavedAccount(uid: string): User | null {
  const match = getSavedAccounts().find((a) => a.uid === uid);
  if (!match) return null;
  setSession(match.token, {
    uid: match.uid,
    email: match.email,
    displayName: match.displayName,
    emailVerified: match.emailVerified,
  });
  return auth.currentUser;
}

export function removeSavedAccount(uid: string): SavedAccount[] {
  if (typeof window === 'undefined') return [];
  const next = getSavedAccounts().filter((a) => a.uid !== uid);
  window.localStorage.setItem(SAVED_ACCOUNTS_STORAGE_KEY, JSON.stringify(next));
  if (cachedRawUser?.uid === uid) {
    setSession(null, null);
  }
  return next;
}

function makeUserInstance(raw: Omit<User, 'getIdToken'> | null): User | null {
  if (!raw || !cachedToken) return null;
  const tok = cachedToken;
  return {
    ...raw,
    providerData: [{ providerId: 'password', email: raw.email, displayName: raw.displayName }],
    getIdToken: async () => tok,
  };
}

function setSession(token: string | null, rawUser: Omit<User, 'getIdToken'> | null) {
  cachedToken = token;
  cachedRawUser = rawUser;
  if (typeof window !== 'undefined') {
    if (token && rawUser) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(rawUser));
      upsertSavedAccount(token, rawUser);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(USER_STORAGE_KEY);
    }
  }
  const current = makeUserInstance(rawUser);
  for (const listener of authListeners) {
    listener(current);
  }
}

export const FIREBASE_PROJECT_ID = 'dzone-spring-sql';
export const FIRESTORE_DATABASE_ID = 'postgresql/h2';

export const auth = {
  get currentUser(): User | null {
    return makeUserInstance(cachedRawUser);
  },
};

export const db = {};

export function getAuthToken(): string | null {
  return cachedToken;
}

export function onAuthStateChanged(_authObj: unknown, callback: AuthListener): () => void {
  authListeners.add(callback);
  // Emit current state asynchronously like Firebase Auth
  Promise.resolve().then(() => callback(makeUserInstance(cachedRawUser)));
  return () => {
    authListeners.delete(callback);
  };
}

export async function signInWithEmailPassword(email: string, password: string): Promise<{ user: User }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    user?: { uid: string; email: string; displayName: string; emailVerified?: boolean };
    error?: string;
  };
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Invalid email or password.');
  }
  setSession(data.token, {
    uid: data.user.uid,
    email: data.user.email,
    displayName: data.user.displayName,
    emailVerified: data.user.emailVerified ?? true,
  });
  return { user: auth.currentUser! };
}

export async function registerWithEmailPassword(input: {
  email: string;
  password: string;
  displayName: string;
  accountMode: 'buyer' | 'seller' | 'service_supplier';
}): Promise<{ user: User }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    user?: { uid: string; email: string; displayName: string; emailVerified?: boolean };
    error?: string;
  };
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Unable to register account.');
  }
  setSession(data.token, {
    uid: data.user.uid,
    email: data.user.email,
    displayName: data.user.displayName,
    emailVerified: data.user.emailVerified ?? true,
  });
  return { user: auth.currentUser! };
}

export async function quickSignInWithEmail(email: string, displayName?: string): Promise<{ user: User }> {
  const res = await fetch('/api/auth/quick-signin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, displayName }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    user?: { uid: string; email: string; displayName: string; emailVerified?: boolean };
    error?: string;
  };
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Unable to sign in.');
  }
  setSession(data.token, {
    uid: data.user.uid,
    email: data.user.email,
    displayName: data.user.displayName,
    emailVerified: data.user.emailVerified ?? true,
  });
  return { user: auth.currentUser! };
}

export async function fetchGoogleSignInConfig(): Promise<{
  configured: boolean;
  clientId: string;
}> {
  const viteClientId =
    ((import.meta as { env?: { VITE_GOOGLE_CLIENT_ID?: string } }).env?.VITE_GOOGLE_CLIENT_ID ||
      '').trim();
  if (viteClientId) {
    return { configured: true, clientId: viteClientId };
  }
  try {
    const res = await fetch('/api/auth/google-config', { method: 'GET' });
    if (res.ok) {
      const data = (await res.json()) as { configured?: boolean; clientId?: string };
      if (data.configured && data.clientId) {
        return { configured: true, clientId: data.clientId };
      }
    }
  } catch {
    // ignore
  }
  return { configured: false, clientId: '' };
}

export async function signInWithGmail(input: {
  idToken: string;
}): Promise<{ user: User }> {
  const res = await fetch('/api/auth/gmail', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    user?: { uid: string; email: string; displayName: string; emailVerified?: boolean };
    error?: string;
  };
  if (!res.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Unable to sign in with Gmail.');
  }
  setSession(data.token, {
    uid: data.user.uid,
    email: data.user.email,
    displayName: data.user.displayName,
    emailVerified: data.user.emailVerified ?? true,
  });
  return { user: auth.currentUser! };
}

export async function signOutAccount(): Promise<void> {
  setSession(null, null);
}

export async function requestPasswordReset(email: string): Promise<{
  ok: boolean;
  email: string;
  delivery: 'email' | 'on_screen';
  verificationCode?: string;
  expiresInMinutes: number;
  message: string;
}> {
  const res = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    email?: string;
    delivery?: 'email' | 'on_screen';
    verificationCode?: string;
    expiresInMinutes?: number;
    message?: string;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Unable to generate password reset code.');
  }
  return {
    ok: true,
    email: data.email || email,
    delivery: data.delivery === 'email' ? 'email' : 'on_screen',
    verificationCode: data.verificationCode,
    expiresInMinutes: data.expiresInMinutes ?? 15,
    message: data.message || 'Verification code generated.',
  };
}

export async function confirmPasswordReset(input: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<{ ok: boolean; email: string; message: string }> {
  const res = await fetch('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    email?: string;
    message?: string;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Unable to reset password.');
  }
  return {
    ok: true,
    email: data.email || input.email,
    message: data.message || 'Password updated successfully.',
  };
}

export function formatAuthError(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}

export function handleFirestoreError(
  error: unknown,
  _operationType: OperationType,
  _path: string | null
): never {
  if (error instanceof Error) throw error;
  throw new Error(String(error ?? 'Backend request failed.'));
}

export function isTransientOfflineError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return msg.includes('failed to fetch') || msg.includes('network');
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  requireAuth = true
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (cachedToken) {
    headers['Authorization'] = `Bearer ${cachedToken}`;
  } else if (requireAuth) {
    throw new Error('Please sign in first.');
  }
  const res = await fetch(url, { ...options, headers });
  const rawText = await res.text();
  let parsed: unknown = null;
  if (rawText && rawText.trim().length > 0) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }
  const data = parsed as ({ error?: string } & T) | null;
  if (!res.ok) {
    if (res.status === 401 && cachedToken) {
      // Token expired or invalid
      setSession(null, null);
    }
    throw new Error((data && typeof data === 'object' && data.error) || `Request failed (${res.status})`);
  }
  return data as T;
}

// Shared SSE event hub so components/hooks refresh immediately on SQL updates
type TopicCallback = (topic: string) => void;
const sseListeners = new Set<TopicCallback>();
let sseSource: EventSource | null = null;

function ensureSseConnected() {
  if (typeof window === 'undefined' || sseSource) return;
  try {
    sseSource = new EventSource('/api/events/stream');
    sseSource.addEventListener('sync', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as { topic?: string };
        const topic = parsed.topic || 'all';
        for (const cb of sseListeners) cb(topic);
      } catch {
        for (const cb of sseListeners) cb('all');
      }
    });
    sseSource.onerror = () => {
      if (sseSource) {
        sseSource.close();
        sseSource = null;
      }
      window.setTimeout(() => {
        if (sseListeners.size > 0) ensureSseConnected();
      }, 4000);
    };
  } catch {
    // Fallback to periodic polling if EventSource unavailable
  }
}

export function subscribeRealtimeTopic(
  topics: string[],
  onSync: () => void,
  pollIntervalMs = 12000
): () => void {
  ensureSseConnected();
  const topicSet = new Set(topics);
  const handler: TopicCallback = (incomingTopic) => {
    if (incomingTopic === 'all' || topicSet.has(incomingTopic)) {
      onSync();
    }
  };
  sseListeners.add(handler);
  const timer = window.setInterval(onSync, pollIntervalMs);
  return () => {
    sseListeners.delete(handler);
    window.clearInterval(timer);
  };
}

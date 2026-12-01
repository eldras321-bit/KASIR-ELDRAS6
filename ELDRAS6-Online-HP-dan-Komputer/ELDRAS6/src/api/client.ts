import type { Transaction, WorkspaceSettings } from '../types';

const SESSION_STORAGE_KEY = 'eldras6_session_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(SESSION_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = typeof data?.error === 'string' ? data.error : `Permintaan gagal (${res.status})`;
    const error = new Error(errMsg) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }
  return data as T;
}

export async function checkAuthStatus(): Promise<boolean> {
  const data = await apiFetch<{ authenticated: boolean }>('/api/auth/status');
  return Boolean(data.authenticated);
}

export async function verifyPin(pin: string): Promise<string> {
  const data = await apiFetch<{ ok: boolean; token: string }>('/api/auth/verify', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
  setStoredToken(data.token);
  return data.token;
}

export async function logoutSession(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } finally {
    setStoredToken(null);
  }
}

export async function changePin(currentPin: string, newPin: string): Promise<void> {
  await apiFetch('/api/auth/change-pin', {
    method: 'POST',
    body: JSON.stringify({ currentPin, newPin }),
  });
}

export async function fetchTransactions(): Promise<Transaction[]> {
  const data = await apiFetch<{ transactions: Transaction[] }>('/api/transactions');
  return data.transactions;
}

export async function createTransaction(payload: Record<string, unknown>): Promise<{
  transaction: Transaction;
  sheetSynced: boolean;
  waAutoSent: boolean;
  hasGateway: boolean;
}> {
  return apiFetch<{
    transaction: Transaction;
    sheetSynced: boolean;
    waAutoSent: boolean;
    hasGateway: boolean;
  }>('/api/transactions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateTransaction(
  id: string,
  updates: Record<string, unknown>
): Promise<Transaction> {
  const data = await apiFetch<{ transaction: Transaction }>(`/api/transactions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return data.transaction;
}

export async function removeTransaction(id: string): Promise<void> {
  await apiFetch(`/api/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function importLegacyTransactions(transactions: unknown[]): Promise<number> {
  const data = await apiFetch<{ imported: number }>('/api/transactions/import', {
    method: 'POST',
    body: JSON.stringify({ transactions }),
  });
  return data.imported;
}

export async function fetchSettings(): Promise<WorkspaceSettings> {
  return apiFetch<WorkspaceSettings>('/api/settings');
}

export async function saveWorkspaceSettings(updates: {
  kosName?: string;
  adminPhone?: string;
  sheetWebAppUrl?: string;
  waGatewayUrl?: string;
  waGatewayToken?: string;
  autoWaOnCheckIn?: boolean;
  autoWaOnCheckOut?: boolean;
}): Promise<WorkspaceSettings> {
  return apiFetch<WorkspaceSettings>('/api/settings', {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
}

export async function sendWhatsAppMessage(params: {
  phone: string;
  message: string;
  txId?: string;
  purpose?: 'checkin' | 'checkout';
}): Promise<{
  sent: boolean;
  mode: 'gateway' | 'existing_app_ready';
  normalizedPhone: string;
  message?: string;
}> {
  return apiFetch('/api/whatsapp/send', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

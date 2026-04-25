import { apiRequest, ApiError, refreshAccessToken } from './apiClient';
import type { RefreshResponse } from './apiClient';

export { ApiError, refreshAccessToken };
export type { RefreshResponse };

// ── Types ──

export interface LoginRequest {
  userId: string;
  password: string;
}

export interface AuthUser {
  userId: string;
  name: string;
  email: string;
  role: string;
  status: string;
  organization?: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: AuthUser;
}

export interface AccountRequest {
  name: string;
  userId: string;
  organization: string;
  purpose: string;
}

export interface AccountRequestResponse {
  requestId: string;
  name: string;
  userId: string;
  organization: string;
  purpose: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
}

export interface AccountRequestStatus {
  requestId: string;
  userId: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  reviewedAt: string | null;
}

// ── Token helpers ──

export function saveTokens(accessToken: string, refreshToken: string) {
  sessionStorage.setItem('access_token', accessToken);
  sessionStorage.setItem('refresh_token', refreshToken);
}

export function clearTokens() {
  sessionStorage.removeItem('access_token');
  sessionStorage.removeItem('refresh_token');
}

export function getAccessToken(): string | null {
  return typeof window !== 'undefined'
    ? sessionStorage.getItem('access_token')
    : null;
}

export function getRefreshToken(): string | null {
  return typeof window !== 'undefined'
    ? sessionStorage.getItem('refresh_token')
    : null;
}

// ── API calls ──

export async function login(data: LoginRequest): Promise<LoginResponse> {
  const res = await apiRequest<LoginResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  saveTokens(res.accessToken, res.refreshToken);
  return res;
}

export async function getMe(): Promise<AuthUser> {
  return apiRequest<AuthUser>('/api/v1/auth/me');
}

export async function createAccountRequest(
  data: AccountRequest,
): Promise<AccountRequestResponse> {
  return apiRequest<AccountRequestResponse>('/api/v1/account-requests', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getMyAccountRequestStatus(
  userId: string,
): Promise<AccountRequestStatus> {
  return apiRequest<AccountRequestStatus>(
    `/api/v1/account-requests/me?userId=${encodeURIComponent(userId)}`,
  );
}

export function logout() {
  clearTokens();
  window.location.href = '/pfm_chat/login';
}

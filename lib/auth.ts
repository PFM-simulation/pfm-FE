import {
  apiRequest,
  authFetch,
  ApiError,
  refreshAccessToken,
  scheduleProactiveRefresh,
  cancelProactiveRefresh,
} from './apiClient';
import type { RefreshResponse } from './apiClient';
import { authTokenStorage } from './authTokenStorage';

export { ApiError, refreshAccessToken, scheduleProactiveRefresh, cancelProactiveRefresh };
export type { RefreshResponse };

// ── Types ──

export interface LoginRequest {
  userId: string;
  password: string;
}

export interface AuthUser {
  userId: string;
  loginId: string;
  email: string | null;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  name: string;
  role: string;
  status: string;
  organization?: string | null;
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
  password: string;
  organization?: string;
  purpose: string;
}

export interface AccountRequestResponse {
  requestId: string;
  name: string;
  userId: string;
  organization?: string | null;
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

export interface EmailVerificationRequest {
  email: string;
}

export interface EmailVerificationRequestResponse {
  email: string;
  expiresAt: string;
  message: string;
}

export interface EmailVerificationConfirmRequest {
  email: string;
  code: string;
}

export interface EmailVerificationConfirmResponse {
  email: string;
  emailVerified: boolean;
  emailVerifiedAt: string;
  message: string;
}

// ── Token helpers ──

export function saveTokens(accessToken: string, refreshToken: string) {
  authTokenStorage.writeTokens({ accessToken, refreshToken });
  // 새 토큰 기준으로 proactive refresh 재예약
  scheduleProactiveRefresh();
}

export function clearTokens() {
  authTokenStorage.clearTokens();
  cancelProactiveRefresh();
}

export function getAccessToken(): string | null {
  return authTokenStorage.readAccessToken();
}

export function getRefreshToken(): string | null {
  return authTokenStorage.readRefreshToken();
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

export async function requestEmailVerification(
  data: EmailVerificationRequest,
): Promise<EmailVerificationRequestResponse> {
  return apiRequest<EmailVerificationRequestResponse>('/api/v1/auth/email-verifications', {
    method: 'POST',
    body: JSON.stringify({ email: data.email.trim() }),
  });
}

export async function confirmEmailVerification(
  data: EmailVerificationConfirmRequest,
): Promise<EmailVerificationConfirmResponse> {
  return apiRequest<EmailVerificationConfirmResponse>(
    '/api/v1/auth/email-verifications/confirm',
    {
      method: 'POST',
      body: JSON.stringify({
        email: data.email.trim(),
        code: data.code.trim(),
      }),
    },
  );
}

export async function createAccountRequest(
  data: AccountRequest,
): Promise<AccountRequestResponse> {
  const { organization, ...requiredFields } = data;
  const trimmedOrganization = organization?.trim();
  const body = trimmedOrganization
    ? { ...requiredFields, organization: trimmedOrganization }
    : requiredFields;

  return apiRequest<AccountRequestResponse>('/api/v1/account-requests', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function getMyAccountRequestStatus(
  userId: string,
): Promise<AccountRequestStatus> {
  return apiRequest<AccountRequestStatus>(
    `/api/v1/account-requests/me?userId=${encodeURIComponent(userId)}`,
  );
}

// POST /api/v1/auth/logout — 서버에 refresh token 폐기를 알리고 클라이언트 토큰 제거.
// 명세상 refreshToken body 가 optional 이라 누락돼도 200 이지만, 보낼 수 있으면 보낸다.
// 네트워크/응답 실패해도 클라이언트 로그아웃은 진행.
export async function logout() {
  const refreshToken = getRefreshToken();
  try {
    await authFetch(
      '/api/v1/auth/logout',
      {
        method: 'POST',
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      },
      { refreshOnUnauthorized: false },
    );
  } catch {
    /* best effort */
  }
  clearTokens();
  window.location.href = '/pfm_chat/login';
}

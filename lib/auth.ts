import {
  apiRequest,
  authFetch,
  ApiError,
  publicApiRequest,
  refreshAccessToken,
  scheduleProactiveRefresh,
  cancelProactiveRefresh,
  invalidateAuthRefreshSession,
} from './apiClient';
import { closeVisualizationSessionsForLogout } from './api/visualizationSessionRegistry';
import type { ApiRequestOptions, RefreshResponse } from './apiClient';
import { authTokenStorage } from './authTokenStorage';
import { notifyAuthSessionLost, resetAuthSessionLoss } from './authSessionEvents';
import type { AuthSessionLossReason } from './authSessionEvents';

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

export interface PasswordResetCodeRequest {
  userId: string;
  email: string;
}

export interface PasswordResetCodeResponse {
  accepted: boolean;
  message: string;
}

export interface PasswordResetRequest {
  userId: string;
  email: string;
  code: string;
  newPassword: string;
}

export interface PasswordResetResponse {
  passwordReset: boolean;
  message: string;
}

// ── Token helpers ──

export function saveTokens(accessToken: string, refreshToken: string) {
  invalidateAuthRefreshSession();
  resetAuthSessionLoss();
  authTokenStorage.beginSession({ accessToken, refreshToken });
  // 새 토큰 기준으로 proactive refresh 재예약
  scheduleProactiveRefresh();
}

export function claimAuthSessionFlag(flag: string): boolean {
  return authTokenStorage.claimSessionFlag(flag);
}

export function clearTokens() {
  invalidateAuthRefreshSession();
  authTokenStorage.clearTokens();
  cancelProactiveRefresh();
}

export function clearAuthSession(reason: AuthSessionLossReason = 'logout') {
  clearTokens();
  notifyAuthSessionLost(reason);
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

export async function getMe(
  options: Partial<Pick<ApiRequestOptions, 'signal' | 'timeoutMs'>> = {},
): Promise<AuthUser> {
  return apiRequest<AuthUser>('/api/v1/auth/me', options);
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

export async function requestPasswordResetCode(
  data: PasswordResetCodeRequest,
): Promise<PasswordResetCodeResponse> {
  return publicApiRequest<PasswordResetCodeResponse>('/api/v1/auth/password-reset-codes', {
    method: 'POST',
    body: JSON.stringify({
      userId: data.userId.trim(),
      email: data.email.trim(),
    }),
  });
}

export async function resetPassword(data: PasswordResetRequest): Promise<PasswordResetResponse> {
  return publicApiRequest<PasswordResetResponse>('/api/v1/auth/password-resets', {
    method: 'POST',
    body: JSON.stringify({
      userId: data.userId.trim(),
      email: data.email.trim(),
      code: data.code.trim(),
      newPassword: data.newPassword,
    }),
  });
}

export async function createAccountRequest(
  data: AccountRequest,
): Promise<AccountRequestResponse> {
  const { organization, ...requiredFields } = data;
  const trimmedOrganization = organization?.trim();
  const body = trimmedOrganization
    ? { ...requiredFields, organization: trimmedOrganization }
    : requiredFields;

  // 공개 엔드포인트 — password-reset 계열과 동일하게 인증 헤더/refresh 파이프라인 없이 호출한다.
  return publicApiRequest<AccountRequestResponse>('/api/v1/account-requests', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function getMyAccountRequestStatus(
  userId: string,
): Promise<AccountRequestStatus> {
  return publicApiRequest<AccountRequestStatus>(
    `/api/v1/account-requests/me?userId=${encodeURIComponent(userId)}`,
  );
}

// POST /api/v1/auth/logout — 서버에 refresh token 폐기를 알리고 클라이언트 토큰 제거.
// 명세상 refreshToken body 가 optional 이라 누락돼도 200 이지만, 보낼 수 있으면 보낸다.
// 네트워크/응답 실패해도 클라이언트 로그아웃은 진행.
export async function logout() {
  const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const accessToken = getAccessToken();
  const refreshToken = getRefreshToken();
  // Start best-effort server cleanup with the current credentials, then close
  // the local session in the same tick. A refresh response that was already in
  // flight can no longer restore credentials after this boundary.
  const visualizationCleanup = closeVisualizationSessionsForLogout();
  const serverLogout = authFetch(
    '/api/v1/auth/logout',
    {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      keepalive: true,
      timeoutMs: 3_000,
    },
    { refreshOnUnauthorized: false },
  );
  clearAuthSession('logout');
  await Promise.allSettled([visualizationCleanup, serverLogout]);

  const loginUrl = new URL('/pfm_chat/login', window.location.origin);
  if (
    currentPath.startsWith('/')
    && !currentPath.startsWith('//')
    && !currentPath.startsWith('/pfm_chat/login')
  ) {
    loginUrl.searchParams.set('next', currentPath);
  }
  window.location.href = `${loginUrl.pathname}${loginUrl.search}`;
}

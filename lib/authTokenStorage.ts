export const PFM_ACCESS_TOKEN_KEY = 'access_token';
export const PFM_REFRESH_TOKEN_KEY = 'refresh_token';

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
}

function getSessionStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  return window.sessionStorage;
}

export const authTokenStorage = {
  readAccessToken(): string | null {
    return getSessionStorage()?.getItem(PFM_ACCESS_TOKEN_KEY) ?? null;
  },

  readRefreshToken(): string | null {
    return getSessionStorage()?.getItem(PFM_REFRESH_TOKEN_KEY) ?? null;
  },

  writeAccessToken(accessToken: string): void {
    getSessionStorage()?.setItem(PFM_ACCESS_TOKEN_KEY, accessToken);
  },

  writeTokens({ accessToken, refreshToken }: AuthTokenPair): void {
    const storage = getSessionStorage();
    if (!storage) return;

    storage.setItem(PFM_ACCESS_TOKEN_KEY, accessToken);
    storage.setItem(PFM_REFRESH_TOKEN_KEY, refreshToken);
  },

  clearTokens(): void {
    const storage = getSessionStorage();
    if (!storage) return;

    storage.removeItem(PFM_ACCESS_TOKEN_KEY);
    storage.removeItem(PFM_REFRESH_TOKEN_KEY);
  },
};

export const PFM_ACCESS_TOKEN_KEY = 'access_token';
export const PFM_REFRESH_TOKEN_KEY = 'refresh_token';
export const PFM_AUTH_SESSION_STATE_PREFIX = 'pfm_auth_session:';

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
}

function getSessionStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  return window.sessionStorage;
}

function writeTokenPair(storage: Storage, { accessToken, refreshToken }: AuthTokenPair) {
  storage.setItem(PFM_ACCESS_TOKEN_KEY, accessToken);
  storage.setItem(PFM_REFRESH_TOKEN_KEY, refreshToken);
}

function clearAuthSessionState(storage: Storage) {
  const sessionKeys = Array.from({ length: storage.length }, (_, index) => storage.key(index))
    .filter((key): key is string => key?.startsWith(PFM_AUTH_SESSION_STATE_PREFIX) === true);

  sessionKeys.forEach(key => storage.removeItem(key));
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

    writeTokenPair(storage, { accessToken, refreshToken });
  },

  beginSession(tokens: AuthTokenPair): void {
    const storage = getSessionStorage();
    if (!storage) return;

    clearAuthSessionState(storage);
    writeTokenPair(storage, tokens);
  },

  claimSessionFlag(flag: string): boolean {
    const storage = getSessionStorage();
    if (!storage) return true;

    const key = `${PFM_AUTH_SESSION_STATE_PREFIX}${flag}`;
    if (storage.getItem(key) === 'true') return false;

    storage.setItem(key, 'true');
    return true;
  },

  clearTokens(): void {
    const storage = getSessionStorage();
    if (!storage) return;

    storage.removeItem(PFM_ACCESS_TOKEN_KEY);
    storage.removeItem(PFM_REFRESH_TOKEN_KEY);
    clearAuthSessionState(storage);
  },
};

import { beforeEach, describe, expect, it } from 'vitest';

import {
  PFM_ACCESS_TOKEN_KEY,
  PFM_REFRESH_TOKEN_KEY,
  authTokenStorage,
} from './authTokenStorage';

describe('authTokenStorage', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('reads and writes the existing PFM token keys', () => {
    authTokenStorage.writeTokens({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
    });

    expect(sessionStorage.getItem(PFM_ACCESS_TOKEN_KEY)).toBe('access-1');
    expect(sessionStorage.getItem(PFM_REFRESH_TOKEN_KEY)).toBe('refresh-1');
    expect(authTokenStorage.readAccessToken()).toBe('access-1');
    expect(authTokenStorage.readRefreshToken()).toBe('refresh-1');
  });

  it('updates only the access token for response header rotation', () => {
    authTokenStorage.writeTokens({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
    });

    authTokenStorage.writeAccessToken('access-2');

    expect(authTokenStorage.readAccessToken()).toBe('access-2');
    expect(authTokenStorage.readRefreshToken()).toBe('refresh-1');
  });

  it('clears both PFM token keys', () => {
    authTokenStorage.writeTokens({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
    });

    authTokenStorage.clearTokens();

    expect(authTokenStorage.readAccessToken()).toBeNull();
    expect(authTokenStorage.readRefreshToken()).toBeNull();
  });
});

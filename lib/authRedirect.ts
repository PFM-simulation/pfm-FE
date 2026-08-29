export const DEFAULT_POST_LOGIN_PATH = '/simulation2';

const LOGIN_PATH = '/pfm_chat/login';
const UNSAFE_PATH_CHARACTERS = /[\\\u0000-\u001f\u007f]/;

/**
 * Accept only an application-local, root-relative path. In particular, scheme-relative URLs,
 * absolute URLs, backslash-normalized URLs, control characters, and login loops fall back to
 * the workbench. Returning only pathname/search/hash keeps credentials and origins out of the
 * redirect value even after URL normalization.
 */
export function resolvePostLoginDestination(
  nextValue: string | null | undefined,
  origin: string,
): string {
  const candidate = nextValue?.trim();

  if (
    !candidate
    || !candidate.startsWith('/')
    || candidate.startsWith('//')
    || UNSAFE_PATH_CHARACTERS.test(candidate)
  ) {
    return DEFAULT_POST_LOGIN_PATH;
  }

  try {
    const url = new URL(candidate, origin);
    if (url.origin !== origin || url.pathname === LOGIN_PATH) {
      return DEFAULT_POST_LOGIN_PATH;
    }

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return DEFAULT_POST_LOGIN_PATH;
  }
}

/** Builds the login URL while preserving only a validated application-local destination. */
export function buildLoginPathWithNext(currentPath: string, origin: string): string {
  const destination = resolvePostLoginDestination(currentPath, origin);
  const loginUrl = new URL(LOGIN_PATH, origin);
  loginUrl.searchParams.set('next', destination);
  return `${loginUrl.pathname}${loginUrl.search}`;
}

export function navigateToPostLoginDestination(destination: string) {
  window.location.replace(destination);
}

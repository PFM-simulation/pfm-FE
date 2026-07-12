import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';

const root = process.cwd();
const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_PORT = 3100;
const SERVER_READY_TIMEOUT_MS = 30_000;
const PAGE_TIMEOUT_MS = 20_000;
const QUIET_LOAD_TIMEOUT_MS = 5_000;
const DUMMY_PFM_API_URL = 'https://example.invalid';
const FAIL_ON_CONSOLE_ERROR = process.env.ROUTE_SMOKE_FAIL_ON_CONSOLE_ERROR === '1';
const FAIL_ON_RESOURCE_ERROR = process.env.ROUTE_SMOKE_FAIL_ON_RESOURCE_ERROR === '1';
const activePfmApiUrl =
  process.env.NEXT_PUBLIC_PFM_API_URL ||
  process.env.NEXT_PUBLIC_PFM_API_BASE_URL ||
  process.env.NEXT_PUBLIC_PFM_LLM_URL ||
  DUMMY_PFM_API_URL;
const usesDummyPfmApi = activePfmApiUrl === DUMMY_PFM_API_URL;

const providedBaseUrl = process.env.ROUTE_SMOKE_BASE_URL;
const baseUrl = normalizeBaseUrl(
  providedBaseUrl ?? `http://${DEFAULT_HOST}:${DEFAULT_PORT}`,
);
const baseOrigin = new URL(baseUrl).origin;

const smokeRoutes = [
  { label: 'home', path: '/' },
  { label: 'pfm login', path: '/pfm_chat/login' },
  {
    label: 'simulation2 auth redirect',
    path: '/simulation2',
    expectedUrlPart: '/pfm_chat/login',
  },
  { label: 'admin', path: '/cmsl20043' },
  {
    label: 'admin invalid pagination',
    path: '/cmsl20043?page=abc&size=999',
    forbiddenBodyText: ['NaN'],
  },
  { label: 'introduction', path: '/introduction' },
  { label: 'professor', path: '/people/professor' },
  { label: 'pfm research', path: '/research/pfm' },
  { label: 'viewer', path: '/viewer' },
];

/** @typedef {{ kind: 'pageerror' | 'console-error', routeLabel: string, text: string }} BrowserIssue */
/** @typedef {{ kind: 'request-failed' | 'http-error', routeLabel: string, method: string, url: string, status?: number, errorText?: string }} ResourceIssue */
/** @typedef {{ activePfmApiUrl: string, baseOrigin: string }} ExpectedResourceConfig */

/**
 * @param {string} value
 */
function normalizeBaseUrl(value) {
  return value.replace(/\/+$/, '');
}

/**
 * @param {string[]} output
 * @param {Buffer | string} chunk
 */
function appendOutput(output, chunk) {
  output.push(String(chunk).trimEnd());
  if (output.length > 30) {
    output.splice(0, output.length - 30);
  }
}

function assertBuildExists() {
  const buildIdPath = path.join(root, '.next', 'BUILD_ID');
  if (!existsSync(buildIdPath)) {
    throw new Error('Missing .next/BUILD_ID. Run `npm run build` before route smoke.');
  }
}

function startLocalServer() {
  assertBuildExists();

  const nextBin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
  if (!existsSync(nextBin)) {
    throw new Error('Cannot find local Next.js CLI at node_modules/next/dist/bin/next.');
  }

  /** @type {string[]} */
  const output = [];
  const child = spawn(
    process.execPath,
    [nextBin, 'start', '--hostname', DEFAULT_HOST, '--port', String(DEFAULT_PORT)],
    {
      cwd: root,
      env: {
        ...process.env,
        NEXT_PUBLIC_PFM_API_URL:
          process.env.NEXT_PUBLIC_PFM_API_URL ||
          process.env.NEXT_PUBLIC_PFM_API_BASE_URL ||
          process.env.NEXT_PUBLIC_PFM_LLM_URL ||
          DUMMY_PFM_API_URL,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  /** @type {{ exited: boolean, code: number | null, signal: NodeJS.Signals | null }} */
  const state = { exited: false, code: null, signal: null };

  child.stdout.on('data', (chunk) => appendOutput(output, chunk));
  child.stderr.on('data', (chunk) => appendOutput(output, chunk));
  child.once('exit', (code, signal) => {
    state.exited = true;
    state.code = code;
    state.signal = signal;
  });

  return { child, output, state };
}

const DUMMY_CMS_TIMESTAMP = '2026-07-11T12:00:00+09:00';
const HOME_DUMMY_CMS_PATHS = new Set([
  '/api/v1/cms/pages/home',
  '/api/v1/cms/publications',
  '/api/v1/cms/projects',
  '/api/v1/cms/notices',
  '/api/v1/cms/gallery',
]);

/**
 * @param {URL} url
 * @returns {Record<string, unknown> | null}
 */
function createDummyCmsFixture(url) {
  if (url.pathname === '/api/v1/cms/pages') {
    return { items: [] };
  }

  const pageMatch = /^\/api\/v1\/cms\/pages\/([^/]+)$/.exec(url.pathname);
  if (pageMatch) {
    const pageKey = decodeURIComponent(pageMatch[1]);
    const content = pageKey === 'professor'
      ? {
          name: 'PFM Professor',
          title: 'Professor',
          department: 'Materials Science',
          contact: { phone: '', email: '', office: '' },
          research_interests: [],
          education: [],
          experience: [],
          awards_and_honors: [],
        }
      : {};

    return {
      pageKey,
      content,
      updatedAt: DUMMY_CMS_TIMESTAMP,
    };
  }

  if (/^\/api\/v1\/cms\/[^/]+$/.test(url.pathname)) {
    return {
      items: [],
      page: Number(url.searchParams.get('page') ?? '1'),
      size: Number(url.searchParams.get('size') ?? '20'),
      total: 0,
    };
  }

  return null;
}

function assertDummyCmsFixtureContract() {
  const pageFixture = createDummyCmsFixture(
    new URL('http://127.0.0.1/api/v1/cms/pages/home'),
  );
  const listFixture = createDummyCmsFixture(
    new URL('http://127.0.0.1/api/v1/cms/notices?page=1&size=4'),
  );

  if (
    !pageFixture ||
    pageFixture.pageKey !== 'home' ||
    typeof pageFixture.content !== 'object' ||
    pageFixture.updatedAt !== DUMMY_CMS_TIMESTAMP ||
    !listFixture ||
    !Array.isArray(listFixture.items) ||
    listFixture.page !== 1 ||
    listFixture.size !== 4 ||
    listFixture.total !== 0
  ) {
    throw new Error('Dummy CMS fixture does not match the documented page/list DTO shapes.');
  }
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {Map<string, Set<string>>} requestsByRoute
 * @param {() => string} getActiveRouteLabel
 */
async function installDummyCmsFixtures(page, requestsByRoute, getActiveRouteLabel) {
  if (!usesDummyPfmApi) return;

  await page.route('**/api/v1/cms/**', async (route) => {
    const request = route.request();
    if (request.method() !== 'GET') {
      await route.continue();
      return;
    }

    const url = new URL(request.url());
    const fixture = createDummyCmsFixture(url);
    if (!fixture) {
      await route.continue();
      return;
    }

    const routeLabel = getActiveRouteLabel();
    const routeRequests = requestsByRoute.get(routeLabel) ?? new Set();
    routeRequests.add(url.pathname);
    requestsByRoute.set(routeLabel, routeRequests);

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(fixture),
    });
  });
}

/**
 * @param {Map<string, Set<string>>} requestsByRoute
 */
function assertHomeDummyCmsRequests(requestsByRoute) {
  if (!usesDummyPfmApi) return;

  const requestedPaths = requestsByRoute.get('home') ?? new Set();
  const missingPaths = [...HOME_DUMMY_CMS_PATHS].filter(
    (pathName) => !requestedPaths.has(pathName),
  );

  if (missingPaths.length > 0) {
    throw new Error(
      [
        'home: expected contract-shaped CMS fixture requests were not observed.',
        ...missingPaths.map((pathName) => `- ${pathName}`),
      ].join('\n'),
    );
  }
}

/**
 * @param {{ state: { exited: boolean, code: number | null, signal: NodeJS.Signals | null }, output: string[] } | null} server
 */
async function waitForServer(server) {
  const deadline = Date.now() + SERVER_READY_TIMEOUT_MS;

  while (Date.now() < deadline) {
    if (server?.state.exited) {
      throw new Error(
        [
          `next start exited before route smoke could run (code=${server.state.code}, signal=${server.state.signal}).`,
          ...server.output,
        ].join('\n'),
      );
    }

    try {
      const response = await fetch(baseUrl, { redirect: 'manual' });
      if (response.status < 500) {
        return;
      }
    } catch {
      // Retry until next start is ready.
    }

    await delay(500);
  }

  throw new Error(
    [
      `Timed out waiting for ${baseUrl}.`,
      ...(server ? server.output : []),
    ].join('\n'),
  );
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ label: string, path: string, expectedUrlPart?: string, forbiddenBodyText?: string[] }} route
 * @param {BrowserIssue[]} browserIssues
 * @param {ResourceIssue[]} resourceIssues
 * @param {(routeLabel: string) => void} setActiveRouteLabel
 */
async function checkRoute(page, route, browserIssues, resourceIssues, setActiveRouteLabel) {
  const issueOffset = browserIssues.length;
  const resourceIssueOffset = resourceIssues.length;
  setActiveRouteLabel(route.label);

  const url = `${baseUrl}${route.path}`;
  const response = await page.goto(url, {
    waitUntil: 'domcontentloaded',
    timeout: PAGE_TIMEOUT_MS,
  });

  if (!response) {
    throw new Error(`${route.label}: no main response from ${url}.`);
  }

  const status = response.status();
  if (status >= 500) {
    throw new Error(`${route.label}: expected non-5xx status, received ${status}.`);
  }

  await page.waitForLoadState('networkidle', { timeout: QUIET_LOAD_TIMEOUT_MS }).catch(() => {});

  if (route.expectedUrlPart) {
    const expectedUrlPart = route.expectedUrlPart;
    await page.waitForURL(
      (currentUrl) => currentUrl.toString().includes(expectedUrlPart),
      { timeout: QUIET_LOAD_TIMEOUT_MS },
    );
  }

  const bodyText = await page.locator('body').innerText({ timeout: QUIET_LOAD_TIMEOUT_MS });
  if (bodyText.trim().length === 0) {
    throw new Error(`${route.label}: body text is empty.`);
  }

  for (const forbidden of route.forbiddenBodyText ?? []) {
    if (bodyText.includes(forbidden)) {
      throw new Error(`${route.label}: body contains forbidden text "${forbidden}".`);
    }
  }

  const routeIssues = browserIssues.slice(issueOffset);
  const pageErrors = routeIssues.filter((issue) => issue.kind === 'pageerror');
  if (pageErrors.length > 0) {
    throw new Error(
      [
        `${route.label}: uncaught page errors were observed.`,
        ...pageErrors.map((issue) => `- ${issue.text}`),
      ].join('\n'),
    );
  }

  const consoleErrors = routeIssues.filter(
    (issue) => issue.kind === 'console-error',
  );
  if (consoleErrors.length > 0) {
    if (FAIL_ON_CONSOLE_ERROR) {
      throw new Error(formatConsoleErrorMessage(route.label, consoleErrors));
    }

    const routeResourceIssues = resourceIssues.slice(resourceIssueOffset);
    const expectedResourceIssueCount = routeResourceIssues.filter((issue) =>
      isExpectedSandboxResourceIssue(issue),
    ).length;
    const resourceLoadConsoleErrors = consoleErrors.filter(
      isResourceLoadConsoleError,
    );
    const unexpectedConsoleErrors = consoleErrors.filter(
      (issue) => !isResourceLoadConsoleError(issue),
    );

    if (unexpectedConsoleErrors.length > 0) {
      throw new Error(
        [
          `${route.label}: unexpected browser console errors were observed.`,
          ...unexpectedConsoleErrors.map((issue) => `- ${issue.text}`),
        ].join('\n'),
      );
    }

    if (resourceLoadConsoleErrors.length > expectedResourceIssueCount) {
      throw new Error(
        [
          `${route.label}: browser resource-load console errors exceeded expected sandbox resource issues.`,
          `Resource-load console errors: ${resourceLoadConsoleErrors.length}`,
          `Expected sandbox resource issues: ${expectedResourceIssueCount}`,
          ...resourceLoadConsoleErrors.map((issue) => `- ${issue.text}`),
        ].join('\n'),
      );
    }

    console.log(
      `${route.label}: ${resourceLoadConsoleErrors.length} expected browser resource-load console message(s) observed from sandboxed external resources.`,
    );
  }

  const routeResourceIssues = resourceIssues.slice(resourceIssueOffset);
  if (routeResourceIssues.length > 0) {
    if (FAIL_ON_RESOURCE_ERROR) {
      throw new Error(formatResourceIssueMessage(route.label, routeResourceIssues));
    }

    const unexpectedResourceIssues = routeResourceIssues.filter(
      (issue) => !isExpectedSandboxResourceIssue(issue),
    );

    if (unexpectedResourceIssues.length > 0) {
      throw new Error(
        formatResourceIssueMessage(route.label, unexpectedResourceIssues, true),
      );
    }

    console.log(
      [
        `${route.label}: expected sandbox resource request issues were observed.`,
        ...routeResourceIssues.map(formatResourceIssue),
      ].join('\n'),
    );
  }

  console.log(`Route smoke passed: ${route.label} (${status})`);
}

/**
 * @param {ResourceIssue} issue
 */
function formatResourceIssue(issue) {
  if (issue.kind === 'http-error') {
    return `- ${issue.method} ${issue.url} -> ${issue.status}`;
  }

  return `- ${issue.method} ${issue.url} -> ${issue.errorText ?? 'request failed'}`;
}

/**
 * @param {string} routeLabel
 * @param {BrowserIssue[]} issues
 */
function formatConsoleErrorMessage(routeLabel, issues) {
  return [
    `${routeLabel}: browser console errors were observed.`,
    ...issues.map((issue) => `- ${issue.text}`),
  ].join('\n');
}

/**
 * @param {string} routeLabel
 * @param {ResourceIssue[]} issues
 * @param {boolean} unexpected
 */
function formatResourceIssueMessage(routeLabel, issues, unexpected = false) {
  return [
    `${routeLabel}: ${unexpected ? 'unexpected ' : ''}resource request issues were observed.`,
    ...issues.map(formatResourceIssue),
  ].join('\n');
}

/**
 * @param {BrowserIssue} issue
 */
function isResourceLoadConsoleError(issue) {
  return issue.text.startsWith('Failed to load resource:');
}

/**
 * @param {ResourceIssue} issue
 * @param {ExpectedResourceConfig} [config]
 */
function isExpectedSandboxResourceIssue(
  issue,
  config = { activePfmApiUrl, baseOrigin },
) {
  const url = new URL(issue.url);

  if (
    url.hostname === 'cdn.jsdelivr.net' &&
    url.pathname.startsWith('/gh/orioncactus/pretendard@') &&
    isNetworkBlockedRequestFailure(issue)
  ) {
    return true;
  }

  if (
    config.activePfmApiUrl === DUMMY_PFM_API_URL &&
    url.origin === DUMMY_PFM_API_URL &&
    url.pathname.startsWith('/api/v1/') &&
    isNetworkUnavailableRequestFailure(issue)
  ) {
    return true;
  }

  if (
    url.hostname === 'placehold.co' &&
    isNetworkBlockedRequestFailure(issue)
  ) {
    return true;
  }

  return (
    url.origin === config.baseOrigin &&
    url.pathname === '/_vercel/insights/script.js' &&
    issue.kind === 'http-error' &&
    issue.status === 404
  );
}

/**
 * @param {ResourceIssue} issue
 */
function isNetworkBlockedRequestFailure(issue) {
  return (
    issue.kind === 'request-failed' &&
    issue.errorText === 'net::ERR_NETWORK_ACCESS_DENIED'
  );
}

/**
 * @param {ResourceIssue} issue
 */
function isNetworkUnavailableRequestFailure(issue) {
  return (
    issue.kind === 'request-failed' &&
    (issue.errorText === 'net::ERR_NAME_NOT_RESOLVED' ||
      issue.errorText === 'net::ERR_NETWORK_ACCESS_DENIED')
  );
}

function assertExpectedSandboxResourceClassifier() {
  const localOrigin = 'http://127.0.0.1:3100';
  const dummyConfig = {
    activePfmApiUrl: DUMMY_PFM_API_URL,
    baseOrigin: localOrigin,
  };
  const realPfmApiConfig = {
    activePfmApiUrl: 'https://api.example.com',
    baseOrigin: localOrigin,
  };
  /** @type {Array<{ label: string, config: ExpectedResourceConfig, expected: boolean, issue: ResourceIssue }>} */
  const cases = [
    {
      label: 'blocked Pretendard CDN is expected',
      config: dummyConfig,
      expected: true,
      issue: {
        kind: 'request-failed',
        routeLabel: 'self-test',
        method: 'GET',
        url: 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard-dynamic-subset.min.css',
        errorText: 'net::ERR_NETWORK_ACCESS_DENIED',
      },
    },
    {
      label: 'blocked placeholder image is expected',
      config: dummyConfig,
      expected: true,
      issue: {
        kind: 'request-failed',
        routeLabel: 'self-test',
        method: 'GET',
        url: 'https://placehold.co/400x500/18181b/18181b.png?text=+',
        errorText: 'net::ERR_NETWORK_ACCESS_DENIED',
      },
    },
    {
      label: 'dummy PFM API lookup is expected',
      config: dummyConfig,
      expected: true,
      issue: {
        kind: 'request-failed',
        routeLabel: 'self-test',
        method: 'GET',
        url: 'https://example.invalid/api/v1/cms/pages/home',
        errorText: 'net::ERR_NAME_NOT_RESOLVED',
      },
    },
    {
      label: 'local analytics 404 is expected',
      config: dummyConfig,
      expected: true,
      issue: {
        kind: 'http-error',
        routeLabel: 'self-test',
        method: 'GET',
        url: `${localOrigin}/_vercel/insights/script.js`,
        status: 404,
      },
    },
    {
      label: 'dummy PFM API is not expected when a real PFM API URL is active',
      config: realPfmApiConfig,
      expected: false,
      issue: {
        kind: 'request-failed',
        routeLabel: 'self-test',
        method: 'GET',
        url: 'https://example.invalid/api/v1/cms/pages/home',
        errorText: 'net::ERR_NAME_NOT_RESOLVED',
      },
    },
    {
      label: 'unexpected external auth endpoint is not expected',
      config: dummyConfig,
      expected: false,
      issue: {
        kind: 'request-failed',
        routeLabel: 'self-test',
        method: 'POST',
        url: 'https://auth.example.com/token',
        errorText: 'net::ERR_NAME_NOT_RESOLVED',
      },
    },
    {
      label: 'unrelated local 500 is not expected',
      config: dummyConfig,
      expected: false,
      issue: {
        kind: 'http-error',
        routeLabel: 'self-test',
        method: 'GET',
        url: `${localOrigin}/api/unexpected`,
        status: 500,
      },
    },
    {
      label: 'unrelated blocked third-party script is not expected',
      config: dummyConfig,
      expected: false,
      issue: {
        kind: 'request-failed',
        routeLabel: 'self-test',
        method: 'GET',
        url: 'https://cdn.example.invalid/app.js',
        errorText: 'net::ERR_NETWORK_ACCESS_DENIED',
      },
    },
  ];

  const failures = cases.flatMap(({ label, issue, config, expected }) => {
    const actual = isExpectedSandboxResourceIssue(issue, config);
    return actual === expected
      ? []
      : [`${label}: expected ${expected}, got ${actual}`];
  });

  if (failures.length > 0) {
    throw new Error(
      [
        'Route smoke expected-resource classifier self-test failed.',
        ...failures.map((failure) => `- ${failure}`),
      ].join('\n'),
    );
  }
}

/**
 * @param {import('node:child_process').ChildProcess | null} child
 */
async function stopServer(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    return;
  }

  child.kill();
  await delay(500);

  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL');
  }
}

let server = null;
let browser = null;

try {
  assertExpectedSandboxResourceClassifier();
  assertDummyCmsFixtureContract();
  server = providedBaseUrl ? null : startLocalServer();
  await waitForServer(server);

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  /** @type {BrowserIssue[]} */
  const browserIssues = [];
  /** @type {ResourceIssue[]} */
  const resourceIssues = [];
  /** @type {Map<string, Set<string>>} */
  const dummyCmsRequestsByRoute = new Map();
  let activeRouteLabel = 'startup';
  /**
   * @param {string} routeLabel
   */
  const setActiveRouteLabel = (routeLabel) => {
    activeRouteLabel = routeLabel;
  };

  await installDummyCmsFixtures(
    page,
    dummyCmsRequestsByRoute,
    () => activeRouteLabel,
  );

  page.on('pageerror', (error) => {
    browserIssues.push({
      kind: 'pageerror',
      routeLabel: activeRouteLabel,
      text: error.message,
    });
  });
  page.on('console', (message) => {
    if (message.type() !== 'error') {
      return;
    }

    browserIssues.push({
      kind: 'console-error',
      routeLabel: activeRouteLabel,
      text: message.text(),
    });
  });
  page.on('requestfailed', (request) => {
    const errorText = request.failure()?.errorText;
    if (errorText === 'net::ERR_ABORTED') {
      return;
    }

    resourceIssues.push({
      kind: 'request-failed',
      routeLabel: activeRouteLabel,
      method: request.method(),
      url: request.url(),
      errorText,
    });
  });
  page.on('response', (response) => {
    const request = response.request();
    const status = response.status();

    if (request.resourceType() === 'document' || status < 400) {
      return;
    }

    resourceIssues.push({
      kind: 'http-error',
      routeLabel: activeRouteLabel,
      method: request.method(),
      url: response.url(),
      status,
    });
  });

  for (const route of smokeRoutes) {
    await checkRoute(page, route, browserIssues, resourceIssues, setActiveRouteLabel);
    if (route.label === 'home') {
      assertHomeDummyCmsRequests(dummyCmsRequestsByRoute);
    }
  }

  const consoleErrorCount = browserIssues.filter(
    (issue) => issue.kind === 'console-error',
  ).length;
  const resourceIssueCount = resourceIssues.length;
  const expectedResourceIssueCount = resourceIssues.filter((issue) =>
    isExpectedSandboxResourceIssue(issue),
  ).length;
  const unexpectedResourceIssueCount =
    resourceIssueCount - expectedResourceIssueCount;
  const resourceLoadConsoleErrorCount = browserIssues.filter(
    (issue) => issue.kind === 'console-error' && isResourceLoadConsoleError(issue),
  ).length;
  const unexpectedConsoleErrorCount =
    consoleErrorCount - resourceLoadConsoleErrorCount;
  console.log(
    [
      'Route smoke browser issue summary:',
      `0 uncaught page errors, ${resourceLoadConsoleErrorCount} expected resource-load console message(s), ${unexpectedConsoleErrorCount} unexpected console error(s),`,
      `${expectedResourceIssueCount} expected sandbox resource issue(s), ${unexpectedResourceIssueCount} unexpected resource issue(s).`,
    ].join(' '),
  );
  console.log(
    `Local route smoke passed for ${smokeRoutes.length} routes against ${baseUrl}.`,
  );
} catch (error) {
  console.error('Local route smoke failed.');
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  if (browser) {
    await browser.close();
  }
  await stopServer(server?.child ?? null);
}

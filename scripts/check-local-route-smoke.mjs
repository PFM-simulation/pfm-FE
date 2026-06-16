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
const DUMMY_SUPABASE_URL = 'https://example.supabase.co';
const DUMMY_SUPABASE_ANON_KEY = 'test-anon-key';
const FAIL_ON_CONSOLE_ERROR = process.env.ROUTE_SMOKE_FAIL_ON_CONSOLE_ERROR === '1';
const FAIL_ON_RESOURCE_ERROR = process.env.ROUTE_SMOKE_FAIL_ON_RESOURCE_ERROR === '1';
const activeSupabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || DUMMY_SUPABASE_URL;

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
/** @typedef {{ activeSupabaseUrl: string, baseOrigin: string }} ExpectedResourceConfig */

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
        NEXT_PUBLIC_SUPABASE_URL:
          process.env.NEXT_PUBLIC_SUPABASE_URL || DUMMY_SUPABASE_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY:
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DUMMY_SUPABASE_ANON_KEY,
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
  config = { activeSupabaseUrl, baseOrigin },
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
    config.activeSupabaseUrl === DUMMY_SUPABASE_URL &&
    url.origin === DUMMY_SUPABASE_URL &&
    url.pathname.startsWith('/rest/v1/') &&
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
    activeSupabaseUrl: DUMMY_SUPABASE_URL,
    baseOrigin: localOrigin,
  };
  const realSupabaseConfig = {
    activeSupabaseUrl: 'https://real-project.supabase.co',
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
      label: 'dummy Supabase REST lookup is expected',
      config: dummyConfig,
      expected: true,
      issue: {
        kind: 'request-failed',
        routeLabel: 'self-test',
        method: 'GET',
        url: 'https://example.supabase.co/rest/v1/pages?select=content&page_key=eq.home',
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
      label: 'dummy Supabase is not expected when a real Supabase URL is active',
      config: realSupabaseConfig,
      expected: false,
      issue: {
        kind: 'request-failed',
        routeLabel: 'self-test',
        method: 'GET',
        url: 'https://example.supabase.co/rest/v1/pages?select=content&page_key=eq.home',
        errorText: 'net::ERR_NAME_NOT_RESOLVED',
      },
    },
    {
      label: 'Supabase auth endpoint is not expected',
      config: dummyConfig,
      expected: false,
      issue: {
        kind: 'request-failed',
        routeLabel: 'self-test',
        method: 'POST',
        url: 'https://example.supabase.co/auth/v1/token',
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
  server = providedBaseUrl ? null : startLocalServer();
  await waitForServer(server);

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  /** @type {BrowserIssue[]} */
  const browserIssues = [];
  /** @type {ResourceIssue[]} */
  const resourceIssues = [];
  let activeRouteLabel = 'startup';
  /**
   * @param {string} routeLabel
   */
  const setActiveRouteLabel = (routeLabel) => {
    activeRouteLabel = routeLabel;
  };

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

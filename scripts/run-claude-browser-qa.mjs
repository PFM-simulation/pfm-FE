import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIRECTORY = dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = resolve(SCRIPT_DIRECTORY, '..');
export const DEFAULT_BASE_URL = 'http://localhost:3000';
export const DEFAULT_ROUTE = '/simulation2';
export const MCP_CONFIG_PATH = join(PROJECT_ROOT, '.codex', 'claude-browser-mcp.json');
const AUTH_INIT_PREFIX = 'pfm-claude-browser-';
const REQUEST_TIMEOUT_MS = 20_000;

function requireArgumentValue(argv, index, option) {
  const value = argv[index + 1];
  if (!value || value.startsWith('--')) throw new Error(`${option} requires a value.`);
  return value;
}

export function parseArguments(argv) {
  const options = {
    baseUrl: DEFAULT_BASE_URL,
    route: DEFAULT_ROUTE,
    task: '대상 화면의 렌더링과 핵심 사용자 흐름을 독립적으로 검증하라.',
    dryRun: false,
    skipAuth: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const option = argv[index];
    switch (option) {
      case '--base-url':
        options.baseUrl = requireArgumentValue(argv, index, option);
        index += 1;
        break;
      case '--route':
        options.route = requireArgumentValue(argv, index, option);
        index += 1;
        break;
      case '--task':
        options.task = requireArgumentValue(argv, index, option);
        index += 1;
        break;
      case '--dry-run':
        options.dryRun = true;
        break;
      case '--skip-auth':
        options.skipAuth = true;
        break;
      case '--help':
      case '-h':
        options.help = true;
        break;
      default:
        throw new Error(`Unknown option: ${option}`);
    }
  }

  return options;
}

export function normalizeLocalTarget(baseUrl, route) {
  let parsedBaseUrl;
  try {
    parsedBaseUrl = new URL(baseUrl);
  } catch {
    throw new Error(`Invalid --base-url: ${baseUrl}`);
  }

  if (
    parsedBaseUrl.protocol !== 'http:'
    || !new Set(['localhost', '127.0.0.1']).has(parsedBaseUrl.hostname)
  ) {
    throw new Error('--base-url must use http://localhost or http://127.0.0.1.');
  }
  if (parsedBaseUrl.username || parsedBaseUrl.password || parsedBaseUrl.search || parsedBaseUrl.hash) {
    throw new Error('--base-url must not contain credentials, query parameters, or a fragment.');
  }

  const normalizedRoute = route.trim();
  if (!normalizedRoute.startsWith('/') || normalizedRoute.startsWith('//')) {
    throw new Error('--route must be an absolute local path beginning with a single slash.');
  }

  const base = parsedBaseUrl.toString().replace(/\/$/, '');
  return {
    baseUrl: base,
    origin: parsedBaseUrl.origin,
    route: normalizedRoute,
    targetUrl: new URL(normalizedRoute, `${base}/`).toString(),
  };
}

export function parseDotEnv(source) {
  const values = {};
  for (const rawLine of source.replace(/^\uFEFF/, '').split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/u.exec(line);
    if (!match) continue;

    const [, key, rawValue] = match;
    let value = rawValue.trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1).replace(/\\n/g, '\n').replace(/\\r/g, '\r');
    } else if (value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/u, '').trim();
    }
    values[key] = value;
  }
  return values;
}

export function createAuthInitScript({ origin, accessToken }) {
  const entries = accessToken ? [['access_token', accessToken]] : [];
  return `(() => {
  const allowedOrigin = ${JSON.stringify(origin)};
  if (window.location.origin !== allowedOrigin) return;
  const entries = ${JSON.stringify(entries)};
  for (const [key, value] of entries) window.sessionStorage.setItem(key, value);
})();\n`;
}

export function buildClaudePrompt({ targetUrl, task }) {
  return [
    'pfm-FE의 독립 브라우저 QA를 수행하라.',
    '소스 파일을 수정하지 말고 제공된 browser MCP만 사용하라.',
    `검증 URL: ${targetUrl}`,
    `검증 과업: ${task}`,
    'Playwright MCP를 우선 사용하고, console/network/DOM 원인 분석이 필요할 때만 Chrome DevTools MCP를 보조로 사용하라.',
    'localhost 및 127.0.0.1 이외의 URL로 이동하지 마라.',
    '1440x900과 390x844 viewport에서 렌더링과 핵심 상호작용을 확인하라.',
    '키보드 이동과 focus, console error, 실패한 network request를 확인하라.',
    'Cookie, Authorization, token, 계정 식별자, 개인 정보는 읽거나 출력하지 마라.',
    '대표 screenshot은 test-results/claude-browser 아래에 저장하라.',
    '마지막 보고에는 route/viewport/interaction/keyboard-focus/console/network/screenshot을 각각 Pass, Fail, Blocked로 구분하라.',
  ].join('\n');
}

export function buildClaudeArguments(prompt, mcpConfigPath = MCP_CONFIG_PATH) {
  return [
    '-p',
    prompt,
    '--model',
    'opus',
    '--no-session-persistence',
    '--permission-mode',
    'dontAsk',
    '--setting-sources',
    'project',
    '--disable-slash-commands',
    '--strict-mcp-config',
    '--mcp-config',
    mcpConfigPath,
    '--tools',
    'mcp__playwright__*,mcp__chrome-devtools__*',
    '--output-format',
    'text',
    '--allowedTools',
    'mcp__playwright__*,mcp__chrome-devtools__*',
  ];
}

export function resolveClaudeExecutable(environment = process.env, platform = process.platform) {
  const configuredExecutable = environment.PFM_CLAUDE_EXECUTABLE?.trim();
  if (configuredExecutable) {
    const executable = resolve(configuredExecutable);
    if (!existsSync(executable)) {
      throw new Error(`CLAUDE_CLI_UNAVAILABLE: configured executable does not exist: ${executable}`);
    }
    return executable;
  }

  if (platform === 'win32') {
    const appData = environment.APPDATA;
    if (appData) {
      const executable = join(
        appData,
        'npm',
        'node_modules',
        '@anthropic-ai',
        'claude-code',
        'bin',
        'claude.exe',
      );
      if (existsSync(executable)) return executable;
    }
    return 'claude.cmd';
  }
  return 'claude';
}

export function resolveNpxCliPath(nodeExecutable = process.execPath) {
  const npxCliPath = join(dirname(resolve(nodeExecutable)), 'node_modules', 'npm', 'bin', 'npx-cli.js');
  if (!existsSync(npxCliPath)) {
    throw new Error(`MCP_NPX_UNAVAILABLE: native npx CLI does not exist: ${npxCliPath}`);
  }
  return npxCliPath;
}

export function resolveBrowserMcpConfig(
  template,
  { nodeExecutable, npxCliPath, authInitScriptPath, origin },
) {
  const config = JSON.parse(JSON.stringify(template));
  for (const server of Object.values(config.mcpServers ?? {})) {
    server.command = nodeExecutable;
    server.args = (server.args ?? []).map((argument) => {
      if (argument === '${PFM_NPX_CLI}') return npxCliPath;
      if (argument === '${PFM_CLAUDE_AUTH_INIT_SCRIPT}') return authInitScriptPath;
      if (argument === '${PFM_CLAUDE_ALLOWED_ORIGIN}') return origin;
      return argument;
    });
  }
  if (/\$\{PFM_/u.test(JSON.stringify(config))) {
    throw new Error('MCP_CONFIG_INVALID: unresolved PFM environment placeholder.');
  }
  return config;
}

async function fetchWithTimeout(url, init) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function ensureLocalServer(baseUrl) {
  let response;
  try {
    response = await fetchWithTimeout(baseUrl, { method: 'GET', redirect: 'manual' });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`LOCAL_SERVER_UNREACHABLE: ${baseUrl} (${message})`);
  }
  if (response.status >= 500) {
    throw new Error(`LOCAL_SERVER_UNHEALTHY: ${baseUrl} returned HTTP ${response.status}.`);
  }
}

async function loadCredentials() {
  const envPath = join(PROJECT_ROOT, '.env.local');
  let parsed;
  try {
    parsed = parseDotEnv(await readFile(envPath, 'utf8'));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`AUTH_ENV_UNAVAILABLE: ${envPath} (${message})`);
  }

  const userId = parsed.PFM_LOGIN_ID;
  const password = parsed.PFM_LOGIN_PASSWORD;
  if (!userId || !password) {
    throw new Error('AUTH_ENV_INCOMPLETE: PFM_LOGIN_ID and PFM_LOGIN_PASSWORD are required.');
  }
  return { userId, password };
}

async function requestBrowserToken(baseUrl) {
  const credentials = await loadCredentials();
  let response;
  try {
    response = await fetchWithTimeout(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(credentials),
    });
  } finally {
    credentials.userId = '';
    credentials.password = '';
  }

  if (!response.ok) {
    throw new Error(`AUTH_BOOTSTRAP_FAILED: login returned HTTP ${response.status}.`);
  }

  const payload = await response.json();
  if (typeof payload?.accessToken !== 'string' || payload.accessToken.length === 0) {
    throw new Error('AUTH_BOOTSTRAP_FAILED: login response did not include an access token.');
  }
  if (payload.user?.emailVerified !== true) {
    throw new Error('AUTH_BOOTSTRAP_FAILED: the QA account is not email-verified.');
  }

  const accessToken = payload.accessToken;
  payload.accessToken = '';
  payload.refreshToken = '';
  return accessToken;
}

async function createTemporaryBrowserConfig({ authInitScript, origin, npxCliPath }) {
  const directory = await mkdtemp(join(tmpdir(), AUTH_INIT_PREFIX));
  const filePath = join(directory, 'auth-init.js');
  const mcpConfigPath = join(directory, 'mcp-config.json');
  try {
    await writeFile(filePath, authInitScript, { encoding: 'utf8', mode: 0o600 });
    const template = JSON.parse(await readFile(MCP_CONFIG_PATH, 'utf8'));
    const resolvedConfig = resolveBrowserMcpConfig(template, {
      nodeExecutable: process.execPath,
      npxCliPath,
      authInitScriptPath: filePath,
      origin,
    });
    await writeFile(mcpConfigPath, `${JSON.stringify(resolvedConfig, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    });
    return { directory, filePath, mcpConfigPath };
  } catch (error) {
    if (existsSync(mcpConfigPath)) await unlink(mcpConfigPath);
    if (existsSync(filePath)) await unlink(filePath);
    if (existsSync(directory)) await rmdir(directory);
    throw error;
  }
}

async function removeTemporaryBrowserConfig(temporary) {
  if (!temporary) return;
  const resolvedTempRoot = `${resolve(tmpdir())}${sep}`;
  const resolvedDirectory = resolve(temporary.directory);
  if (
    !`${resolvedDirectory}${sep}`.startsWith(resolvedTempRoot)
    || !basename(resolvedDirectory).startsWith(AUTH_INIT_PREFIX)
    || resolve(temporary.filePath) !== join(resolvedDirectory, 'auth-init.js')
    || resolve(temporary.mcpConfigPath) !== join(resolvedDirectory, 'mcp-config.json')
  ) {
    throw new Error('Refusing to remove an unexpected auth bootstrap path.');
  }
  if (existsSync(temporary.filePath)) await unlink(temporary.filePath);
  if (existsSync(temporary.mcpConfigPath)) await unlink(temporary.mcpConfigPath);
  if (existsSync(resolvedDirectory)) await rmdir(resolvedDirectory);
}

function spawnClaude(executable, args, environment) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(executable, args, {
      cwd: PROJECT_ROOT,
      env: environment,
      shell: false,
      stdio: 'inherit',
      windowsHide: true,
    });
    child.once('error', (error) => {
      rejectPromise(new Error(`CLAUDE_CLI_UNAVAILABLE: ${error.message}`));
    });
    child.once('exit', (code, signal) => {
      if (signal) {
        rejectPromise(new Error(`CLAUDE_TERMINATED: signal ${signal}.`));
        return;
      }
      resolvePromise(code ?? 1);
    });
  });
}

function printHelp() {
  process.stdout.write(`Usage:
  npm run qa:claude-browser -- --route /simulation2 --task "검증할 행동"

Options:
  --base-url <url>  Local server URL (default: ${DEFAULT_BASE_URL})
  --route <path>    Local route (default: ${DEFAULT_ROUTE})
  --task <text>     Concrete QA task
  --skip-auth       Do not bootstrap the PFM test account
  --dry-run         Validate local configuration without login or Claude execution
  --help            Show this help

Environment:
  PFM_CLAUDE_EXECUTABLE  Absolute path to a native Claude Code executable
`);
}

export async function main(argv = process.argv.slice(2)) {
  const options = parseArguments(argv);
  if (options.help) {
    printHelp();
    return 0;
  }

  const target = normalizeLocalTarget(options.baseUrl, options.route);
  const executable = resolveClaudeExecutable();
  const npxCliPath = resolveNpxCliPath();
  if (!existsSync(MCP_CONFIG_PATH)) {
    throw new Error(`MCP_CONFIG_UNAVAILABLE: ${MCP_CONFIG_PATH}`);
  }

  if (options.dryRun) {
    const envExists = existsSync(join(PROJECT_ROOT, '.env.local'));
    process.stdout.write([
      'Claude browser QA dry run: PASS',
      `target=${target.targetUrl}`,
      `claude=${basename(executable)}`,
      `mcpConfig=${MCP_CONFIG_PATH}`,
      `mcpLauncher=${basename(npxCliPath)}`,
      'settingSources=project',
      'strictMcpConfig=true',
      `authBootstrap=${options.skipAuth ? 'skipped' : envExists ? 'configured' : 'missing-env'}`,
      '',
    ].join('\n'));
    return envExists || options.skipAuth ? 0 : 1;
  }

  await ensureLocalServer(target.baseUrl);
  let accessToken = options.skipAuth ? '' : await requestBrowserToken(target.baseUrl);
  let temporary;
  try {
    temporary = await createTemporaryBrowserConfig({
      authInitScript: createAuthInitScript({
        origin: target.origin,
        accessToken,
      }),
      origin: target.origin,
      npxCliPath,
    });
    accessToken = '';

    const prompt = buildClaudePrompt({ targetUrl: target.targetUrl, task: options.task });
    const args = buildClaudeArguments(prompt, temporary.mcpConfigPath);
    const environment = {
      ...process.env,
      ENABLE_CLAUDEAI_MCP_SERVERS: 'false',
      MCP_TIMEOUT: '60000',
      DISABLE_AUTOUPDATER: '1',
      DISABLE_TELEMETRY: '1',
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS: '1',
    };
    const exitCode = await spawnClaude(executable, args, environment);
    if (exitCode !== 0) {
      throw new Error(
        `CLAUDE_BROWSER_QA_FAILED: Claude exited with code ${exitCode}. `
        + 'When this runs under Codex, use approved external network execution; the sandbox cannot reach api.anthropic.com.',
      );
    }
    return 0;
  } finally {
    accessToken = '';
    await removeTemporaryBrowserConfig(temporary);
  }
}

const invokedAsScript = process.argv[1]
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (invokedAsScript) {
  main().then(
    (exitCode) => {
      process.exitCode = exitCode;
    },
    (error) => {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${message}\n`);
      process.exitCode = 1;
    },
  );
}

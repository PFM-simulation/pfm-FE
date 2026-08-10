import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import {
  buildClaudeArguments,
  buildClaudePrompt,
  createAuthInitScript,
  MCP_CONFIG_PATH,
  normalizeLocalTarget,
  parseArguments,
  parseDotEnv,
  resolveBrowserMcpConfig,
  resolveClaudeExecutable,
  resolveNpxCliPath,
} from './run-claude-browser-qa.mjs';

test('accepts localhost targets and rejects non-local or credentialed targets', () => {
  assert.deepEqual(normalizeLocalTarget('http://localhost:3000', '/simulation2?job=1'), {
    baseUrl: 'http://localhost:3000',
    origin: 'http://localhost:3000',
    route: '/simulation2?job=1',
    targetUrl: 'http://localhost:3000/simulation2?job=1',
  });
  assert.throws(
    () => normalizeLocalTarget('https://pfm.cmsl-kookmin.com', '/simulation2'),
    /must use http:\/\/localhost/u,
  );
  assert.throws(
    () => normalizeLocalTarget('http://user:secret@localhost:3000', '/simulation2'),
    /must not contain credentials/u,
  );
});

test('parses dotenv key-value entries', () => {
  assert.deepEqual(
    parseDotEnv(`
# comment
PFM_LOGIN_ID="qa-user"
export PFM_LOGIN_PASSWORD='qa-password'
IGNORED_WITH_COMMENT=value # note
`),
    {
      PFM_LOGIN_ID: 'qa-user',
      PFM_LOGIN_PASSWORD: 'qa-password',
      IGNORED_WITH_COMMENT: 'value',
    },
  );
});

test('limits auth bootstrap to the exact local origin and stores no refresh token', () => {
  const script = createAuthInitScript({
    origin: 'http://localhost:3000',
    accessToken: 'access-secret',
  });
  assert.match(script, /window\.location\.origin !== allowedOrigin/u);
  assert.match(script, /access_token/u);
  assert.doesNotMatch(script, /refresh_token/u);
});

test('puts the prompt immediately after -p and isolates Claude settings and tools', () => {
  const prompt = buildClaudePrompt({
    targetUrl: 'http://localhost:3000/simulation2',
    task: '타임스텝 전환을 검증하라.',
  });
  const args = buildClaudeArguments(prompt, 'project-mcp.json');

  assert.equal(args[0], '-p');
  assert.equal(args[1], prompt);
  assert.ok(args.includes('--strict-mcp-config'));
  assert.equal(args[args.indexOf('--setting-sources') + 1], 'project');
  assert.equal(args[args.indexOf('--mcp-config') + 1], 'project-mcp.json');
  assert.equal(args[args.indexOf('--tools') + 1], 'mcp__playwright__*,mcp__chrome-devtools__*');
  assert.equal(args[args.indexOf('--allowedTools') + 1], 'mcp__playwright__*,mcp__chrome-devtools__*');
  assert.equal(args.includes('Read'), false);
});

test('parses dry-run and authentication flags', () => {
  assert.deepEqual(
    parseArguments(['--route', '/simulation2', '--task', 'cache QA', '--dry-run', '--skip-auth']),
    {
      baseUrl: 'http://localhost:3000',
      route: '/simulation2',
      task: 'cache QA',
      dryRun: true,
      skipAuth: true,
    },
  );
});

test('binds Playwright allowed origins to the validated runner target', async () => {
  const config = JSON.parse(await readFile(MCP_CONFIG_PATH, 'utf8'));
  for (const server of Object.values(config.mcpServers)) {
    assert.equal(server.command, 'node');
    assert.equal(server.args[0], '${PFM_NPX_CLI}');
  }
  const playwrightArgs = config.mcpServers.playwright.args;
  assert.equal(
    playwrightArgs[playwrightArgs.indexOf('--allowed-origins') + 1],
    '${PFM_CLAUDE_ALLOWED_ORIGIN}',
  );
});

test('uses an explicit native Claude executable when configured', () => {
  assert.equal(
    resolveClaudeExecutable({ PFM_CLAUDE_EXECUTABLE: process.execPath }, 'win32'),
    process.execPath,
  );
  assert.throws(
    () => resolveClaudeExecutable({ PFM_CLAUDE_EXECUTABLE: './missing-claude.exe' }, 'win32'),
    /configured executable does not exist/u,
  );
});

test('launches MCP packages through the native Node executable npx CLI', () => {
  assert.match(resolveNpxCliPath(), /node_modules[\\/]npm[\\/]bin[\\/]npx-cli\.js$/u);
});

test('resolves the temporary MCP config without environment placeholders', async () => {
  const template = JSON.parse(await readFile(MCP_CONFIG_PATH, 'utf8'));
  const config = resolveBrowserMcpConfig(template, {
    nodeExecutable: 'C:/node.exe',
    npxCliPath: 'C:/npm/bin/npx-cli.js',
    authInitScriptPath: 'C:/tmp/auth-init.js',
    origin: 'http://localhost:3000',
  });
  const serialized = JSON.stringify(config);

  assert.doesNotMatch(serialized, /\$\{PFM_/u);
  assert.equal(config.mcpServers.playwright.command, 'C:/node.exe');
  assert.equal(config.mcpServers.playwright.args[0], 'C:/npm/bin/npx-cli.js');
  assert.ok(config.mcpServers.playwright.args.includes('C:/tmp/auth-init.js'));
  assert.ok(config.mcpServers.playwright.args.includes('http://localhost:3000'));
});

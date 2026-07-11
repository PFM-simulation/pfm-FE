import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** @typedef {{ filePath: string, lineNumber: number, rule: string }} Finding */

const supportedArguments = new Set(['--include-untracked']);
const unknownArguments = process.argv
  .slice(2)
  .filter((argument) => !supportedArguments.has(argument));

if (unknownArguments.length > 0) {
  console.error('Plaintext credential guard received an unsupported argument.');
  process.exit(1);
}

const includeUntracked = process.argv.includes('--include-untracked');
const gitArguments = includeUntracked
  ? ['ls-files', '--cached', '--others', '--exclude-standard', '-z']
  : ['ls-files', '--cached', '-z'];
const gitResult = spawnSync(
  'git',
  gitArguments,
  {
    cwd: process.cwd(),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  },
);

if (gitResult.error || gitResult.status !== 0 || typeof gitResult.stdout !== 'string') {
  console.error('Plaintext credential guard could not enumerate repository files.');
  process.exit(1);
}

const repositoryFiles = gitResult.stdout.split('\0').filter(Boolean);
/** @type {Finding[]} */
const findings = [];

const privateKeyPattern = new RegExp(
  ['-----BEGIN ', '(?:(?:RSA|EC|DSA|OPENSSH) )?', 'PRIVATE KEY-----'].join(''),
);
const knownTokenPatterns = [
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /\bgh(?:p|o|u|s|r)_[A-Za-z0-9]{30,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
  /\bAIza[0-9A-Za-z_-]{30,}\b/,
  /\b(?:sk|rk)_(?:live|test)_[0-9A-Za-z]{16,}\b/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/,
];
const authorizationLiteralPattern =
  /\b(?:Bearer|Basic)\s+([A-Za-z0-9._~+/-]{12,}={0,2})/i;
const credentialUrlPattern =
  /\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^/\s@]+@/i;
const credentialKey =
  '(?:password|passwd|pwd|pw|secret|client[_-]?secret|api[_-]?key|access[_-]?token|refresh[_-]?token|auth[_-]?token|bearer[_-]?token|private[_-]?key|credentials?)';
const quotedCredentialPattern = new RegExp(
  `(?:["']?${credentialKey}["']?)\\s*[:=]\\s*(?:"([^"]*)"|'([^']*)'|\`([^\`]*)\`)`,
  'gi',
);
const plainCredentialPattern = new RegExp(
  `(?:["']?${credentialKey}["']?)\\s*[:=]\\s*([^\\s,;#}]+)`,
  'gi',
);
const plainCredentialExtensions = new Set([
  '.env',
  '.ini',
  '.properties',
  '.toml',
  '.yaml',
  '.yml',
]);

/**
 * @param {string} rawValue
 * @returns {boolean}
 */
function isApprovedPlaceholderOrDummy(rawValue) {
  const value = rawValue.trim();

  if (
    value.length === 0 ||
    /^(?:null|undefined|true|false|string|unknown)$/i.test(value) ||
    /^(?:\$\{[^}]+\}|<[^>]+>|\[[^\]]+\])$/.test(value) ||
    /^(?:process|import\.meta|Deno)\.env\b/.test(value)
  ) {
    return true;
  }

  const normalizedValue = value.toLowerCase();

  if (
    /(?:^|[-_.])(?:placeholder|redacted|masked|dummy|example|sample|fake|mock|fixture)(?:$|[-_.])/.test(
      normalizedValue,
    ) ||
    normalizedValue.includes('not-a-credential') ||
    normalizedValue.startsWith('unit-test-') ||
    /^(?:(?:new|old|valid|invalid|strong|weak)[-_]?)?passw(?:or|0r)d(?:[-_]?\d+)?[!@#$%^&*]*$/.test(
      normalizedValue,
    )
  ) {
    return true;
  }

  return (
    /^(?:(?:new|old|valid|invalid|expired)[-_])?(?:(?:jwt|opaque)[-_])?(?:access|refresh|auth|bearer|session|csrf|id|secret)?[-_]?(?:token|key)(?:[-_](?:value|one|two|\d+))?$/.test(
      normalizedValue,
    ) ||
    /^(?:new[-_]access|access[-_]\d+|refresh[-_]\d+)$/.test(
      normalizedValue,
    )
  );
}

/**
 * @param {string} filePath
 * @param {number} lineNumber
 * @param {string} rule
 * @returns {void}
 */
function addFinding(filePath, lineNumber, rule) {
  findings.push({
    filePath: filePath.replaceAll('\\', '/').replace(/[\r\n]/g, '?'),
    lineNumber,
    rule,
  });
}

/**
 * @param {string} filePath
 * @param {string} line
 * @param {number} lineNumber
 * @param {string} extension
 * @returns {void}
 */
function scanLine(filePath, line, lineNumber, extension) {
  if (privateKeyPattern.test(line)) {
    addFinding(filePath, lineNumber, 'PRIVATE_KEY');
  }

  if (knownTokenPatterns.some((tokenPattern) => tokenPattern.test(line))) {
    addFinding(filePath, lineNumber, 'KNOWN_TOKEN');
  }

  const authorizationMatch = line.match(authorizationLiteralPattern);
  if (
    authorizationMatch &&
    !isApprovedPlaceholderOrDummy(authorizationMatch[1])
  ) {
    addFinding(filePath, lineNumber, 'AUTHORIZATION_LITERAL');
  }

  if (credentialUrlPattern.test(line)) {
    addFinding(filePath, lineNumber, 'CREDENTIAL_URL');
  }

  quotedCredentialPattern.lastIndex = 0;
  for (const match of line.matchAll(quotedCredentialPattern)) {
    const value = match[1] ?? match[2] ?? match[3] ?? '';

    if (!isApprovedPlaceholderOrDummy(value)) {
      addFinding(filePath, lineNumber, 'CREDENTIAL_LITERAL');
    }
  }

  if (!plainCredentialExtensions.has(extension)) {
    return;
  }

  plainCredentialPattern.lastIndex = 0;
  for (const match of line.matchAll(plainCredentialPattern)) {
    const value = match[1] ?? '';

    if (!isApprovedPlaceholderOrDummy(value)) {
      addFinding(filePath, lineNumber, 'CREDENTIAL_LITERAL');
    }
  }
}

for (const repositoryFile of repositoryFiles) {
  const absolutePath = path.resolve(process.cwd(), repositoryFile);
  let fileStat;

  try {
    fileStat = lstatSync(absolutePath);
  } catch {
    addFinding(repositoryFile, 0, 'SCAN_ERROR');
    continue;
  }

  if (!fileStat.isFile()) {
    continue;
  }

  let fileBuffer;

  try {
    fileBuffer = readFileSync(absolutePath);
  } catch {
    addFinding(repositoryFile, 0, 'SCAN_ERROR');
    continue;
  }

  if (fileBuffer.includes(0)) {
    continue;
  }

  const extension = path.extname(repositoryFile).toLowerCase();
  const lines = fileBuffer.toString('utf8').split(/\r?\n/);

  for (const [lineIndex, line] of lines.entries()) {
    scanLine(repositoryFile, line, lineIndex + 1, extension);
  }
}

for (const finding of findings) {
  console.error(
    `${finding.filePath}:${finding.lineNumber}:${finding.rule}`,
  );
}

if (findings.length > 0) {
  console.error(`Plaintext credential guard failed (${findings.length} finding(s)).`);
  process.exit(1);
}

console.log(
  `Plaintext credential guard passed (${repositoryFiles.length} ${includeUntracked ? 'tracked/untracked' : 'tracked'} repository file(s) checked).`,
);

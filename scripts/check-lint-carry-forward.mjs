import { execFileSync } from 'node:child_process';
import path from 'node:path';

/**
 * @typedef {{
 *   filePath: string;
 *   messages: Array<{
 *     line?: number;
 *     column?: number;
 *     ruleId: string | null;
 *     severity: 0 | 1 | 2;
 *     message: string;
 *   }>;
 * }} EslintResult
 */

function runEslintJson() {
  try {
    return execFileSync(
      process.execPath,
      ['node_modules/eslint/bin/eslint.js', '.', '--format', 'json'],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
  } catch (error) {
    const stdout = getErrorStdout(error);

    if (stdout.trim().length > 0) {
      return stdout;
    }

    throw error;
  }
}

/**
 * @param {unknown} error
 */
function getErrorStdout(error) {
  if (typeof error !== 'object' || error === null || !('stdout' in error)) {
    return '';
  }

  const { stdout } = error;

  if (typeof stdout === 'string') {
    return stdout;
  }

  if (stdout instanceof Buffer) {
    return stdout.toString('utf8');
  }

  return '';
}

/**
 * @param {string} filePath
 */
function toRepoPath(filePath) {
  return path.relative(process.cwd(), filePath).replaceAll(path.sep, '/');
}

const eslintOutput = runEslintJson();
/** @type {EslintResult[]} */
const results = JSON.parse(eslintOutput);
const lintMessages = [];
let errorCount = 0;
let warningCount = 0;

for (const result of results) {
  const repoPath = toRepoPath(result.filePath);

  for (const message of result.messages) {
    if (message.severity !== 1 && message.severity !== 2) {
      continue;
    }

    if (message.severity === 2) {
      errorCount += 1;
    } else {
      warningCount += 1;
    }

    lintMessages.push({
      repoPath,
      line: message.line,
      column: message.column,
      ruleId: message.ruleId ?? '<unknown>',
      message: message.message,
    });
  }
}

const problemCount = errorCount + warningCount;

if (problemCount > 0) {
  console.error('Lint carry-forward check failed: global lint must remain clean.');
  console.error(`Observed ${problemCount} problems (${errorCount} errors, ${warningCount} warnings).`);

  lintMessages.forEach((message) => {
    console.error(
      `- ${message.repoPath}:${message.line}:${message.column} ${message.ruleId} ${message.message}`,
    );
  });

  process.exit(1);
}

console.log('Lint carry-forward check passed.');
console.log('Observed 0 lint problems; no carry-forward lint debt remains.');

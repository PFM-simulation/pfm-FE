import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const SOURCE_FILE_PATTERN = /^(?:app|api|components|hooks|lib|utils)\/.+\.(?:cjs|js|mjs|ts|tsx)$/;
const TEST_FILE_PATTERN = /(?:^|\/)(?:__tests__\/|.+\.(?:spec|test)\.(?:cjs|js|mjs|ts|tsx)$)/;
const LINT_FILE_PATTERN = /\.(?:cjs|js|mjs|ts|tsx)$/;
const LINT_BATCH_SIZE = 30;

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const requestedMode = process.argv
  .slice(2)
  .find((argument) => argument.startsWith('--mode='))
  ?.slice('--mode='.length);

if (requestedMode && !['auto', 'new-feature', 'maintenance'].includes(requestedMode)) {
  console.error(`Unknown regression mode: ${requestedMode}`);
  process.exit(1);
}

function run(command, commandArgs, options = {}) {
  const printable = [command, ...commandArgs].join(' ');
  console.log(`\n==> ${printable}`);

  if (dryRun) {
    return;
  }

  const result = spawnSync(command, commandArgs, {
    cwd: ROOT,
    env: { ...process.env, ...(options.env ?? {}) },
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(`Regression check failed to start: ${printable}`);
    console.error(result.error);
    process.exit(1);
  }

  if (result.status !== 0) {
    console.error(`Regression check failed: ${printable}`);
    process.exit(result.status ?? 1);
  }
}

function captureGitLines(commandArgs) {
  const result = spawnSync('git', commandArgs, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  if (result.status !== 0) {
    console.error(result.stderr || `git ${commandArgs.join(' ')} failed.`);
    process.exit(result.status ?? 1);
  }

  return result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function collectChanges() {
  const tracked = captureGitLines(['diff', '--name-status', '--no-renames', 'HEAD'])
    .map((line) => {
      const [status, ...pathParts] = line.split('\t');
      return { status: status[0], path: pathParts.join('\t').replaceAll('\\', '/') };
    });
  const untracked = captureGitLines(['ls-files', '--others', '--exclude-standard'])
    .map((path) => ({ status: 'A', path: path.replaceAll('\\', '/') }));

  return [...tracked, ...untracked]
    .filter(({ path }) => path.length > 0)
    .filter(
      (change, index, changes) =>
        changes.findIndex(
          (candidate) => candidate.status === change.status && candidate.path === change.path,
        ) === index,
    );
}

function isNewFeatureSource({ status, path }) {
  return status === 'A' && SOURCE_FILE_PATTERN.test(path) && !TEST_FILE_PATTERN.test(path);
}

function existingChangedLintFiles(changes) {
  return changes
    .filter(({ status, path }) => status !== 'D' && LINT_FILE_PATTERN.test(path))
    .map(({ path }) => path)
    .filter((path) => existsSync(path));
}

function chunks(values, size) {
  const result = [];
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }
  return result;
}

const changes = collectChanges();
const addedFeatureFiles = changes.filter(isNewFeatureSource).map(({ path }) => path);
const mode =
  requestedMode && requestedMode !== 'auto'
    ? requestedMode
    : addedFeatureFiles.length > 0
      ? 'new-feature'
      : 'maintenance';

console.log(`Regression mode: ${mode}`);
console.log(`Changed paths: ${changes.length}`);

if (mode === 'new-feature') {
  if (addedFeatureFiles.length > 0) {
    console.log('New feature source files:');
    addedFeatureFiles.forEach((path) => console.log(`- ${path}`));
  } else {
    console.log('Full regression mode was explicitly requested.');
  }
} else {
  console.log('No newly added production source file was detected.');
}

run('git', ['diff', '--check', 'HEAD']);

if (mode === 'new-feature') {
  run(process.execPath, ['node_modules/eslint/bin/eslint.js', '.']);
  run(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit']);
  run(process.execPath, ['node_modules/next/dist/bin/next', 'build'], {
    env: {
      NEXT_PUBLIC_PFM_API_URL:
        process.env.NEXT_PUBLIC_PFM_API_URL ||
        process.env.NEXT_PUBLIC_PFM_API_BASE_URL ||
        'https://example.invalid',
      NEXT_PUBLIC_EMAILJS_SERVICE_ID:
        process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID || 'regression-emailjs-service',
      NEXT_PUBLIC_EMAILJS_TEMPLATE_ID:
        process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID || 'regression-emailjs-template',
      NEXT_PUBLIC_EMAILJS_PUBLIC_KEY:
        process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY || 'regression-emailjs-public-key',
    },
  });
} else {
  const lintFiles = existingChangedLintFiles(changes);
  for (const batch of chunks(lintFiles, LINT_BATCH_SIZE)) {
    run(process.execPath, ['node_modules/eslint/bin/eslint.js', ...batch]);
  }

  if (lintFiles.length === 0) {
    console.log('No changed source file requires linting.');
  }
}

console.log(`\nRegression check passed in ${mode} mode.`);

import { spawnSync } from 'node:child_process';

const guardScripts = [
  {
    label: 'test:secrets',
    command: process.execPath,
    args: ['scripts/check-plaintext-credentials.mjs'],
  },
  {
    label: 'test:api-docs',
    command: process.execPath,
    args: ['scripts/check-api-docs-consistency.mjs'],
  },
  {
    label: 'test:approval-gates',
    command: process.execPath,
    args: ['scripts/check-approval-gated-diffs.mjs'],
  },
  {
    label: 'test:lint-carry-forward',
    command: process.execPath,
    args: ['scripts/check-lint-carry-forward.mjs'],
  },
  {
    label: 'test:change-groups',
    command: process.execPath,
    args: ['scripts/check-refactoring-change-groups.mjs'],
  },
  {
    label: 'test:change-groups:checklist',
    command: process.execPath,
    args: ['scripts/check-refactoring-change-groups.mjs', '--checklist'],
  },
  {
    label: 'test:change-groups:json',
    command: process.execPath,
    args: ['scripts/check-refactoring-change-groups.mjs', '--json'],
  },
  {
    label: 'test:change-groups:commands',
    command: process.execPath,
    args: ['scripts/check-refactoring-change-groups.mjs', '--commands'],
  },
  {
    label: 'test:diff-check',
    command: 'git',
    args: ['diff', '--check'],
  },
  {
    label: 'test:circular',
    command: process.execPath,
    args: ['scripts/check-circular-imports.mjs'],
  },
  {
    label: 'test:strict-scope',
    command: process.execPath,
    args: [
      'node_modules/typescript/bin/tsc',
      '--project',
      'tsconfig.strict-scope.json',
      '--pretty',
      'false',
    ],
  },
  {
    label: 'test:strict-scope-coverage',
    command: process.execPath,
    args: ['scripts/check-strict-scope-coverage.mjs'],
  },
  {
    label: 'test:route-smoke',
    command: process.execPath,
    args: ['scripts/check-local-route-smoke.mjs'],
  },
];

for (const guardScript of guardScripts) {
  console.log('');
  console.log(`==> ${guardScript.label}`);

  const result = spawnSync(guardScript.command, guardScript.args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(`W12 guard failed to start: ${guardScript.label}`);
    console.error(result.error);
    process.exit(1);
  }

  if (result.status !== 0) {
    console.error(`W12 guard failed: ${guardScript.label}`);
    process.exit(result.status ?? 1);
  }
}

console.log('');
console.log(`W12 guard suite passed (${guardScripts.length} checks).`);

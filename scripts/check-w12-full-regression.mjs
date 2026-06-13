import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const DUMMY_SUPABASE_URL = 'https://example.supabase.co';
const DUMMY_SUPABASE_ANON_KEY = 'test-anon-key';
const DUMMY_EMAILJS_SERVICE_ID = 'test-emailjs-service';
const DUMMY_EMAILJS_TEMPLATE_ID = 'test-emailjs-template';
const DUMMY_EMAILJS_PUBLIC_KEY = 'test-emailjs-public-key';

const fullRegressionChecks = [
  {
    label: 'typecheck:root',
    command: process.execPath,
    args: ['node_modules/typescript/bin/tsc', '--noEmit'],
  },
  {
    label: 'test:run',
    command: process.execPath,
    args: ['node_modules/vitest/vitest.mjs', 'run'],
  },
  {
    label: 'test:coverage',
    command: process.execPath,
    args: ['node_modules/vitest/vitest.mjs', 'run', '--coverage'],
  },
  {
    label: 'test:boundaries',
    command: process.execPath,
    args: ['scripts/check-pfm-api-boundaries.mjs'],
  },
  {
    label: 'build',
    command: process.execPath,
    args: ['node_modules/next/dist/bin/next', 'build'],
    env: {
      NEXT_PUBLIC_SUPABASE_URL:
        process.env.NEXT_PUBLIC_SUPABASE_URL || DUMMY_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY:
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DUMMY_SUPABASE_ANON_KEY,
      NEXT_PUBLIC_EMAILJS_SERVICE_ID:
        process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID || DUMMY_EMAILJS_SERVICE_ID,
      NEXT_PUBLIC_EMAILJS_TEMPLATE_ID:
        process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID || DUMMY_EMAILJS_TEMPLATE_ID,
      NEXT_PUBLIC_EMAILJS_PUBLIC_KEY:
        process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY || DUMMY_EMAILJS_PUBLIC_KEY,
    },
  },
  {
    label: 'test:w12-guards',
    command: process.execPath,
    args: ['scripts/check-w12-guards.mjs'],
  },
];

/**
 * @param {string} relativePath
 */
function assertLocalToolExists(relativePath) {
  const absolutePath = path.join(process.cwd(), relativePath);
  if (!existsSync(absolutePath)) {
    throw new Error(`Missing local tool: ${relativePath}`);
  }
}

assertLocalToolExists('node_modules/typescript/bin/tsc');
assertLocalToolExists('node_modules/vitest/vitest.mjs');
assertLocalToolExists('node_modules/next/dist/bin/next');

for (const check of fullRegressionChecks) {
  console.log('');
  console.log(`==> ${check.label}`);

  const result = spawnSync(check.command, check.args, {
    cwd: process.cwd(),
    env: {
      ...process.env,
      ...(check.env ?? {}),
    },
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(`W12 full regression failed to start: ${check.label}`);
    console.error(result.error);
    process.exit(1);
  }

  if (result.status !== 0) {
    console.error(`W12 full regression failed: ${check.label}`);
    process.exit(result.status ?? 1);
  }
}

console.log('');
console.log(`W12 full regression passed (${fullRegressionChecks.length} checks).`);

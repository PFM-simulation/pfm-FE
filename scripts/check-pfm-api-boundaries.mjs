import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();

const checks = [
  {
    file: 'components/pages/simulation/Simulation2Page.tsx',
    rules: [
      {
        label: 'Simulation2Page must not import apiRequest/authFetch directly',
        pattern: /import\s*\{[^}]*\b(apiRequest|authFetch)\b[^}]*\}\s*from\s*['"]@\/lib\/apiClient['"]/m,
      },
      {
        label: 'Simulation2Page must not call apiRequest/authFetch directly',
        pattern: /\b(apiRequest|authFetch)\s*\(/m,
      },
      {
        label: 'Simulation2Page must not hard-code backend resource endpoints',
        pattern: /['"`]\/api\/v1\/(?:results|visualizations|jobs|simulations)\b/m,
      },
      {
        label: 'Simulation2Page must not create WebSocket URLs inline',
        pattern: /new\s+WebSocket\s*\(\s*['"`]/m,
      },
      {
        label: 'Simulation2Page unload cleanup must use keepalive helper instead of raw fetch',
        pattern: /\bfetch\s*\(\s*['"`]?\$\{[^)]*visualizations/m,
      },
    ],
  },
  {
    file: 'components/pages/simulation/PFMSimulationPage.tsx',
    rules: [
      {
        label: 'PFMSimulationPage must not import apiRequest/authFetch directly',
        pattern: /import\s*\{[^}]*\b(apiRequest|authFetch)\b[^}]*\}\s*from\s*['"]@\/lib\/apiClient['"]/m,
      },
      {
        label: 'PFMSimulationPage must not call apiRequest/authFetch directly',
        pattern: /\b(apiRequest|authFetch)\s*\(/m,
      },
      {
        label: 'PFMSimulationPage must not use raw fetch for PFM backend calls',
        pattern: /\bfetch\s*\(/m,
      },
    ],
  },
];

const failures = [];

for (const check of checks) {
  const content = readFileSync(join(root, check.file), 'utf8');

  for (const rule of check.rules) {
    if (rule.pattern.test(content)) {
      failures.push(`${check.file}: ${rule.label}`);
    }
  }
}

if (failures.length > 0) {
  console.error('PFM API boundary check failed:');
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log('PFM API boundary check passed.');

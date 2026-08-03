import { existsSync, readFileSync } from 'node:fs';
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
  // PFMSimulationPage.tsx 검사는 해당 파일이 도달 불가 상태로 삭제되면서 함께 제거됐다.
];

const failures = [];

for (const check of checks) {
  const absolutePath = join(root, check.file);

  // 검사 대상이 사라지면 ENOENT 스택 대신 원인을 집어서 실패한다.
  if (!existsSync(absolutePath)) {
    failures.push(`${check.file}: 검사 대상 파일이 없다. 삭제되었다면 이 스크립트의 checks 목록에서도 함께 제거해야 한다.`);
    continue;
  }

  const content = readFileSync(absolutePath, 'utf8');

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

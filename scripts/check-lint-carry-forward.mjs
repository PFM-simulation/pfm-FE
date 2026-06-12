import { execFileSync } from 'node:child_process';
import path from 'node:path';

const MAX_ERROR_COUNT = 72;
const MAX_WARNING_COUNT = 40;
const MAX_PROBLEM_COUNT = 112;

const expectedRuleCountsByPath = new Map(
  Object.entries({
    'components/ResearchPageTemplate.tsx': {
      '@typescript-eslint/no-explicit-any': 1,
      'react-hooks/exhaustive-deps': 1,
      '@next/next/no-img-element': 1,
    },
    'components/pages/AdminPage.tsx': {
      '@typescript-eslint/no-explicit-any': 5,
      'prefer-const': 1,
    },
    'components/pages/AdminPage2.tsx': {
      '@typescript-eslint/no-unused-vars': 1,
      '@typescript-eslint/no-explicit-any': 4,
    },
    'components/pages/AlumniPage.tsx': {
      '@typescript-eslint/no-unused-vars': 1,
      '@typescript-eslint/no-explicit-any': 1,
      'react/no-unescaped-entities': 2,
    },
    'components/pages/ContactPage.tsx': {
      '@typescript-eslint/no-unused-vars': 1,
    },
    'components/pages/EditAlumniPage.tsx': {
      '@typescript-eslint/no-explicit-any': 1,
    },
    'components/pages/EditGalleryPage.tsx': {
      '@typescript-eslint/no-explicit-any': 2,
      '@typescript-eslint/no-unused-vars': 2,
      '@next/next/no-img-element': 1,
    },
    'components/pages/EditHomePageForm.tsx': {
      '@typescript-eslint/no-explicit-any': 6,
    },
    'components/pages/EditIntroductionPageForm.tsx': {
      '@typescript-eslint/no-explicit-any': 7,
    },
    'components/pages/EditMemberPage.tsx': {
      '@typescript-eslint/no-explicit-any': 1,
      '@next/next/no-img-element': 1,
    },
    'components/pages/EditNoticePage.tsx': {
      '@typescript-eslint/no-explicit-any': 2,
      '@typescript-eslint/no-unused-vars': 2,
      'prefer-const': 1,
    },
    'components/pages/EditPageContentForm.tsx': {
      '@typescript-eslint/no-unused-vars': 5,
      '@typescript-eslint/no-explicit-any': 10,
      'prefer-const': 1,
      'react/no-unescaped-entities': 2,
    },
    'components/pages/EditPopupPage.tsx': {
      '@typescript-eslint/no-explicit-any': 2,
      'react/no-unescaped-entities': 2,
    },
    'components/pages/EditProjectPage.tsx': {
      '@typescript-eslint/no-explicit-any': 1,
      '@next/next/no-img-element': 1,
    },
    'components/pages/EditPublicationPage.tsx': {
      '@typescript-eslint/no-explicit-any': 1,
      '@next/next/no-img-element': 1,
    },
    'components/pages/GalleryBoardPage.tsx': {
      '@typescript-eslint/no-explicit-any': 1,
    },
    'components/pages/GalleryListPage.tsx': {
      '@typescript-eslint/no-unused-vars': 2,
      'prefer-const': 1,
      '@next/next/no-img-element': 1,
    },
    'components/pages/HomePage.tsx': {
      '@typescript-eslint/no-unused-vars': 2,
      '@typescript-eslint/no-explicit-any': 7,
      '@next/next/no-img-element': 4,
    },
    'components/pages/IntroductionPage.tsx': {
      '@typescript-eslint/no-explicit-any': 2,
    },
    'components/pages/LegacyLoginPage.tsx': {
      '@typescript-eslint/no-unused-vars': 1,
    },
    'components/pages/MembersPage.tsx': {
      '@typescript-eslint/no-unused-vars': 1,
      '@next/next/no-img-element': 1,
    },
    'components/pages/NewsPage.tsx': {
      'prefer-const': 1,
      '@typescript-eslint/no-unused-expressions': 2,
    },
    'components/pages/NoticeBoardPage.tsx': {
      'react-hooks/exhaustive-deps': 1,
      '@typescript-eslint/no-explicit-any': 1,
    },
    'components/pages/PFMSimulationPage.tsx': {
      '@typescript-eslint/no-explicit-any': 2,
      '@typescript-eslint/no-unused-vars': 1,
    },
    'components/pages/ProfessorPage.tsx': {
      'react/no-unescaped-entities': 1,
      '@next/next/no-img-element': 1,
    },
    'components/pages/ProjectsPage.tsx': {
      '@next/next/no-img-element': 1,
    },
    'components/pages/PublicationsPage.tsx': {
      '@typescript-eslint/no-unused-vars': 1,
      '@next/next/no-img-element': 1,
    },
    'components/pages/SimulationPage.tsx': {
      '@typescript-eslint/no-explicit-any': 3,
      '@typescript-eslint/no-unused-vars': 1,
      '@next/next/no-img-element': 1,
    },
  }).map(([filePath, ruleCounts]) => [
    filePath,
    new Map(Object.entries(ruleCounts)),
  ]),
);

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
const unexpectedMessages = [];
const observedRuleCountsByPath = new Map();
let errorCount = 0;
let warningCount = 0;

for (const result of results) {
  const repoPath = toRepoPath(result.filePath);
  const expectedRuleCounts = expectedRuleCountsByPath.get(repoPath);

  for (const message of result.messages) {
    if (message.severity !== 1 && message.severity !== 2) {
      continue;
    }

    if (message.severity === 2) {
      errorCount += 1;
    } else {
      warningCount += 1;
    }

    const ruleId = message.ruleId ?? '<unknown>';
    const isAllowed = expectedRuleCounts?.has(ruleId) ?? false;

    if (!isAllowed) {
      unexpectedMessages.push({
        repoPath,
        line: message.line,
        column: message.column,
        ruleId,
        message: message.message,
      });
    }

    incrementObservedRuleCount(repoPath, ruleId);
  }
}

/**
 * @param {string} repoPath
 * @param {string} ruleId
 */
function incrementObservedRuleCount(repoPath, ruleId) {
  const ruleCounts =
    observedRuleCountsByPath.get(repoPath) ??
    new Map();

  observedRuleCountsByPath.set(repoPath, ruleCounts);
  ruleCounts.set(ruleId, (ruleCounts.get(ruleId) ?? 0) + 1);
}

const ruleCountOverages = [];

for (const [repoPath, expectedRuleCounts] of expectedRuleCountsByPath) {
  const observedRuleCounts = observedRuleCountsByPath.get(repoPath) ?? new Map();

  for (const [ruleId, expectedCount] of expectedRuleCounts) {
    const observedCount = observedRuleCounts.get(ruleId) ?? 0;

    if (observedCount > expectedCount) {
      ruleCountOverages.push({
        repoPath,
        ruleId,
        observedCount,
        expectedCount,
      });
    }
  }
}

const problemCount = errorCount + warningCount;
const exceedsBaseline =
  errorCount > MAX_ERROR_COUNT ||
  warningCount > MAX_WARNING_COUNT ||
  problemCount > MAX_PROBLEM_COUNT;

if (
  unexpectedMessages.length > 0 ||
  ruleCountOverages.length > 0 ||
  exceedsBaseline
) {
  console.error('Lint carry-forward check failed.');

  if (exceedsBaseline) {
    console.error(
      `Observed ${problemCount} problems (${errorCount} errors, ${warningCount} warnings), exceeding baseline ${MAX_PROBLEM_COUNT} problems (${MAX_ERROR_COUNT} errors, ${MAX_WARNING_COUNT} warnings).`,
    );
  }

  if (unexpectedMessages.length > 0) {
    console.error('Unexpected lint messages outside the carry-forward allowlist:');
    unexpectedMessages.forEach((message) => {
      console.error(
        `- ${message.repoPath}:${message.line}:${message.column} ${message.ruleId} ${message.message}`,
      );
    });
  }

  if (ruleCountOverages.length > 0) {
    console.error('Carry-forward lint counts exceeded recorded per-file rule baselines:');
    ruleCountOverages.forEach((overage) => {
      console.error(
        `- ${overage.repoPath} ${overage.ruleId}: observed ${overage.observedCount}, baseline ${overage.expectedCount}`,
      );
    });
  }

  process.exit(1);
}

console.log('Lint carry-forward check passed.');
console.log(
  `Observed ${problemCount} problems (${errorCount} errors, ${warningCount} warnings), all within approved carry-forward paths/rules, per-file rule counts, and baseline totals.`,
);

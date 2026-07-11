import { execFileSync } from 'node:child_process';

const shouldListPaths = process.argv.includes('--list');
const shouldListChecklist = process.argv.includes('--checklist');
const shouldOutputJson = process.argv.includes('--json');
const shouldOutputCommands = process.argv.includes('--commands');
const GIT_ADD_CHUNK_SIZE = 16;

/**
 * @typedef {{
 *   id: string;
 *   patterns: RegExp[];
 *   checklist: string[];
 * }} ChangeGroup
 */

/**
 * @param {string[]} args
 */
function gitLines(args) {
  const output = execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });

  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .map(normalizeGitPath)
    .filter(Boolean);
}

/**
 * @param {string} filePath
 */
function normalizeGitPath(filePath) {
  return filePath.replaceAll('\\', '/');
}

const changedPaths = [
  ...gitLines(['diff', '--name-only']),
  ...gitLines(['diff', '--cached', '--name-only']),
  ...gitLines(['ls-files', '--others', '--exclude-standard']),
];

const uniqueChangedPaths = [...new Set(changedPaths)].sort();

/** @type {ChangeGroup[]} */
const groups = [
  {
    id: 'w0-w12-verification',
    checklist: [
      'npm.cmd run test:secrets',
      'npm.cmd run test:api-docs',
      'npm.cmd run test:circular',
      'npm.cmd run test:route-smoke',
      'npm.cmd run test:approval-gates',
      'npm.cmd run test:change-groups',
      'npm.cmd run test:diff-check',
    ],
    patterns: [
      /^scripts\/check-(approval-gated-diffs|circular-imports|local-route-smoke|pfm-api-boundaries)\.mjs$/,
      /^scripts\/check-(api-docs-consistency|plaintext-credentials)\.mjs$/,
      /^scripts\/check-lint-carry-forward\.mjs$/,
      /^scripts\/check-refactoring-change-groups\.mjs$/,
      /^scripts\/check-strict-scope-coverage\.mjs$/,
      /^scripts\/check-w12-guards\.mjs$/,
      /^scripts\/check-w12-full-regression\.mjs$/,
      /^package(-lock)?\.json$/,
      /^testcode\/.+\.py$/,
      /^tsconfig\.strict-scope\.json$/,
    ],
  },
  {
    id: 'refactoring-docs',
    checklist: [
      'npm.cmd run test:w12-guards',
      'npm.cmd run test:change-groups:list',
      'npm.cmd run test:diff-check',
    ],
    patterns: [/^\.codex\/ref_docs\/refactoring\/.+\.md$/],
  },
  {
    id: 'components-structure-cleanup',
    checklist: [
      'npm.cmd run test:change-groups:list',
      'npm.cmd run test:diff-check',
      'npx.cmd tsc --noEmit --pretty false',
      'npm.cmd run lint',
    ],
    patterns: [
      /^app\/(layout|providers)\.tsx$/,
      /^app\/(page|contact\/page|forgot-password\/page|introduction\/page|publications\/page|reset-password\/page|viewer\/page)\.tsx$/,
      /^app\/board\/(gallery|news)(\/\[id\](\/edit)?)?\/page\.tsx$/,
      /^app\/cmsl2004(2)?\/page\.tsx$/,
      /^app\/people\/(alumni|members|professor)\/page\.tsx$/,
      /^app\/research\/(biodegradable|films|pfm)\/page\.tsx$/,
      /^components\/[^/]+(\.test)?\.(ts|tsx)$/,
      /^components\/pages\/[^/]+(\.test)?\.(ts|tsx)$/,
      /^components\/pages\/introduction\/.+\.tsx$/,
      /^components\/pages\/simulation2\/.+\.(ts|tsx)$/,
      /^components\/pages\/admin\/(AdminPage|AdminPage2)\.tsx$/,
      /^components\/pages\/admin\/AdminPage\/.+\.(ts|tsx|css)$/,
      /^components\/pages\/auth\/(ForgotPasswordPage|LegacyLoginPage)\.tsx$/,
      /^components\/pages\/board\/.+\.tsx$/,
      /^components\/pages\/cms\/.+\.tsx$/,
      /^components\/pages\/public\/(AlumniPage|BiodegradableAlloysPage|CastingAlloysPage|ContactPage|HomePage|IntroductionPage|MembersPage|ProfessorPage|ProjectsPage|PublicationsPage|RealScalePfmResearchPage|ThinFilmsPage)(\.test)?\.tsx$/,
      /^components\/pages\/public\/ContactPage\/.+\.(ts|tsx|css)$/,
      /^components\/pages\/simulation\/(PFMSimulationPage|SimulationPage)\.tsx$/,
      /^components\/simulation\/[^/]+(\.test)?\.(ts|tsx)$/,
      /^docs\/api\/frontend-backend-api-map\.md$/,
      /^docs\/api\/(backend-contract-coverage-audit-2026-07-11|endpoints|specification)\.md$/,
      /^docs\/architecture\/(architecture|component|flow|refactoring-gate-decisions-2026-06-13|refactoring-helper-boundaries|state)\.md$/,
      /^docs\/database\/schema\.md$/,
      /^docs\/performance-improvement-candidates-before-after-2026-06-16\.md$/,
      /^docs\/refactoring-improvement-analysis-2026-06-15\.md$/,
    ],
  },
  {
    id: 'w2-w3-api-dto-mappers',
    checklist: [
      'npm.cmd run test:run -- lib/api/admin.test.ts lib/api/chatSessions.test.ts lib/api/jobs.test.ts lib/api/results.test.ts lib/api/simulations.test.ts lib/api/visualizations.test.ts components/pages/simulation/simulation2/workflowHelpers.test.ts components/pages/simulation/simulation2/workflowMappers.test.ts components/pages/simulation/simulation2/simulationParameterMappers.test.ts',
      'npx.cmd tsc --noEmit',
      'npm.cmd run test:boundaries',
    ],
    patterns: [
      /^lib\/api\/(admin|chatSessions|cms|errors|http|jobs|results|sharedTypes|simulations|visualizations)(\.test)?\.ts$/,
      /^components\/pages\/simulation\/simulation2\/(simulationParameterMappers|workflowHelpers|workflowMappers|workflowTypes)(\.test)?\.tsx?$/,
    ],
  },
  {
    id: 's4-api-client-auth',
    checklist: [
      'npm.cmd run test:run -- lib/apiClient.test.ts lib/authTokenStorage.test.ts lib/auth.test.ts',
      'npm.cmd run test:strict-scope',
    ],
    patterns: [
      /^lib\/apiClient(\.test)?\.ts$/,
      /^lib\/auth(TokenStorage)?(\.test)?\.ts$/,
    ],
  },
  {
    id: 'simulation2-decomposition',
    checklist: [
      'npm.cmd run test:run -- components/pages/simulation/Simulation2Page.test.tsx components/pages/simulation/simulation2/jobMonitorSession.test.ts components/pages/simulation/simulation2/pfmAuthGate.test.tsx components/simulation/results/JobResultListCard.test.tsx components/simulation/sessions/SessionListCard.test.tsx components/simulation/sessions/SimulationListCard.test.tsx components/simulation/results/ResultExplorerPanel.test.tsx components/simulation/viewer/VisualizationControlBar.test.tsx',
      'npm.cmd run test:route-smoke',
      'npm.cmd run test:boundaries',
    ],
    patterns: [
      /^app\/(simulation2|pfm_chat\/login)\/page\.tsx$/,
      /^components\/pages\/simulation\/Simulation2Page(\.test)?\.tsx$/,
      /^components\/pages\/simulation\/simulation2\/.+\.(ts|tsx|css)$/,
      /^components\/simulation\/.+\.(ts|tsx|css)$/,
    ],
  },
  {
    id: 'admin-page3-decomposition',
    checklist: [
      'npm.cmd run test:run -- components/pages/admin/adminFormatters.test.ts components/pages/admin/adminUrlState.test.tsx components/pages/admin/adminGuardPresenters.test.tsx components/pages/admin/adminPanels.test.tsx components/pages/admin/adminPolling.test.ts lib/api/admin.test.ts',
      'npm.cmd run test:route-smoke',
      'npm.cmd run test:boundaries',
    ],
    patterns: [
      /^app\/cmsl20043\/page\.tsx$/,
      /^components\/pages\/admin\/AdminPage3\.tsx$/,
      /^components\/pages\/admin\/admin.+\.(ts|tsx)$/,
      /^lib\/api\/admin(\.test)?\.ts$/,
    ],
  },
  {
    id: 'q-w11-common-ui-hooks',
    checklist: [
      'npm.cmd run test:run -- hooks/use-mobile.test.tsx hooks/use-toast.test.tsx hooks/useCssVariables.test.tsx lib/utils.test.ts components/public-site/MemberDetailModal.test.tsx components/public-site/ImageCarousel.test.ts components/public-site/ResearchHighlightsSlider.test.tsx components/public-site/ResearchHighlightsSlider/ResearchHighlightsSlider.test.tsx',
      'npm.cmd run test:strict-scope',
      'npm.cmd run test:route-smoke',
    ],
    patterns: [
      /^components\/layout\/(Footer|Header|LanguageSwitcher|LanguageToggle|MobileNavigation|Navigation|ScrollToTop|ScrollToTopButton|SmoothScroll)(\.test)?\.(ts|tsx)$/,
      /^components\/providers\/LanguageProvider(\.test)?\.tsx$/,
      /^components\/public-site\/(ImageCarousel|MemberDetailModal|ProjectCard|ResearchHighlightsSlider|ResearchPageTemplate|ScrollAnimation|ScrollingFocusSection|SvgImageMorph|mediaItemKeys)(\.test)?\.(ts|tsx)$/,
      /^components\/public-site\/(ResearchHighlightsSlider|ScrollingFocusSection|SvgImageMorph)\/.+\.(ts|tsx|css)$/,
      /^components\/cms\/(CmsImage|SinglePopupDialog|SitePopup)(\.test)?\.tsx$/,
      /^components\/simulation\/sessions\/AIChatAssistant(\.test)?\.tsx$/,
      /^components\/simulation\/viewer\/VtkViewer(\.test)?\.tsx$/,
      /^components\/common\/.+\.(ts|tsx)$/,
      /^components\/pages\/auth\/(LoginPage|ResetPasswordPage)(\.test)?\.tsx$/,
      /^components\/pages\/simulation\/VtiViewerPage(\.test)?\.tsx$/,
      /^components\/pages\/public\/introduction\/.+\.(ts|tsx|css)$/,
      /^components\/reactbits\/.+\.(ts|tsx|css)$/,
      /^components\/ui\/.+\.(ts|tsx|css)$/,
      /^hooks\/.+(\.test)?\.tsx?$/,
      /^lib\/utils(\.test)?\.ts$/,
    ],
  },
  {
    id: 'w11-js-route-config-docs',
    checklist: [
      'npm.cmd run test:run -- api/chat.test.ts lib/api/legacyAdapters.test.ts',
      'npm.cmd run build',
      'npm.cmd run test:strict-scope',
    ],
    patterns: [
      /^app\/api\/v1\/\[\.\.\.path\]\/route(\.test)?\.ts$/,
      /^api\/chat(\.test)?\.(js|ts)$/,
      /^lib\/api\/legacy(AiChat|Adapters|Simulation)(\.test)?\.ts$/,
      /^declarations\.d\.ts$/,
      /^docs\/architecture\/(directory|query-policy)\.md$/,
      /^eslint\.config\.mjs$/,
      /^next\.config\.ts$/,
      /^tailwind\.config\.ts$/,
      /^types\.ts$/,
      /^vitest\.(config|setup)\.ts$/,
      /^tsconfig\.json$/,
    ],
  },
];

const finalChecklist = [
  'npm.cmd run test:w12-full',
  'npm.cmd run test:w12-guards',
  'npm.cmd run test:change-groups:checklist',
  'npm.cmd run test:change-groups:commands',
  'npm.cmd run test:change-groups:json',
  'npm.cmd run test:strict-scope-coverage',
  'npm.cmd run test:diff-check',
];

/** @type {Array<[string, string]>} */
const expectedGroupSamples = [
  ['package.json', 'w0-w12-verification'],
  ['scripts/check-plaintext-credentials.mjs', 'w0-w12-verification'],
  ['testcode/patch_backend.py', 'w0-w12-verification'],
  ['scripts/check-approval-gated-diffs.mjs', 'w0-w12-verification'],
  ['scripts/check-strict-scope-coverage.mjs', 'w0-w12-verification'],
  ['.codex/ref_docs/refactoring/w12-completion-audit.md', 'refactoring-docs'],
  ['lib/api/admin.ts', 'w2-w3-api-dto-mappers'],
  ['lib/api/cms.ts', 'w2-w3-api-dto-mappers'],
  ['components/pages/simulation/simulation2/workflowTypes.ts', 'w2-w3-api-dto-mappers'],
  ['lib/apiClient.ts', 's4-api-client-auth'],
  ['app/board/news/page.tsx', 'components-structure-cleanup'],
  ['components/pages/board/EditNoticePage.tsx', 'components-structure-cleanup'],
  ['docs/api/endpoints.md', 'components-structure-cleanup'],
  ['docs/database/schema.md', 'components-structure-cleanup'],
  ['app/simulation2/page.tsx', 'simulation2-decomposition'],
  ['components/simulation/sessions/SessionListCard.tsx', 'simulation2-decomposition'],
  ['app/cmsl20043/page.tsx', 'admin-page3-decomposition'],
  ['components/pages/admin/adminUrlState.ts', 'admin-page3-decomposition'],
  ['components/layout/Header.tsx', 'q-w11-common-ui-hooks'],
  ['components/public-site/ResearchPageTemplate.tsx', 'q-w11-common-ui-hooks'],
  ['components/ui/button.tsx', 'q-w11-common-ui-hooks'],
  ['api/chat.js', 'w11-js-route-config-docs'],
  ['app/api/v1/[...path]/route.test.ts', 'w11-js-route-config-docs'],
  ['components/pages/public/HomePage.test.tsx', 'components-structure-cleanup'],
  ['next.config.ts', 'w11-js-route-config-docs'],
];

/** @type {string[]} */
const expectedUnassignedSamples = [];

const allowedOverlaps = [
  {
    pattern: /^lib\/api\/admin(\.test)?\.ts$/,
    groupIds: ['w2-w3-api-dto-mappers', 'admin-page3-decomposition'],
  },
  {
    pattern:
      /^components\/pages\/simulation\/simulation2\/(simulationParameterMappers|workflowHelpers|workflowMappers|workflowTypes)(\.test)?\.tsx?$/,
    groupIds: ['w2-w3-api-dto-mappers', 'simulation2-decomposition'],
  },
  {
    pattern: /^components\/simulation\/(sessions\/AIChatAssistant|viewer\/VtkViewer)(\.test)?\.tsx$/,
    groupIds: ['simulation2-decomposition', 'q-w11-common-ui-hooks'],
  },
  {
    pattern: /^components\/simulation\/[^/]+(\.test)?\.(ts|tsx)$/,
    groupIds: ['components-structure-cleanup', 'simulation2-decomposition'],
  },
];

/** @type {Array<[string, string[]]>} */
const expectedOverlapSamples = [
  [
    'lib/api/admin.ts',
    ['w2-w3-api-dto-mappers', 'admin-page3-decomposition'],
  ],
  [
    'lib/api/admin.test.ts',
    ['w2-w3-api-dto-mappers', 'admin-page3-decomposition'],
  ],
  [
    'components/pages/simulation/simulation2/workflowTypes.ts',
    ['w2-w3-api-dto-mappers', 'simulation2-decomposition'],
  ],
  [
    'components/pages/simulation/simulation2/workflowHelpers.test.ts',
    ['w2-w3-api-dto-mappers', 'simulation2-decomposition'],
  ],
];

/**
 * @param {string} filePath
 */
function getGroupId(filePath) {
  return getMatchingGroupIds(filePath)[0];
}

/**
 * @param {string} filePath
 */
function getMatchingGroupIds(filePath) {
  const normalizedPath = normalizeGitPath(filePath);
  return groups
    .filter((group) =>
      group.patterns.some((pattern) => pattern.test(normalizedPath)),
    )
    .map((group) => group.id);
}

/**
 * @param {string} filePath
 * @param {string[]} groupIds
 */
function isAllowedOverlap(filePath, groupIds) {
  const normalizedPath = normalizeGitPath(filePath);
  return allowedOverlaps.some(
    (overlap) =>
      overlap.pattern.test(normalizedPath) &&
      areStringArraysEqual(groupIds, overlap.groupIds),
  );
}

/**
 * @param {string[]} left
 * @param {string[]} right
 */
function areStringArraysEqual(left, right) {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

function assertGroupClassifier() {
  const mismatchedSamples = expectedGroupSamples.flatMap(
    ([filePath, expectedGroupId]) => {
      const actualGroupId = getGroupId(filePath);
      return actualGroupId === expectedGroupId
        ? []
        : [`${filePath}: expected ${expectedGroupId}, got ${actualGroupId ?? 'unassigned'}`];
    },
  );

  const falselyAssignedSamples = expectedUnassignedSamples.flatMap((filePath) => {
    const actualGroupId = getGroupId(filePath);
    return actualGroupId === undefined
      ? []
      : [`${filePath}: expected unassigned approval-gated path, got ${actualGroupId}`];
  });

  const mismatchedOverlapSamples = expectedOverlapSamples.flatMap(
    ([filePath, expectedGroupIds]) => {
      const actualGroupIds = getMatchingGroupIds(filePath);
      return areStringArraysEqual(actualGroupIds, expectedGroupIds)
        ? []
        : [
            `${filePath}: expected overlapping groups ${expectedGroupIds.join(', ')}, got ${actualGroupIds.join(', ') || 'none'}`,
          ];
    },
  );

  if (
    mismatchedSamples.length === 0 &&
    falselyAssignedSamples.length === 0 &&
    mismatchedOverlapSamples.length === 0
  ) {
    return;
  }

  console.error('Refactoring change group classifier self-test failed.');

  [
    ...mismatchedSamples,
    ...falselyAssignedSamples,
    ...mismatchedOverlapSamples,
  ].forEach((message) => {
    console.error(`- ${message}`);
  });

  process.exit(1);
}

assertGroupClassifier();
assertGitAddCommandBuilder();

const unassignedPaths = [];
const ambiguousPaths = [];
/** @type {Map<string, number>} */
const groupedCounts = new Map(groups.map((group) => [group.id, 0]));
/** @type {Map<string, string[]>} */
const groupedPaths = new Map(
  groups.map((group) => [group.id, /** @type {string[]} */ ([])]),
);

for (const filePath of uniqueChangedPaths) {
  const matchingGroupIds = getMatchingGroupIds(filePath);
  const groupId = matchingGroupIds[0];

  if (!groupId) {
    unassignedPaths.push(filePath);
    continue;
  }

  if (matchingGroupIds.length > 1 && !isAllowedOverlap(filePath, matchingGroupIds)) {
    ambiguousPaths.push({
      filePath,
      groupIds: matchingGroupIds,
    });
    continue;
  }

  groupedCounts.set(groupId, (groupedCounts.get(groupId) ?? 0) + 1);
  groupedPaths.get(groupId)?.push(filePath);
}

assertGitAddCommandCoverage();

if (unassignedPaths.length > 0 || ambiguousPaths.length > 0) {
  console.error('Refactoring change group check failed.');

  if (unassignedPaths.length > 0) {
    console.error('Unassigned changed paths:');
    unassignedPaths.forEach((filePath) => {
      console.error(`- ${filePath}`);
    });
  }

  if (ambiguousPaths.length > 0) {
    console.error('Changed paths with unapproved overlapping group ownership:');
    ambiguousPaths.forEach(({ filePath, groupIds }) => {
      console.error(`- ${filePath}: ${groupIds.join(', ')}`);
    });
  }

  process.exit(1);
}

function assertGitAddCommandBuilder() {
  const samplePaths = [
    'simple.ts',
    'path with spaces/file.ts',
    "path/with'apostrophe.ts",
  ];
  const [sampleCommand] = createGitAddCommandsForPaths(samplePaths);
  const expectedSampleCommand =
    "git add -- 'simple.ts' 'path with spaces/file.ts' 'path/with''apostrophe.ts'";

  if (sampleCommand !== expectedSampleCommand) {
    console.error('Refactoring change group git-add command self-test failed.');
    console.error(`- expected: ${expectedSampleCommand}`);
    console.error(`- actual:   ${sampleCommand}`);
    process.exit(1);
  }

  const chunkSamplePaths = Array.from(
    { length: 17 },
    (_, index) => `chunk-sample-${index}.ts`,
  );
  const chunkedCommands = createGitAddCommandsForPaths(chunkSamplePaths);
  if (chunkedCommands.length !== 2) {
    console.error('Refactoring change group git-add chunk self-test failed.');
    console.error(`- expected 2 chunks, got ${chunkedCommands.length}`);
    process.exit(1);
  }
}

function assertGitAddCommandCoverage() {
  const mismatches = [];

  for (const [groupId, paths] of groupedPaths) {
    const chunks = createGitAddCommandChunks(paths);
    const flattenedPaths = chunks.flat();

    if (!areStringArraysEqual(flattenedPaths, paths)) {
      mismatches.push(`${groupId}: command chunks do not match grouped paths`);
    }

    const expectedCommandCount =
      paths.length === 0 ? 0 : Math.ceil(paths.length / GIT_ADD_CHUNK_SIZE);
    const actualCommandCount = createGitAddCommands(groupId).length;
    if (actualCommandCount !== expectedCommandCount) {
      mismatches.push(
        `${groupId}: expected ${expectedCommandCount} git-add command(s), got ${actualCommandCount}`,
      );
    }
  }

  if (mismatches.length === 0) {
    return;
  }

  console.error('Refactoring change group git-add command coverage failed.');
  mismatches.forEach((message) => {
    console.error(`- ${message}`);
  });
  process.exit(1);
}

if (shouldOutputJson) {
  console.log(JSON.stringify(createJsonManifest(), null, 2));
  process.exit(0);
}

if (shouldOutputCommands) {
  printGitAddCommands();
  process.exit(0);
}

console.log('Refactoring change group check passed.');
console.log(
  `Checked ${uniqueChangedPaths.length} staged/unstaged changed or untracked paths.`,
);
console.log('Unapproved overlapping group ownership: 0.');
for (const [groupId, count] of groupedCounts) {
  if (count > 0) {
    console.log(`- ${groupId}: ${count}`);
  }
}

function createJsonManifest() {
  return {
    changedPathCount: uniqueChangedPaths.length,
    unassignedPaths: [],
    unapprovedOverlaps: [],
    groups: groups
      .map((group) => ({
        id: group.id,
        count: groupedPaths.get(group.id)?.length ?? 0,
        checklist: group.checklist,
        gitAddCommands: createGitAddCommands(group.id),
        paths: groupedPaths.get(group.id) ?? [],
      }))
      .filter((group) => group.count > 0),
    finalChecklist,
  };
}

function printGitAddCommands() {
  console.log('# Refactoring Change Group Git Add Commands');
  console.log('# Review each group before running. These commands stage files only; they do not commit.');

  for (const [groupId, paths] of groupedPaths) {
    if (paths.length === 0) {
      continue;
    }

    console.log('');
    console.log(`## ${groupId}`);
    for (const command of createGitAddCommands(groupId)) {
      console.log(command);
    }

    const group = groups.find((candidate) => candidate.id === groupId);
    if (group) {
      console.log('# Verify before commit:');
      group.checklist.forEach((command) => {
        console.log(`# - ${command}`);
      });
    }
  }
}

/**
 * @param {string} groupId
 */
function createGitAddCommands(groupId) {
  const paths = groupedPaths.get(groupId) ?? [];
  return createGitAddCommandsForPaths(paths);
}

/**
 * @param {string[]} paths
 */
function createGitAddCommandsForPaths(paths) {
  return createGitAddCommandChunks(paths).map(
    (pathChunk) => `git add -- ${pathChunk.map(formatPowerShellPath).join(' ')}`,
  );
}

/**
 * @param {string[]} paths
 */
function createGitAddCommandChunks(paths) {
  return chunkArray(paths, GIT_ADD_CHUNK_SIZE);
}

/**
 * @param {string[]} values
 * @param {number} size
 */
function chunkArray(values, size) {
  /** @type {string[][]} */
  const chunks = [];
  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size));
  }
  return chunks;
}

/**
 * @param {string} filePath
 */
function formatPowerShellPath(filePath) {
  return `'${filePath.replaceAll("'", "''")}'`;
}

if (shouldListPaths || shouldListChecklist) {
  for (const [groupId, paths] of groupedPaths) {
    if (paths.length === 0) {
      continue;
    }

    console.log('');
    console.log(`## ${groupId}`);
    if (shouldListChecklist) {
      console.log('Verification checklist:');
      const group = groups.find((candidate) => candidate.id === groupId);
      group?.checklist.forEach((command) => {
        console.log(`- ${command}`);
      });
      console.log('');
      console.log('Paths:');
    }

    if (shouldListPaths) {
      paths.forEach((filePath) => {
        console.log(`- ${filePath}`);
      });
    } else {
      console.log(`- ${paths.length} path(s); rerun with --list for the manifest.`);
    }
  }
}

if (shouldListChecklist) {
  console.log('');
  console.log('## final-review');
  console.log('Verification checklist:');
  finalChecklist.forEach((command) => {
    console.log(`- ${command}`);
  });
}

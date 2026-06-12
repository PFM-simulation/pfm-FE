import { execFileSync } from 'node:child_process';

const sourcePathPattern =
  /^(?:app|api|components|hooks|lib|scripts|utils)\/.+\.(?:ts|tsx|js|mjs)$/;
const configPathPattern =
  /^(?:next|tailwind|vitest)\.config\.ts$|^declarations\.d\.ts$|^types\.ts$/;
const typedDocsPathPattern =
  /^docs\/labserver-trame-paraview\/.+\.(?:ts|tsx)$/;

const approvalGatedExactPaths = new Set([
  'lib/supabaseClient.ts',
  'components/ResearchPageTemplate.tsx',
  'components/pages/AdminPage.tsx',
  'components/pages/AdminPage2.tsx',
  'components/pages/AlumniPage.tsx',
  'components/pages/BiodegradableAlloysPage.tsx',
  'components/pages/CastingAlloysPage.tsx',
  'components/pages/ContactPage.tsx',
  'components/pages/EditAlumniPage.tsx',
  'components/pages/EditGalleryPage.tsx',
  'components/pages/EditHomePageForm.tsx',
  'components/pages/EditIntroductionPageForm.tsx',
  'components/pages/EditMemberPage.tsx',
  'components/pages/EditNoticePage.tsx',
  'components/pages/EditPageContentForm.tsx',
  'components/pages/EditPopupPage.tsx',
  'components/pages/EditProjectPage.tsx',
  'components/pages/EditPublicationPage.tsx',
  'components/pages/GalleryBoardPage.tsx',
  'components/pages/GalleryListPage.tsx',
  'components/pages/HomePage.tsx',
  'components/pages/IntroductionPage.tsx',
  'components/pages/LegacyLoginPage.tsx',
  'components/pages/MembersPage.tsx',
  'components/pages/NewsPage.tsx',
  'components/pages/NoticeBoardPage.tsx',
  'components/pages/PFMSimulationPage.tsx',
  'components/pages/ProfessorPage.tsx',
  'components/pages/ProjectsPage.tsx',
  'components/pages/PublicationsPage.tsx',
  'components/pages/RealScalePfmResearchPage.tsx',
  'components/pages/SimulationPage.tsx',
  'components/pages/ThinFilmsPage.tsx',
]);

const approvalGatedPathPatterns = [
  /^app\/page\.tsx$/,
  /^app\/board\/.+\/page\.tsx$/,
  /^app\/cmsl2004\/page\.tsx$/,
  /^app\/cmsl20042\/page\.tsx$/,
  /^app\/contact\/page\.tsx$/,
  /^app\/introduction\/page\.tsx$/,
  /^app\/people\/(?:alumni|members|professor)\/page\.tsx$/,
  /^app\/publications\/page\.tsx$/,
  /^app\/research\/(?:biodegradable|films|pfm)\/page\.tsx$/,
  /^lib\/supabaseClient(\.test)?\.ts$/,
  /^components\/ResearchPageTemplate(\.test)?\.(?:ts|tsx)$/,
  /^components\/researchSectionKeys\.ts$/,
  /^components\/pages\/Edit.+\.(?:ts|tsx)$/,
  /^components\/pages\/.*(?:Board|Gallery|Home|Member|Members|News|Notice|Popup|Project|Projects|Publication|Publications|Alumni|Professor|Introduction|Contact).*\.(?:ts|tsx)$/,
  /^components\/pages\/(?:AdminPage|AdminPage2|LegacyLoginPage|PFMSimulationPage|SimulationPage)(?:\.test)?\.tsx?$/,
  /^components\/pages\/(?:BiodegradableAlloysPage|CastingAlloysPage|RealScalePfmResearchPage|ThinFilmsPage)(?:\.test)?\.tsx?$/,
];

const expectedCoveredSamples = [
  'components/pages/ResetPasswordPage.tsx',
  'components/pages/AdminPage3.tsx',
  'components/pages/simulation2/ResultWorkspace.tsx',
  'scripts/check-w12-guards.mjs',
  'utils/supabase/server.ts',
];

const expectedGatedSamples = [
  'components/pages/EditNoticePage.tsx',
  'components/ResearchPageTemplate.tsx',
  'lib/supabaseClient.ts',
  'app/research/pfm/page.tsx',
];

/**
 * @param {string} filePath
 */
function normalizeGitPath(filePath) {
  return filePath.replaceAll('\\', '/');
}

/**
 * @param {string} filePath
 */
function toRepoPath(filePath) {
  const normalizedPath = normalizeGitPath(filePath);
  const normalizedRoot = normalizeGitPath(process.cwd());

  if (normalizedPath.startsWith(`${normalizedRoot}/`)) {
    return normalizedPath.slice(normalizedRoot.length + 1);
  }

  return normalizedPath;
}

/**
 * @param {string} command
 * @param {string[]} args
 */
function run(command, args) {
  return execFileSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/**
 * @param {string[]} args
 */
function gitLines(args) {
  return run('git', args)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(normalizeGitPath);
}

/**
 * @param {string} filePath
 */
function isApprovalGatedPath(filePath) {
  const normalizedPath = normalizeGitPath(filePath);
  return (
    approvalGatedExactPaths.has(normalizedPath) ||
    approvalGatedPathPatterns.some((pattern) => pattern.test(normalizedPath))
  );
}

/**
 * @param {string} filePath
 */
function isStrictScopeCandidate(filePath) {
  const normalizedPath = normalizeGitPath(filePath);
  return (
    sourcePathPattern.test(normalizedPath) ||
    configPathPattern.test(normalizedPath) ||
    typedDocsPathPattern.test(normalizedPath)
  );
}

function assertPatterns() {
  const missingCoveredSamples = expectedCoveredSamples.filter(
    (filePath) => !isStrictScopeCandidate(filePath),
  );
  const missingGatedSamples = expectedGatedSamples.filter(
    (filePath) => !isApprovalGatedPath(filePath),
  );

  if (missingCoveredSamples.length === 0 && missingGatedSamples.length === 0) {
    return;
  }

  console.error('Strict-scope coverage pattern self-test failed.');

  missingCoveredSamples.forEach((filePath) => {
    console.error(`- Expected strict-scope candidate was not matched: ${filePath}`);
  });

  missingGatedSamples.forEach((filePath) => {
    console.error(`- Expected approval-gated path was not matched: ${filePath}`);
  });

  process.exit(1);
}

function getChangedPaths() {
  return [
    ...gitLines(['diff', '--name-only']),
    ...gitLines(['diff', '--cached', '--name-only']),
    ...gitLines(['ls-files', '--others', '--exclude-standard']),
  ];
}

function getStrictProgramPaths() {
  return run(process.execPath, [
    'node_modules/typescript/bin/tsc',
    '--project',
    'tsconfig.strict-scope.json',
    '--listFilesOnly',
  ])
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(toRepoPath)
    .filter((filePath) => !filePath.startsWith('node_modules/'));
}

assertPatterns();

const changedPaths = [...new Set(getChangedPaths())].sort();
const strictProgramPaths = new Set(getStrictProgramPaths());

const candidates = changedPaths
  .filter(isStrictScopeCandidate)
  .filter((filePath) => !isApprovalGatedPath(filePath));

const missingPaths = candidates.filter(
  (filePath) => !strictProgramPaths.has(filePath),
);

if (missingPaths.length > 0) {
  console.error('Strict-scope coverage check failed.');
  console.error('Changed non-gated code/config paths missing from tsconfig.strict-scope.json program:');
  missingPaths.forEach((filePath) => {
    console.error(`- ${filePath}`);
  });
  process.exit(1);
}

console.log('Strict-scope coverage check passed.');
console.log(
  `Checked ${candidates.length} changed non-gated code/config paths against ${strictProgramPaths.size} strict-scope repo files.`,
);

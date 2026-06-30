import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const sourcePathPattern =
  /^(?:app|api|components|hooks|lib|scripts|utils)\/.+\.(?:ts|tsx|js|mjs)$/;
const configPathPattern =
  /^(?:next|tailwind|vitest)\.config\.ts$|^declarations\.d\.ts$|^types\.ts$/;

const approvalGatedExactPaths = new Set([
<<<<<<< HEAD
  'lib/supabaseClient.ts',
  'components/public-site/ResearchPageTemplate.tsx',
  'components/pages/admin/AdminPage/AdminPage.tsx',
=======
  'lib/api/cms.ts',
  'components/public-site/ResearchPageTemplate.tsx',
  'components/pages/admin/AdminPage.tsx',
>>>>>>> origin/dev
  'components/pages/admin/AdminPage2.tsx',
  'components/pages/public/AlumniPage.tsx',
  'components/pages/public/BiodegradableAlloysPage.tsx',
  'components/pages/public/CastingAlloysPage.tsx',
<<<<<<< HEAD
  'components/pages/public/ContactPage/ContactPage.tsx',
=======
  'components/pages/public/ContactPage.tsx',
>>>>>>> origin/dev
  'components/pages/cms/EditAlumniPage.tsx',
  'components/pages/board/EditGalleryPage.tsx',
  'components/pages/cms/EditHomePageForm.tsx',
  'components/pages/cms/EditIntroductionPageForm.tsx',
  'components/pages/cms/EditMemberPage.tsx',
  'components/pages/board/EditNoticePage.tsx',
  'components/pages/cms/EditPageContentForm.tsx',
  'components/pages/cms/EditPopupPage.tsx',
  'components/pages/cms/EditProjectPage.tsx',
  'components/pages/cms/EditPublicationPage.tsx',
  'components/pages/board/GalleryBoardPage.tsx',
  'components/pages/board/GalleryListPage.tsx',
  'components/pages/public/HomePage.tsx',
  'components/pages/public/IntroductionPage.tsx',
  'components/pages/auth/LegacyLoginPage.tsx',
  'components/pages/public/MembersPage.tsx',
  'components/pages/board/NewsPage.tsx',
  'components/pages/board/NoticeBoardPage.tsx',
  'components/pages/simulation/PFMSimulationPage.tsx',
  'components/pages/public/ProfessorPage.tsx',
  'components/pages/public/ProjectsPage.tsx',
  'components/pages/public/PublicationsPage.tsx',
  'components/pages/public/RealScalePfmResearchPage.tsx',
  'components/pages/simulation/SimulationPage.tsx',
  'components/pages/public/ThinFilmsPage.tsx',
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
  /^lib\/api\/cms(\.test)?\.ts$/,
  /^components\/public-site\/ResearchPageTemplate(\.test)?\.(?:ts|tsx)$/,
  /^components\/researchSectionKeys\.ts$/,
  /^components\/pages\/(?:board|cms)\/Edit.+\.(?:ts|tsx)$/,
  /^components\/pages\/(?:board|cms|public)\/.*(?:Board|Gallery|Home|Member|Members|News|Notice|Popup|Project|Projects|Publication|Publications|Alumni|Professor|Introduction|Contact).*\.(?:ts|tsx)$/,
  /^components\/pages\/(?:admin\/(?:AdminPage|AdminPage2)|auth\/LegacyLoginPage|simulation\/(?:PFMSimulationPage|SimulationPage))(?:\.test)?\.tsx?$/,
  /^components\/pages\/public\/(?:BiodegradableAlloysPage|CastingAlloysPage|RealScalePfmResearchPage|ThinFilmsPage)(?:\.test)?\.tsx?$/,
];

const expectedCoveredSamples = [
  'components/pages/auth/ResetPasswordPage.tsx',
  'components/pages/admin/AdminPage3.tsx',
<<<<<<< HEAD
  'components/pages/simulation/simulation2/ResultWorkspace/ResultWorkspace.tsx',
=======
  'components/pages/simulation/simulation2/ResultWorkspace.tsx',
>>>>>>> origin/dev
  'scripts/check-w12-guards.mjs',
  'lib/api/cms.ts',
];

const expectedGatedSamples = [
  'components/pages/board/EditNoticePage.tsx',
  'components/public-site/ResearchPageTemplate.tsx',
  'lib/api/cms.ts',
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
    configPathPattern.test(normalizedPath)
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
  .filter((filePath) => existsSync(filePath))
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

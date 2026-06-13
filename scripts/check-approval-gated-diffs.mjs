import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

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

const disallowedNewPaths = [
  'components/researchSectionKeys.ts',
  'components/ResearchPageTemplate.test.ts',
];

const approvalGatedNewPathPatterns = [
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
  /^components\/ResearchPageTemplate(\.test)?\.(ts|tsx)$/,
  /^components\/researchSectionKeys\.ts$/,
  /^components\/pages\/Edit.+\.(ts|tsx)$/,
  /^components\/pages\/.*(?:Board|Gallery|Home|Member|Members|News|Notice|Popup|Project|Projects|Publication|Publications|Alumni|Professor|Introduction|Contact).*\.(ts|tsx)$/,
  /^components\/pages\/(?:AdminPage|AdminPage2|LegacyLoginPage|PFMSimulationPage|SimulationPage)(\.test)?\.tsx?$/,
  /^components\/pages\/(?:BiodegradableAlloysPage|CastingAlloysPage|RealScalePfmResearchPage|ThinFilmsPage)(\.test)?\.tsx?$/,
];

const expectedGatedPathSamples = [
  'app/page.tsx',
  'app/board/news/page.tsx',
  'app/board/news/[id]/edit/page.tsx',
  'app/cmsl2004/page.tsx',
  'app/cmsl20042/page.tsx',
  'app/contact/page.tsx',
  'app/introduction/page.tsx',
  'app/people/professor/page.tsx',
  'app/publications/page.tsx',
  'app/research/pfm/page.tsx',
  'components/pages/EditNoticePage.tsx',
  'components/pages/HomePage.tsx',
  'components/pages/PFMSimulationPage.tsx',
  'components/ResearchPageTemplate.tsx',
  'lib/supabaseClient.ts',
];

const expectedNonGatedPathSamples = [
  'app/cmsl20043/page.tsx',
  'app/pfm_chat/login/page.tsx',
  'app/simulation2/page.tsx',
  'app/viewer/page.tsx',
  'components/pages/AdminPage3.tsx',
  'components/pages/simulation2/ResultWorkspace.tsx',
  'lib/apiClient.ts',
  'scripts/check-w12-guards.mjs',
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
function isApprovalGatedPath(filePath) {
  const normalizedPath = normalizeGitPath(filePath);
  return (
    approvalGatedExactPaths.has(normalizedPath) ||
    approvalGatedNewPathPatterns.some((pattern) => pattern.test(normalizedPath))
  );
}

function assertApprovalGatePatterns() {
  const missingGatedSamples = expectedGatedPathSamples.filter(
    (filePath) => !isApprovalGatedPath(filePath),
  );
  const falsePositiveSamples = expectedNonGatedPathSamples.filter((filePath) =>
    isApprovalGatedPath(filePath),
  );

  if (missingGatedSamples.length === 0 && falsePositiveSamples.length === 0) {
    return;
  }

  console.error('Approval-gated pattern self-test failed.');

  if (missingGatedSamples.length > 0) {
    console.error('Expected gated paths were not matched:');
    missingGatedSamples.forEach((filePath) => {
      console.error(`- ${filePath}`);
    });
  }

  if (falsePositiveSamples.length > 0) {
    console.error('Expected non-gated paths were matched:');
    falsePositiveSamples.forEach((filePath) => {
      console.error(`- ${filePath}`);
    });
  }

  process.exit(1);
}

function getChangedApprovalGatedPaths() {
  const outputs = [
    execFileSync('git', ['diff', '--name-only'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
    execFileSync('git', ['diff', '--cached', '--name-only'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  ];

  return [...new Set(outputs
    .join('\n')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(normalizeGitPath)
    .filter(isApprovalGatedPath))];
}

function getUntrackedPaths() {
  const output = execFileSync(
    'git',
    ['ls-files', '--others', '--exclude-standard'],
    {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * @param {string} filePath
 */
function isApprovalGatedNewPath(filePath) {
  return isApprovalGatedPath(filePath);
}

const changedApprovalGatedPaths = getChangedApprovalGatedPaths();
assertApprovalGatePatterns();
const presentDisallowedNewPaths = disallowedNewPaths.filter((filePath) =>
  existsSync(filePath),
);
const untrackedApprovalGatedPaths = getUntrackedPaths().filter((filePath) =>
  isApprovalGatedNewPath(filePath),
);

if (
  changedApprovalGatedPaths.length > 0 ||
  presentDisallowedNewPaths.length > 0 ||
  untrackedApprovalGatedPaths.length > 0
) {
  console.error('Approval-gated diff check failed.');

  if (changedApprovalGatedPaths.length > 0) {
    console.error('Staged or unstaged content diffs found in approval-gated paths:');
    changedApprovalGatedPaths.forEach((filePath) => {
      console.error(`- ${filePath}`);
    });
  }

  if (presentDisallowedNewPaths.length > 0) {
    console.error('Disallowed approval-gated helper/test files are present:');
    presentDisallowedNewPaths.forEach((filePath) => {
      console.error(`- ${filePath}`);
    });
  }

  if (untrackedApprovalGatedPaths.length > 0) {
    console.error('Untracked approval-gated files are present:');
    untrackedApprovalGatedPaths.forEach((filePath) => {
      console.error(`- ${filePath}`);
    });
  }

  process.exit(1);
}

console.log('Approval-gated diff check passed.');

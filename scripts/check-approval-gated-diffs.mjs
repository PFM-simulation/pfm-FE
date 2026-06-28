import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const approvalGatedExactPaths = new Set([
  'lib/supabaseClient.ts',
<<<<<<< Updated upstream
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
=======
  'components/public-site/ResearchPageTemplate.tsx',
  'components/pages/admin/AdminPage/AdminPage.tsx',
  'components/pages/admin/AdminPage2.tsx',
  'components/pages/public/AlumniPage.tsx',
  'components/pages/public/BiodegradableAlloysPage.tsx',
  'components/pages/public/CastingAlloysPage.tsx',
  'components/pages/public/ContactPage/ContactPage.tsx',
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
>>>>>>> Stashed changes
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
<<<<<<< Updated upstream
  'components/pages/AdminPage3.tsx',
  'components/pages/simulation2/ResultWorkspace.tsx',
=======
  'components/pages/admin/AdminPage3.tsx',
  'components/pages/simulation/simulation2/ResultWorkspace/ResultWorkspace.tsx',
>>>>>>> Stashed changes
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
<<<<<<< Updated upstream
    .filter(isApprovalGatedPath))];
=======
    .filter(isApprovalGatedPath)
    .filter((filePath) => !isAllowedRelocatedDeletedPath(filePath))
    .filter((filePath) => !isAllowedComponentImportOnlyDiff(filePath)))];
}

/**
 * @param {string} filePath
 */
function getDiffForPath(filePath) {
  return [
    execFileSync('git', ['diff', '--unified=0', '--', filePath], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
    execFileSync('git', ['diff', '--cached', '--unified=0', '--', filePath], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  ].join('\n');
}

/**
 * @param {string} filePath
 */
function isAllowedComponentImportOnlyDiff(filePath) {
  const changedLines = getDiffForPath(filePath)
    .split(/\r?\n/)
    .filter((line) => /^[+-]/.test(line))
    .filter((line) => !line.startsWith('+++') && !line.startsWith('---'));

  return (
    changedLines.length > 0 &&
    changedLines.every((line) =>
      /^[+-]import(?:\s+type)?\s+.+['"]@\/components\//.test(line),
    )
  );
>>>>>>> Stashed changes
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

<<<<<<< Updated upstream
=======
function getDeletedPaths() {
  return new Set([
    execFileSync('git', ['diff', '--name-only', '--diff-filter=D'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
    execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=D'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  ]
    .join('\n')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(normalizeGitPath));
}

/**
 * @param {string} filePath
 */
function getRelocationSourcePath(filePath) {
  const nestedPageIndexMatch = /^components\/pages\/(admin|auth|board|cms|public|simulation)\/([^/]+)\/index\.ts$/.exec(
    filePath,
  );
  if (nestedPageIndexMatch) {
    return `components/pages/${nestedPageIndexMatch[1]}/${nestedPageIndexMatch[2]}.tsx`;
  }

  const nestedPageMatch = /^components\/pages\/(admin|auth|board|cms|public|simulation)\/([^/]+)\/\2\.(tsx?)$/.exec(
    filePath,
  );
  if (nestedPageMatch) {
    return `components/pages/${nestedPageMatch[1]}/${nestedPageMatch[2]}.${nestedPageMatch[3]}`;
  }

  const pageMatch = /^components\/pages\/(?:admin|auth|board|cms|public|simulation)\/([^/]+)$/.exec(
    filePath,
  );
  if (pageMatch) {
    return `components/pages/${pageMatch[1]}`;
  }

  const publicSiteMatch = /^components\/public-site\/([^/]+)$/.exec(filePath);
  if (publicSiteMatch) {
    return `components/${publicSiteMatch[1]}`;
  }

  return undefined;
}

>>>>>>> Stashed changes
/**
 * @param {string} filePath
 */
function isAllowedRelocatedDeletedPath(filePath) {
  if (existsSync(filePath)) {
    return false;
  }

  const pageMatch = /^components\/pages\/(admin|auth|board|cms|public|simulation)\/([^/]+)\.(tsx?)$/.exec(
    filePath,
  );
  if (!pageMatch) {
    return false;
  }

  return existsSync(
    `components/pages/${pageMatch[1]}/${pageMatch[2]}/${pageMatch[2]}.${pageMatch[3]}`,
  );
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

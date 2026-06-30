import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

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

const disallowedNewPaths = [
  'components/researchSectionKeys.ts',
  'components/public-site/ResearchPageTemplate.test.ts',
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
  /^lib\/api\/cms(\.test)?\.ts$/,
  /^components\/public-site\/ResearchPageTemplate(\.test)?\.(ts|tsx)$/,
  /^components\/researchSectionKeys\.ts$/,
  /^components\/pages\/(?:board|cms)\/Edit.+\.(ts|tsx)$/,
  /^components\/pages\/(?:board|cms|public)\/.*(?:Board|Gallery|Home|Member|Members|News|Notice|Popup|Project|Projects|Publication|Publications|Alumni|Professor|Introduction|Contact).*\.(ts|tsx)$/,
  /^components\/pages\/(?:admin\/(?:AdminPage|AdminPage2)|auth\/LegacyLoginPage|simulation\/(?:PFMSimulationPage|SimulationPage))(\.test)?\.tsx?$/,
  /^components\/pages\/public\/(?:BiodegradableAlloysPage|CastingAlloysPage|RealScalePfmResearchPage|ThinFilmsPage)(\.test)?\.tsx?$/,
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
  'components/pages/board/EditNoticePage.tsx',
  'components/pages/public/HomePage.tsx',
  'components/pages/simulation/PFMSimulationPage.tsx',
  'components/public-site/ResearchPageTemplate.tsx',
  'lib/api/cms.ts',
];

const expectedNonGatedPathSamples = [
  'app/cmsl20043/page.tsx',
  'app/pfm_chat/login/page.tsx',
  'app/simulation2/page.tsx',
  'app/viewer/page.tsx',
  'components/pages/admin/AdminPage3.tsx',
<<<<<<< HEAD
  'components/pages/simulation/simulation2/ResultWorkspace/ResultWorkspace.tsx',
=======
  'components/pages/simulation/simulation2/ResultWorkspace.tsx',
>>>>>>> origin/dev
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
    .filter(isApprovalGatedPath)
<<<<<<< HEAD
    .filter((filePath) => !isAllowedRelocatedDeletedPath(filePath))
=======
>>>>>>> origin/dev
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
const deletedPaths = getDeletedPaths();
const untrackedApprovalGatedPaths = getUntrackedPaths()
  .filter((filePath) => isApprovalGatedNewPath(filePath))
  .filter((filePath) => {
    const sourcePath = getRelocationSourcePath(normalizeGitPath(filePath));
    return sourcePath === undefined || !deletedPaths.has(sourcePath);
  });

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

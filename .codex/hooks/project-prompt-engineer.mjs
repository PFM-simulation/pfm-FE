import { isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HOOK_EVENT_NAME = "UserPromptSubmit";
const OUTPUT_MARKER = "[PFM-FE 작업 가드]";
const PROJECT_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const CODEX_SLASH_COMMANDS = new Set([
  "/clear",
  "/compact",
  "/diff",
  "/exit",
  "/help",
  "/hooks",
  "/logout",
  "/mention",
  "/model",
  "/new",
  "/permissions",
  "/plugins",
  "/review",
  "/skills",
  "/status",
]);

const TASK_RULES = [
  {
    label: "Codex 개발환경 구성",
    keywords: ["codex", "hook", "훅", ".codex", "mcp", "skill", "plugin", "prompt", "프롬프트"],
    instructions: [
      "Codex 자체 기능과 설정은 현재 설치된 CLI 동작과 OpenAI 공식 문서를 기준으로 확인한다.",
      "프로젝트 로컬 Codex 설정은 `.codex/`에 두고, 사용자 전역 설정을 임의로 변경하지 않는다.",
      "브라우저 도구 가용성은 현재 세션의 project-local Playwright/Chrome DevTools, host-level `codex -C <repo> mcp list --json`, project trust와 client 재시작 필요 여부를 확인하고 현재 도구 목록만으로 부재를 단정하지 않는다. sandbox 안의 Codex child process가 격리된 CODEX_HOME에서 MCP 0개를 반환한 결과는 host 설정 근거로 사용하지 않는다.",
    ],
  },
  {
    label: "PFM 시뮬레이션 앱",
    keywords: [
      "/simulation2",
      "simulation2",
      "simulation",
      "시뮬레이션",
      "pfm",
      "vtk",
      "parameter",
      "파라미터",
      "job",
      "result",
    ],
    instructions: [
      "`/simulation2`는 자체 PFM backend와 인증 경계를 사용하는 독립 앱으로 취급한다.",
      "draft, parameter, job, result, visualization 상태와 API 계약을 현재 소스 및 `docs/`에서 확인한 뒤 보존한다.",
    ],
  },
  {
    label: "게시판/CMS 앱",
    keywords: ["/cmsl", "cmsl", "cms", "게시판", "gallery", "notice", "갤러리", "공지"],
    instructions: [
      "`/cmsl*` 게시판/CMS 앱의 backend, 인증, 스타일을 `/simulation2`와 섞지 않는다.",
      "게시판/CMS 변경은 사용자가 명시한 범위 안에서만 수행하고 PFM 전용 selector와 token을 전파하지 않는다.",
    ],
  },
  {
    label: "UI/UX 및 브라우저 동작",
    keywords: [
      "ui",
      "ux",
      "화면",
      "디자인",
      "component",
      "컴포넌트",
      "css",
      "tailwind",
      "layout",
      "레이아웃",
      "responsive",
      "반응형",
      "accessibility",
      "접근성",
      "focus",
      "모달",
      "dialog",
      "animation",
      "모션",
    ],
    instructions: [
      "기존 shadcn component, `lucide-react`, 앱별 token과 시각 언어를 우선 재사용한다.",
      "UI 변경 후 localhost에서 렌더링, 핵심 상호작용, keyboard/focus, 대표 viewport, console, network, screenshot을 검증한다.",
      "가능하면 `local_browser_qa` 하위 에이전트 또는 main Codex가 `.codex/config.toml`의 project-local Playwright를 기본으로 직접 사용하고 Chrome DevTools를 진단 대안으로 사용한다. 인증·비공개 데이터는 별도 외부 Claude 프로세스에 보내지 않으며, `claude_browser_qa`/`qa:claude-browser`는 공개·비인증 또는 현재 작업에서 외부 전송을 명시적으로 승인한 범위의 선택적 보조 검증으로만 사용한다.",
      "PFM UI는 `--pfm-*`, CMS UI는 `--cmsl-*` namespace를 유지하고 두 앱의 전역 theme을 교차 오염시키지 않는다.",
    ],
  },
  {
    label: "API 및 외부 연동",
    keywords: [
      "api",
      "endpoint",
      "엔드포인트",
      "backend",
      "백엔드",
      "request",
      "response",
      "dto",
      "fetch",
      "websocket",
      "sse",
      "auth",
      "인증",
    ],
    instructions: [
      "UI에서 endpoint나 인증 header를 직접 만들지 말고 `lib/api/*` 및 `lib/apiClient.ts` 경계를 사용한다.",
      "API 계약이나 adapter가 바뀌면 관련 테스트와 `docs/api/*`, 필요 시 architecture/state/flow 문서를 함께 갱신한다.",
      "확인되지 않은 외부 계약은 완성된 연동처럼 추정하지 말고 좁은 경계와 명시적 TODO로 남긴다.",
    ],
  },
  {
    label: "문서화",
    keywords: ["docs", "문서", "documentation", "readme", "architecture", "아키텍처", "명세"],
    instructions: [
      "프로젝트 명세는 루트 `docs/`를 canonical source로 유지하고 `.codex/ref_docs`는 참고 전용으로 취급한다.",
      "문서와 구현의 경로, 계약, 상태, 검증 절차가 일치하는지 정적으로 확인한다.",
    ],
  },
];

function includesKeyword(prompt, keyword) {
  return prompt.toLocaleLowerCase("ko-KR").includes(keyword.toLocaleLowerCase("ko-KR"));
}

function selectTaskRules(prompt) {
  return TASK_RULES.filter((taskRule) =>
    taskRule.keywords.some((keyword) => includesKeyword(prompt, keyword)),
  );
}

function unique(values) {
  return [...new Set(values)];
}

function isCodexSlashCommand(prompt) {
  const [firstToken] = prompt.split(/\s+/, 1);

  return CODEX_SLASH_COMMANDS.has(firstToken.toLocaleLowerCase("en-US"));
}

function isInsideProject(cwd) {
  const relativePath = relative(PROJECT_ROOT, resolve(cwd));

  return relativePath === "" || (!relativePath.startsWith("..") && !isAbsolute(relativePath));
}

function buildImprovedPrompt(prompt) {
  const selectedTaskRules = selectTaskRules(prompt);
  const taskLabels = selectedTaskRules.length > 0
    ? selectedTaskRules.map(({ label }) => label)
    : ["저장소 범위 구현 또는 분석"];
  const taskInstructions = unique(selectedTaskRules.flatMap(({ instructions }) => instructions));

  const commonInstructions = [
    "수정 전 `git status`로 기존 변경을 식별하고 사용자 작업을 보존한다.",
    "`.codex/PROJECT_CONTEXT.md`의 라우팅을 먼저 보고 이번 작업과 직접 관련된 규칙·루트 문서만 읽는다. `docs/`나 `.codex/ref_docs` 전체 순회는 하지 않는다.",
    "선택한 문서에서만 줄 시작 conflict marker를 확인하고 실제 소스·설정·테스트를 최종 근거로 삼는다.",
    "변경 위험에 비례한 검증만 실행하고 기존 실패와 신규 회귀를 구분한다.",
    "commit, push, 배포와 운영 write는 사용자가 명시적으로 요청한 경우에만 수행한다.",
  ];

  return [
    OUTPUT_MARKER,
    `유형: ${taskLabels.join(", ")}`,
    ...unique([...commonInstructions, ...taskInstructions]).map(
      (instruction) => `- ${instruction}`,
    ),
  ].join("\n");
}

async function readHookInput() {
  let input = "";
  process.stdin.setEncoding("utf8");

  for await (const chunk of process.stdin) {
    input += chunk;
  }

  return input;
}

async function main() {
  try {
    const rawInput = await readHookInput();
    const hookInput = JSON.parse(rawInput);
    const prompt = typeof hookInput.prompt === "string" ? hookInput.prompt.trim() : "";
    const cwd = typeof hookInput.cwd === "string" ? hookInput.cwd : process.cwd();

    if (
      hookInput.hook_event_name !== HOOK_EVENT_NAME
      || !isInsideProject(cwd)
      || prompt.length === 0
      || isCodexSlashCommand(prompt)
      || prompt.includes(OUTPUT_MARKER)
    ) {
      return;
    }

    const improvedPrompt = buildImprovedPrompt(prompt);
    const output = {
      continue: true,
      hookSpecificOutput: {
        hookEventName: HOOK_EVENT_NAME,
        additionalContext: improvedPrompt,
      },
    };

    process.stdout.write(JSON.stringify(output));
  } catch {
    // A prompt-enhancement failure must never block or alter the user's original prompt.
  }
}

await main();

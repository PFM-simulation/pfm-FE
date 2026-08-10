import { isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HOOK_EVENT_NAME = "UserPromptSubmit";
const OUTPUT_MARKER = "[PFM-FE 개선 프롬프트]";
const MAX_PROMPT_PREVIEW_CHARACTERS = 6000;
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

function maskSensitiveValues(value) {
  return value
    .replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g, "sk-[REDACTED]")
    .replace(/\b(Bearer)\s+[A-Za-z0-9._~+/=-]+/gi, "$1 [REDACTED]")
    .replace(
      /\b(api[_-]?key|access[_-]?token|password|secret)\s*[:=]\s*("[^"]*"|'[^']*'|[^\s,;]+)/gi,
      "$1=[REDACTED]",
    );
}

function createPromptPreview(prompt) {
  const maskedPrompt = maskSensitiveValues(prompt.trim());
  const characters = Array.from(maskedPrompt);

  if (characters.length <= MAX_PROMPT_PREVIEW_CHARACTERS) {
    return maskedPrompt;
  }

  return `${characters.slice(0, MAX_PROMPT_PREVIEW_CHARACTERS).join("")}\n…(긴 원본 요청은 채팅의 원문을 기준으로 계속 적용)`;
}

function toBlockQuote(value) {
  return value
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join("\n");
}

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
  const promptPreview = createPromptPreview(prompt);

  const commonInstructions = [
    "원본 요청의 의도와 결과물을 바꾸지 말고, `pfm-FE` 저장소에서 필요한 최소 범위로 완결한다.",
    "수정 전에 `git status`로 기존 변경을 식별하고, 사용자 작업과 무관한 수정·삭제를 보존한다.",
    "규칙 우선순위는 현재 사용자 요청 → `.codex/ai_rule_developer/GLOBAL_RULES.md` → `MCP_USAGE_RULES.md` → 작업별 규칙 → 루트 `docs/` → `.codex/ref_docs`다.",
    "관련 문서의 줄 시작 conflict marker를 검사하고, 작업 유형과 적용 규칙을 먼저 짧게 밝힌다.",
    "실제 소스와 런타임을 확인한 사실만 근거로 사용하며, 불명확한 부분은 가장 작은 일관된 구현으로 처리한다.",
    "별도 요청이 없으면 `/cmsl*` 게시판 앱을 수정하지 않고, `/simulation2`와 인증·backend·style 경계를 분리한다.",
    "동작, API, 상태, architecture가 바뀌면 관련 루트 문서를 같은 작업에서 동기화한다.",
    "변경 위험에 비례한 테스트를 직접 실행하고, 실패는 기존 실패와 신규 회귀로 구분한다.",
    "commit, push, 배포 URL 검증은 사용자가 명시적으로 요청한 경우에만 수행한다.",
    "최종 보고에는 변경 파일, 검증 명령과 결과, 미검증 항목, 보존한 기존 작업을 포함한다.",
  ];

  const instructions = [...commonInstructions, ...taskInstructions]
    .map((instruction, index) => `${index + 1}. ${instruction}`)
    .join("\n");

  return [
    OUTPUT_MARKER,
    "",
    "원본 요청",
    toBlockQuote(promptPreview),
    "",
    "판단한 작업 유형",
    ...taskLabels.map((label) => `- ${label}`),
    "",
    "개선된 실행 지시",
    instructions,
    "",
    "완료 조건",
    "- 원본 요청의 결과가 실제로 구현·분석·검증되어 있다.",
    "- 프로젝트 규칙, 앱 경계, 공개 계약, 기존 작업 트리를 훼손하지 않았다.",
    "- 수행한 검증과 남은 한계를 사용자가 바로 판단할 수 있게 보고한다.",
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
      systemMessage: improvedPrompt,
      hookSpecificOutput: {
        hookEventName: HOOK_EVENT_NAME,
        additionalContext: [
          "다음 내용은 사용자의 원본 의도를 유지하면서 pfm-FE 규칙과 완료 조건을 명확히 한 프로젝트 전용 개선 프롬프트다.",
          "원본 요청보다 범위를 넓히지 말고 아래 실행 지시를 작업 기준으로 적용하라.",
          "",
          improvedPrompt,
        ].join("\n"),
      },
    };

    process.stdout.write(JSON.stringify(output));
  } catch {
    // A prompt-enhancement failure must never block or alter the user's original prompt.
  }
}

await main();

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

const hookScriptPath = fileURLToPath(
  new URL("./project-prompt-engineer.mjs", import.meta.url),
);
const hookDirectoryPath = fileURLToPath(new URL("./", import.meta.url));

function runHook(input) {
  const result = spawnSync(process.execPath, [hookScriptPath], {
    encoding: "utf8",
    input: typeof input === "string" ? input : JSON.stringify(input),
  });

  assert.equal(result.status, 0, result.stderr);

  return result.stdout.length > 0 ? JSON.parse(result.stdout) : null;
}

function getContext(output) {
  return output.hookSpecificOutput.additionalContext;
}

test("injects concise project guidance without repeating the user prompt", () => {
  const output = runHook({
    hook_event_name: "UserPromptSubmit",
    prompt: "로그인 오류를 고쳐라",
  });
  const context = getContext(output);

  assert.equal(output.continue, true);
  assert.equal(output.systemMessage, undefined);
  assert.match(context, /^\[PFM-FE 작업 가드\]/);
  assert.match(context, /기존 변경을 식별/);
  assert.match(context, /직접 관련된 규칙·루트 문서만 읽는다/);
  assert.doesNotMatch(context, /로그인 오류를 고쳐라/);
  assert.equal(output.hookSpecificOutput.hookEventName, "UserPromptSubmit");
});

test("adds simulation UI and browser validation constraints when relevant", () => {
  const output = runHook({
    hook_event_name: "UserPromptSubmit",
    prompt: "/simulation2 파라미터 패널 UI를 반응형으로 개선해라",
  });

  const context = getContext(output);

  assert.match(context, /PFM 시뮬레이션 앱/);
  assert.match(context, /UI\/UX 및 브라우저 동작/);
  assert.match(context, /keyboard\/focus/);
  assert.match(context, /local_browser_qa/);
  assert.match(context, /project-local Playwright/);
  assert.match(context, /인증·비공개 데이터는 별도 외부 Claude 프로세스에 보내지 않으며/);
  assert.match(context, /claude_browser_qa/);
  assert.match(context, /qa:claude-browser/);
  assert.match(context, /--pfm-\*/);
});

test("adds durable browser availability diagnostics to Codex setup requests", () => {
  const output = runHook({
    hook_event_name: "UserPromptSubmit",
    prompt: "Codex MCP 브라우저 설정을 점검해라",
  });

  const context = getContext(output);

  assert.match(context, /codex -C <repo> mcp list --json/);
  assert.match(context, /project-local Playwright\/Chrome DevTools/);
  assert.match(context, /project trust/);
  assert.match(context, /격리된 CODEX_HOME/);
});

test("keeps the local browser agent and both project MCP fallbacks configured", () => {
  const localAgent = readFileSync(
    new URL("../agents/local-browser-qa.toml", import.meta.url),
    "utf8",
  );
  const projectConfig = readFileSync(new URL("../config.toml", import.meta.url), "utf8");

  assert.match(localAgent, /name = "local_browser_qa"/);
  assert.match(localAgent, /Do not edit application source files/);
  assert.match(localAgent, /do not launch `claude`, `qa:claude-browser`/);
  assert.match(projectConfig, /\[mcp_servers\.playwright\][\s\S]*?enabled = true/);
  assert.match(projectConfig, /\[mcp_servers\.chrome_devtools\][\s\S]*?enabled = true/);
});

test("does not echo secrets from the user prompt", () => {
  const output = runHook({
    hook_event_name: "UserPromptSubmit",
    prompt: "API 오류를 확인해라 api_key=secret-value-123",
  });
  const context = getContext(output);

  assert.doesNotMatch(context, /secret-value-123/);
  assert.doesNotMatch(context, /api_key=/i);
});

test("does not interfere with slash commands or malformed input", () => {
  assert.equal(
    runHook({ hook_event_name: "UserPromptSubmit", prompt: "/hooks" }),
    null,
  );
  assert.equal(runHook("not-json"), null);
});

test("does not run outside the pfm-FE project", () => {
  assert.equal(
    runHook({
      cwd: "C:\\unrelated-project",
      hook_event_name: "UserPromptSubmit",
      prompt: "UI를 개선해라",
    }),
    null,
  );
});

test("runs the configured Windows command from a project subdirectory", () => {
  const hooksConfig = JSON.parse(
    readFileSync(new URL("../hooks.json", import.meta.url), "utf8"),
  );
  const { commandWindows } = hooksConfig.hooks.UserPromptSubmit[0].hooks[0];
  const result = spawnSync(commandWindows, {
    cwd: hookDirectoryPath,
    encoding: "utf8",
    input: JSON.stringify({
      hook_event_name: "UserPromptSubmit",
      prompt: "simulation2 UI를 개선해라",
    }),
    shell: true,
  });

  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout);

  assert.equal(output.continue, true);
  assert.match(getContext(output), /PFM 시뮬레이션 앱/);
});

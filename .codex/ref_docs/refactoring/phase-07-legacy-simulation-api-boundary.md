# Phase 07: Legacy Simulation API Boundary

## 작업 유형

- 문서화
- 후속 구현 유형: 리팩토링, API 설계 경계 점검, 외부 연동 메서드 뼈대 정리

## 문제 정의

현행 PFM simulation 흐름은 `Simulation2Page`와 `lib/api/*` wrapper를 중심으로 동작한다. 하지만 레거시 또는 별도 데모로 보이는 simulation 관련 코드에는 raw `fetch`, inline WebSocket URL, serverless `/api/chat` Gemini 호출이 남아 있다.

이 코드가 실제 사용 중이라면 현재 API boundary 규칙과 맞지 않고, 사용 중이 아니라면 유지 비용과 혼동을 만든다. 먼저 사용 여부를 확인하고, 유지한다면 adapter 경유 구조로 맞추어야 한다.

## 코드 근거

- `components/pages/PFMSimulationPage.tsx:468-521`: legacy job status polling이 `setInterval`로 직접 구현되어 있다.
- `components/pages/SimulationPage.tsx:97-105`: `NEXT_PUBLIC_BACKEND_URL` 기반 raw `fetch`로 `/api/run-simulation`을 호출한다.
- `components/pages/SimulationPage.tsx:112-131`: backend URL을 직접 WebSocket URL로 변환해 `/api/ws/status/{taskId}`에 연결한다.
- `components/AIChatAssistant.tsx:25-33`: `/api/chat`을 raw `fetch`로 호출한다.
- `api/chat.js:56-91`: Gemini SDK를 직접 사용하는 serverless handler가 parameter JSON을 생성한다.
- `scripts/check-pfm-api-boundaries.mjs:33-47`: `PFMSimulationPage`에서 raw fetch 사용을 boundary 위반으로 검사하려는 규칙이 이미 있다.

## 목표

- 레거시 simulation 코드의 실제 사용 여부를 분명히 한다.
- 사용 중인 코드는 `lib/api/*` 또는 명시적 adapter/client 경계로 이동하는 계획을 수립한다.
- 사용하지 않는 코드는 삭제 또는 격리 후보로 표시한다.
- external contract가 확인되지 않은 연동은 TODO와 method boundary만 남기는 원칙을 적용한다.

## 비목표

- 이번 phase에서 legacy 기능을 새로 설계하지 않는다.
- Gemini prompt나 model policy를 변경하지 않는다.
- backend endpoint를 추론해 새 PFM API 계약으로 편입하지 않는다.
- `Simulation2Page` 현행 흐름을 변경하지 않는다.

## 해결 계획

1. 사용 여부를 먼저 확인한다.
   - route import, navigation link, test reference, dynamic import를 `rg`로 확인한다.
   - 실제 routing에서 접근 가능한 화면인지 확인한다.
   - 기본값: 현행 메인 흐름은 `app/simulation2/page.tsx`로 보고, 나머지는 legacy 또는 관련 가능성으로 분류한다.

2. 유지 대상이면 adapter를 만든다.
   - `components/pages/SimulationPage.tsx`의 raw backend 호출은 `lib/api/legacySimulation.ts` 같은 client로 이동한다.
   - WebSocket URL 생성도 helper로 이동한다.
   - endpoint 계약이 불확실하면 구현 body를 완성하지 말고 TODO와 method signature만 남긴다.

3. `/api/chat`은 별도 경계로 정리한다.
   - 실제 사용 중이면 `components/AIChatAssistant.tsx`는 route path를 직접 조합하지 않고 client wrapper를 호출한다.
   - Gemini serverless handler는 외부 SDK 연동으로 분류하고 secret 노출 금지 원칙을 점검한다.

4. 미사용이면 삭제 전 격리 단계를 둔다.
   - 바로 삭제하지 않고 deprecated 문서 또는 파일 주석으로 후보임을 표시한다.
   - 테스트와 navigation에서 참조가 없는 것을 확인한 뒤 삭제 phase를 별도로 진행한다.

5. boundary check를 현실과 맞춘다.
   - 유지하기로 한 legacy 화면은 raw fetch가 남지 않게 한다.
   - 삭제 또는 격리 전까지 boundary script가 실패하지 않도록 대상 범위를 명확히 조정한다.

## 리뷰 보완 사항

- 기존 계획은 레거시 후보를 나열했지만, 실제로 어떤 기준으로 유지/격리/삭제를 판단할지 부족했다.
- endpoint 계약이 현행 PFM API와 다르므로, 기능적으로 관련이 있어 보여도 임의로 통합하지 않아야 한다.
- 이번 phase의 기본값은 삭제가 아니라 분류와 boundary 정리다.

## 상세 구현 단계

1. 참조 경로를 조사한다.
   - `rg -n "PFMSimulationPage|SimulationPage|AIChatAssistant|/api/chat|NEXT_PUBLIC_BACKEND_URL" app components api lib`
   - Next.js app route에서 직접 렌더링되는지 확인한다.
   - navigation에서 접근 가능한지 확인한다.
   - 테스트에서만 참조되는지 확인한다.

2. 분류 기준을 고정한다.
   - 유지: app route 또는 navigation에서 사용자가 접근할 수 있고, 제품 의도상 필요한 기능
   - 격리: 접근 경로는 없지만 참고 구현으로 보존할 필요가 있는 기능
   - 삭제 후보: route, navigation, test, docs 어디에서도 제품 기능으로 쓰이지 않는 코드

3. 유지 대상의 API boundary를 정리한다.
   - raw `fetch`는 `lib/api/legacySimulation.ts` 같은 전용 client로 이동한다.
   - WebSocket URL 생성은 `createLegacySimulationWebSocketUrl` 같은 helper로 이동한다.
   - UI component는 client 함수와 callback만 호출한다.
   - `NEXT_PUBLIC_BACKEND_URL` 직접 읽기는 client module 내부로 제한한다.

4. `/api/chat` 정리 기준을 정한다.
   - `AIChatAssistant`가 유지 대상이면 `/api/chat` 호출을 `lib/api/legacyAiChat.ts`로 감싼다.
   - `api/chat.js`는 serverless boundary로 유지하되 Gemini SDK 호출과 prompt는 handler 안에 둔다.
   - secret은 `GEMINI_API_KEY` env만 사용하고 문서/로그에 노출하지 않는다.

5. 격리 대상의 위치를 정한다.
   - 기본값: 삭제 전에는 파일명을 바꾸지 않는다.
   - 파일 상단에 deprecated 주석을 추가하는 것은 코드 변경이므로 별도 구현 phase에서 처리한다.
   - 공식 docs에는 제품 기능으로 문서화하지 않는다.

6. boundary script 조정 기준을 정한다.
   - 유지 대상이면 raw fetch 제거 후 check 대상에 남긴다.
   - 격리 대상이면 check 대상에 남겨둘지 별도 legacy 예외 목록으로 둘지 선택한다.
   - 기본값: 제품 route에서 접근 가능한 파일은 예외 없이 check 대상에 둔다.

## adapter 기본 인터페이스

- `runLegacySimulation(body): Promise<{ taskId: string }>` 형태로 task id만 반환한다.
- `createLegacySimulationStatusWebSocketUrl(taskId): string`으로 URL 생성을 분리한다.
- `askLegacySimulationAssistant(message): Promise<{ simulation_type?: string; params?: unknown; reasoning?: string }>`로 `/api/chat` 호출을 감싼다.
- 정확한 backend response 계약이 확인되지 않은 field는 `unknown`으로 둔다.

## 회귀 방지 포인트

- 현행 `/simulation2` PFM workflow는 이 phase에서 변경하지 않는다.
- 기존 legacy demo를 유지한다면 grain shrinkage/dendrite growth 선택과 WebSocket frame 표시가 깨지지 않아야 한다.
- `/api/chat`이 유지된다면 Gemini API key는 client bundle에 노출되지 않아야 한다.
- boundary script가 의도하지 않게 현행 `Simulation2Page` 규칙을 약화하지 않아야 한다.

## 테스트 및 검증

- 사용 여부 확인:
  - `rg -n "PFMSimulationPage|SimulationPage|AIChatAssistant|/api/chat|NEXT_PUBLIC_BACKEND_URL" app components api lib`
- 유지 시 테스트:
  - adapter가 정확한 endpoint와 method를 호출하는 단위 테스트
  - WebSocket URL helper가 http/https를 ws/wss로 변환하는 테스트
  - `AIChatAssistant`가 client wrapper를 통해 loading/error를 처리하는 테스트
- 삭제 또는 격리 시 테스트:
  - route build가 깨지지 않는지 확인
  - `npm run test:boundaries` 통과

## 완료 기준

- legacy simulation 관련 코드가 사용 중/미사용/삭제 후보 중 하나로 명확히 분류된다.
- 사용 중인 legacy 외부 호출은 UI component 내부 raw fetch/WebSocket 조립을 피한다.
- endpoint 계약이 불확실한 연동은 구현을 추론하지 않고 TODO와 명시적 boundary를 남긴다.
- boundary check가 현재 의도와 일치한다.

## 관련 문서/후속 업데이트

- legacy 화면을 유지하거나 삭제하면 `docs/architecture/directory.md`, `docs/architecture/component.md` 업데이트가 필요할 수 있다.
- endpoint를 공식 PFM API로 편입하는 경우에만 `docs/api/endpoints.md`, `docs/api/specification.md` 업데이트가 필요하다.
- 이 문서는 `.codex/ref_docs/refactoring` 아래의 사용자 요청 기반 참고 계획서이며 공식 프로젝트 명세가 아니다.

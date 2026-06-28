# 프론트엔드 전역 리팩토링 개선사항 분석 보고서

작성일: 2026-06-15

## 1. 분석 개요

이 문서는 리팩토링 후 브랜치와 리팩토링 전 브랜치를 비교해 프론트엔드 전역 리팩토링의 개선 효과와 남은 리스크를 정리한다.

성능 개선은 측정 근거가 있을 때만 주장하고, 코드 구조 개선과 런타임 성능 개선은 분리해서 해석한다.

### 개선 항목 Before/After 요약

아래 표는 성능 지표가 아니라, 리팩토링으로 개선 근거가 확인된 구조/품질 항목만 정리한 것이다.

| 개선 영역 | Before | After | 이해관계자 관점의 의미 |
| --- | --- | --- | --- |
| 대형 페이지 책임 축소 | `Simulation2Page.tsx` 2,538줄, `AdminPage3.tsx` 2,954줄의 대형 컨테이너 중심 | `Simulation2Page.tsx` 1,933줄, `AdminPage3.tsx` 1,282줄로 축소하고 simulation/admin 관련 모듈로 분리 | 한 파일 수정에 따른 회귀 범위가 줄고, 담당자가 기능 단위로 코드를 추적하기 쉬워졌다. |
| API 경계 분리 | `lib/api` 5개 파일, 주요 page API 호출 후보 43건, 주요 page `/api/v1` 문자열 34건 | `lib/api` 26개 파일, 주요 page API 호출 후보 20건, 주요 page `/api/v1` 문자열 5건 | 화면 코드가 endpoint 세부사항에 덜 의존해 API 변경 대응과 장애 지점 추적이 쉬워졌다. |
| Presentation 책임 명확화 | UI, workflow, API 호출, 상태 전이가 큰 page 내부에 섞여 있음 | `ChatPanel`, `ParameterPanel`, `ResultWorkspace`, workflow helper/mapper, session hook 등으로 분리 | 화면 수정, workflow 수정, API 연동 수정의 영향 범위를 분리해 리뷰와 QA가 쉬워졌다. |
| 타입 안정성 | `any` 후보 96건, TypeScript suppression 2건 | `any` 후보 2건, TypeScript suppression 0건 | 런타임에 발견되던 데이터 형태 오류를 개발 단계에서 더 많이 차단할 수 있다. |
| 자동 검증 기반 | 테스트 파일 8개 중심, 구조 경계 검증 부족 | 테스트 파일 41개, Vitest 235개 통과, boundary/circular/strict-scope/diff-check 게이트 추가 | 리팩토링 후에도 핵심 흐름이 깨졌는지 CI/로컬에서 더 빨리 감지할 수 있다. |
| UX 오류 격리 | API 오류, validation, download 실패 처리 책임이 화면별로 흩어질 가능성이 큼 | error envelope, upstream diagnostics, result download 실패 격리 테스트와 공통 처리 경계 추가 | 일부 요청 실패가 전체 화면 실패로 번지는 위험을 줄이고, 사용자에게 더 일관된 오류 상태를 보여줄 수 있다. |
| 유지보수 문서화 | 리팩토링 판단 기준과 검증 계획이 코드 변경과 분리되거나 부재 | `.codex` 규칙, `docs` 분석 문서, 검증 스크립트가 함께 추가 | 이후 작업자가 같은 기준으로 구조 변경과 성능 검증을 반복할 수 있다. |

주의: 위 항목은 유지보수성, 안정성, 변경 용이성 개선 근거다. 현재 측정 기준으로는 초기 로딩 성능 개선을 주장하지 않는다.

## 2. 비교 대상 브랜치

| 구분 | 브랜치 | Commit |
| --- | --- | --- |
| After | `dev` | `21285a4` |
| Before 후보 | `vtk-js적용` | `17ef5e5` |
| 공통 기준점 | merge-base | `17ef5e5` |

주의: 사용자 요청의 비교 대상은 `vts-js적용`이었지만, 현재 로컬/원격 refs에는 해당 브랜치가 없고 `vtk-js적용`만 존재한다. 따라서 본 분석은 실행 가능한 before 후보인 `vtk-js적용...HEAD` 기준으로 수행했다. 최종 발표/공식 문서에서는 브랜치명 확인이 필요하다.

## 3. 측정 및 분석 환경

### Git 상태

- 현재 브랜치: `dev`
- working tree: clean
- 코드 수정: 없음
- 비교 기준: `git diff "vtk-js적용...HEAD"`

### 로그인 테스트 조건

로그인이 필요한 수동 DevTools 시나리오는 동일 계정으로 수행한다.

- ID: `test`
- PW: `testtest`

각 측정 전 브라우저 상태를 동일하게 맞춘다.

- Local Storage
- Session Storage
- Cookies
- IndexedDB
- Cache Storage
- Service Workers
- Browser Cache

권장 방식은 before와 after를 같은 포트에서 순차 실행하는 것이다. 병렬 실행이 필요하면 cookie/session/cache 충돌 가능성과 로컬 서버 동시 실행에 따른 CPU/메모리 간섭을 결과에 기록한다.

## 4. 전체 변경 규모 요약

| 항목 | 값 |
| --- | ---: |
| 변경 파일 | 347 |
| 추가 라인 | 40,299 |
| 삭제 라인 | 5,480 |
| 추가 파일 | 233 |
| 수정 파일 | 113 |
| 삭제 파일 | 1 |

주요 변경 영역:

| 영역 | 변경 파일 | 추가 | 삭제 |
| --- | ---: | ---: | ---: |
| `components` | 139 | 15,677 | 4,871 |
| `.codex` | 117 | 15,583 | 0 |
| `lib` | 38 | 4,148 | 438 |
| `docs` | 17 | 1,608 | 31 |
| `scripts` | 9 | 2,341 | 0 |

해석:

- 변경량은 단순 코드 수정 수준이 아니라 page, component, API helper, test, 문서, 검증 스크립트를 포함한 전역 리팩토링 규모다.
- `.codex`와 `docs` 추가량이 크므로 리팩토링 계획/검증 기록이 함께 들어온 변경이다.
- `components`와 `lib/api` 변경이 크므로 UI 책임 분리와 API 경계 분리가 핵심 변경으로 보인다.

## 5. 아키텍처 개선사항

### 페이지 컨테이너 책임 축소

| 파일 | Before 라인 | After 라인 | 변화 |
| --- | ---: | ---: | ---: |
| `components/pages/Simulation2Page.tsx` | 2,538 | 1,933 | -605 |
| `components/pages/AdminPage3.tsx` | 2,954 | 1,282 | -1,672 |

개선 해석:

- 대형 페이지 컨테이너의 절대 라인 수가 줄었다.
- 줄어든 코드가 단순 삭제가 아니라 `components/pages/simulation2/*`, `components/simulation/*`, `lib/api/*`, admin presenter/hook/helper로 이동했는지 함께 확인해야 한다.
- 실제 변경 목록상 `components/pages/simulation2` 17개, `components/simulation` 25개, `lib/api` 26개 파일이 변경되어 책임 분리 근거가 있다.

남은 리스크:

- `Simulation2Page.tsx`는 여전히 1,900줄 이상으로 큰 편이다.
- 추가 분리로 인해 파일 수와 추상화가 늘었으므로, 변경 추적 비용이 증가했는지도 별도 평가가 필요하다.

## 6. 컴포넌트 구조 개선사항

새로 분리된 주요 Simulation2 파일:

<<<<<<< Updated upstream
- `components/pages/simulation2/ChatPanel.tsx`
- `components/pages/simulation2/ParameterPanel.tsx`
- `components/pages/simulation2/GeneratedInputFileCard.tsx`
- `components/pages/simulation2/ResultWorkspace.tsx`
- `components/pages/simulation2/workflowTypes.ts`
- `components/pages/simulation2/workflowHelpers.ts`
- `components/pages/simulation2/workflowMappers.ts`
- `components/pages/simulation2/useJobMonitorSession.ts`
- `components/pages/simulation2/useVisualizationSession.ts`
=======
- `components/pages/simulation/simulation2/ChatPanel.tsx`
- `components/pages/simulation/simulation2/ParameterPanel.tsx`
- `components/pages/simulation/simulation2/GeneratedInputFileCard.tsx`
- `components/pages/simulation/simulation2/ResultWorkspace/ResultWorkspace.tsx`
- `components/pages/simulation/simulation2/workflowTypes.ts`
- `components/pages/simulation/simulation2/workflowHelpers.ts`
- `components/pages/simulation/simulation2/workflowMappers.ts`
- `components/pages/simulation/simulation2/useJobMonitorSession.ts`
- `components/pages/simulation/simulation2/useVisualizationSession.ts`
>>>>>>> Stashed changes

새로 분리된 simulation UI/API intent 파일:

- `components/simulation/ResultExplorerPanel.tsx`
- `components/simulation/VisualizationControlBar.tsx`
- `components/simulation/SessionListView.tsx`
- `components/simulation/useChatSessions.ts`
- `components/simulation/useSimulationList.ts`
- `components/simulation/useSimulationJobResults.ts`
- `components/simulation/useResultExplorerData.ts`

개선 해석:

- 화면 조립, 사용자 intent, workflow mapping, monitoring lifecycle, API query가 더 좁은 단위로 분리되었다.
- `VisualizationControlBar` 테스트가 "API를 직접 호출하지 않고 intent만 emit"하는 계약을 검증하므로 Presentation 경계가 명확해졌다.

## 7. API Layer 개선사항

| 항목 | Before | After |
| --- | ---: | ---: |
| `lib/api` 파일 수 | 5 | 26 |
| 주요 page API 호출 후보 | 43 | 20 |
| 주요 page `/api/v1` 문자열 | 34 | 5 |

측정 범위:

- `components/pages/Simulation2Page.tsx`
- `components/pages/PFMSimulationPage.tsx`
- `components/pages/AdminPage3.tsx`

개선 해석:

- page 계층의 raw API 호출과 endpoint 문자열 조립이 줄었다.
- `lib/api/chatSessions.ts`, `simulations.ts`, `jobs.ts`, `results.ts`, `visualizations.ts`, `admin.ts`, `http.ts`, `errors.ts` 등이 API 경계 역할을 맡는다.
- `npm run test:boundaries`가 통과해 PFM API helper 경계 회귀 방지가 작동한다.

남은 리스크:

- page 계층의 API 호출 후보가 0은 아니다. 남은 호출이 auth gate, legacy path, 또는 허용된 adapter 호출인지 파일별 확인이 필요하다.

## 8. 상태 관리 및 Hook 구조 개선사항

추가된 hook/상태 경계:

- `components/pages/simulation2/useJobMonitorSession.ts`
- `components/pages/simulation2/useVisualizationSession.ts`
- `components/simulation/useChatSessions.ts`
- `components/simulation/useSimulationList.ts`
- `components/simulation/useSimulationJobResults.ts`
- `components/simulation/useResultExplorerData.ts`
- `components/pages/adminUrlState.ts`
- `components/pages/adminPolling.ts`

개선 해석:

- WebSocket lifecycle, polling, URL state, list/query state가 대형 page 내부에서 분리되었다.
- 상태 전이와 API 요청을 테스트 가능한 단위로 검증할 수 있게 되었다.
- `ResultExplorerPanel` 테스트가 stale response 무시, 수동 field catalog 로드, download 실패 격리를 검증한다.

## 9. 타입 안정성 개선사항

| 항목 | Before | After |
| --- | ---: | ---: |
| `any` 매치 수 | 96 | 2 |
| `@ts-ignore` / `@ts-expect-error` | 2 | 0 |
| 테스트 파일 수 | 8 | 41 |

주의: `any` 매치 수는 정규식 기반 정적 검색 결과다. 주석/문자열 포함 가능성이 있으므로 엄밀한 타입 안정성 지표가 아니라 변화 방향을 보는 보조 지표다.

개선 해석:

- explicit DTO, shared type, workflow type, mapper test가 증가했다.
- `tsconfig.strict-scope.json`이 추가되어 전체 strict 전환 전에도 선택 범위 strict 검증이 가능하다.
- `npm run test:strict-scope`가 통과했다.

## 10. 중복 코드 제거 및 공통화

추가된 공통/경계 모듈:

- `components/common/ApiErrorDetailsPanel.tsx`
- `components/common/ApiErrorNotice.tsx`
- `lib/api/errors.ts`
- `lib/api/http.ts`
- `lib/authTokenStorage.ts`
- `lib/cmsUtils.ts`
- `lib/env.ts`

개선 해석:

- error envelope 표시, path/query/download/WS URL 처리, auth token storage, public env validation이 공통 경계로 이동했다.
- 같은 패턴이 page/component 내부에 흩어져 있던 상태에서 공통 helper로 수렴했다.

남은 리스크:

- 공통화는 shared chunk 증가를 유발할 수 있다. 실제 bundle 측정에서 일부 route의 First Load JS가 증가했으므로 유지보수성 개선과 초기 로딩 비용 증가는 분리해 보고해야 한다.

## 11. UX 안정성 개선사항

추가/강화된 UX 안정성 근거:

- `ApiErrorNotice`, `ApiErrorDetailsPanel`로 backend error envelope 표시 공통화
- validation details, upstream diagnostics, redaction 처리 테스트 추가
- cancel 실패 시 local job 상태를 거짓 `cancelled`로 바꾸지 않는 테스트 존재
- result download 실패가 panel 전체 실패로 번지지 않는 테스트 존재
- field catalog 자동 호출을 막고 사용자 액션 기준으로 호출하는 테스트 존재

## 12. 자동 검증 결과

현재 `dev` 브랜치에서 실행한 결과:

| 명령 | 결과 |
| --- | --- |
| `npm.cmd run test:boundaries` | 통과, PFM API boundary check passed |
| `npm.cmd run test:circular` | 통과, 282 source files / 793 internal dependency edges 검사 |
| `npm.cmd run test:strict-scope` | 통과 |
| `npm.cmd run test:diff-check` | 통과 |
| `npm.cmd run test:run` | 통과, 41 files / 235 tests |
| `npm.cmd run lint` | 통과 |
| `npm.cmd run build` | 통과, 더미 public env 사용 |

빌드 조건:

- `NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY=dummy-anon-key`
- `NEXT_PUBLIC_EMAILJS_SERVICE_ID=dummy-service`
- `NEXT_PUBLIC_EMAILJS_TEMPLATE_ID=dummy-template`
- `NEXT_PUBLIC_EMAILJS_PUBLIC_KEY=dummy-public-key`
- `NEXT_PUBLIC_PFM_API_URL=https://pfm.example.com`
- `NEXT_PUBLIC_BACKEND_URL=https://legacy.example.com`
- `NEXT_PUBLIC_LAB_SERVER_URL=https://lab.example.com`

주의: 위 값은 build 검증용 더미 public env이며 실제 서비스 연결 성능을 의미하지 않는다.

## 13. Build / Bundle 정적 성능 결과

### Route별 First Load JS 주요 변화

| Route | Before | After | 변화 | 해석 |
| --- | ---: | ---: | ---: | --- |
| `/simulation2` | 297 kB | 338 kB | +41 kB | 리팩토링 후 초기 JS 비용 증가 가능성 |
| `/pfm_chat/login` | 131 kB | 133 kB | +2 kB | 거의 유사, 성능 개선 단정 불가 |
| `/cmsl20042` | 340 kB | 346 kB | +6 kB | 소폭 증가 |
| `/cmsl20043` | 176 kB | 183 kB | +7 kB | 소폭 증가 |
| `/introduction` | 396 kB | 396 kB | 0 kB | 변화 없음 |
| shared by all | 102 kB | 102 kB | 0 kB | 공통 shared JS는 route table 기준 동일 |

### `.next/static` 크기 비교

| 항목 | Before | After | 변화 |
| --- | ---: | ---: | ---: |
| 파일 수 | 153 | 155 | +2 |
| raw bytes | 5,790,637 | 5,926,809 | +136,172 |
| gzip bytes | 2,479,518 | 2,522,027 | +42,509 |
| brotli bytes | 2,261,450 | 2,295,773 | +34,323 |

성능 해석:

- 정적 build 지표만 보면 after의 전체 static asset 크기는 소폭 증가했다.
- `/simulation2` First Load JS도 증가했으므로 "리팩토링으로 초기 로딩 성능이 개선됐다"는 주장은 현재 근거로는 할 수 없다.
- 다만 구조 분리, error handling, 테스트 가능성은 명확히 개선되었다.
- 실제 사용자 체감 성능은 DevTools Performance/Network에서 login 후 interaction, 중복 API 호출, long task, waterfall을 별도로 측정해야 한다.

## 14. Chrome DevTools Protocol before/after 단일 Cold-load 비교

아래 값은 before 후보 `vtk-js적용` 브랜치와 after `dev` 브랜치의 production build를 각각 `next start -p 3000`으로 순차 실행한 뒤, Chrome headless의 DevTools Protocol(CDP)로 수집한 route별 단일 cold-load 샘플이다.

측정 조건:

- Playwright 미사용
- Chrome DevTools Protocol 직접 사용
- viewport: `1440x900`
- 각 route 측정 전 browser cache, cookies, origin storage 초기화
- `Network.setCacheDisabled(true)` 적용
- concrete route만 측정, `[id]` dynamic route는 실제 데이터 ID가 없어 제외
- 더미 public env 사용
- `/simulation2`는 access token이 없어 `/pfm_chat/login`으로 redirect된 상태를 측정

주의:

- 단일 샘플이므로 평균/median/p90/p95가 아니다.
- 더미 public env 때문에 일부 external/API 요청 실패가 포함되어 있다.
- 반복 비교가 아니므로 성능 개선 결론으로 사용하지 않는다.
- 아래 수치는 "병목 후보를 찾기 위한 1차 DevTools 비교"로만 본다.
- Load 개선율은 `(Before Load - After Load) / Before Load` 기준이며, 양수면 after가 더 빠르다.

| Route | Before Load | After Load | Load 차이 | Load 개선율 | Before FCP | After FCP | Before LCP | After LCP | Req 차이 | Transfer 차이 | 비고 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `/` | 209 ms | 215 ms | +6 ms | -2.9% | 220 ms | 220 ms | 220 ms | 220 ms | +1 | +3 KB |  |
| `/board/gallery` | 249 ms | 246 ms | -3 ms | 1.2% | 204 ms | 204 ms | 320 ms | 304 ms | +2 | +4 KB |  |
| `/board/news` | 187 ms | 178 ms | -9 ms | 4.8% | 192 ms | 148 ms | 192 ms | 148 ms | +2 | +4 KB |  |
| `/cmsl2004` | 154 ms | 165 ms | +11 ms | -7.1% | 124 ms | 108 ms | 288 ms | 292 ms | +2 | +5 KB |  |
| `/cmsl20042` | 179 ms | 194 ms | +15 ms | -8.4% | 144 ms | 148 ms | 312 ms | 312 ms | +2 | +5 KB |  |
| `/cmsl20043` | 154 ms | 173 ms | +19 ms | -12.3% | 144 ms | 140 ms | 144 ms | 140 ms | +1 | +8 KB |  |
| `/contact` | 672 ms | 673 ms | +1 ms | -0.1% | 164 ms | 168 ms | 164 ms | 168 ms | +2 | +4 KB |  |
| `/forgot-password` | 231 ms | 241 ms | +10 ms | -4.3% | 208 ms | 208 ms | 208 ms | 208 ms | +2 | +3 KB |  |
| `/introduction` | 461 ms | 531 ms | +70 ms | -15.2% | 216 ms | 280 ms | 216 ms | 280 ms | +2 | +5 KB | 반복 측정 후보 |
| `/people/alumni` | 165 ms | 162 ms | -3 ms | 1.8% | 124 ms | 148 ms | 124 ms | 148 ms | 0 | +4 KB |  |
| `/people/members` | 164 ms | 171 ms | +7 ms | -4.3% | 144 ms | 164 ms | 144 ms | 164 ms | +1 | +5 KB |  |
| `/people/professor` | 150 ms | 173 ms | +23 ms | -15.3% | 104 ms | 168 ms | 104 ms | 168 ms | +1 | +3 KB |  |
| `/pfm_chat/login` | 251 ms | 275 ms | +24 ms | -9.6% | 312 ms | 332 ms | 312 ms | 332 ms | +2 | +3 KB |  |
| `/publications` | 225 ms | 188 ms | -37 ms | 16.4% | 136 ms | 156 ms | 320 ms | 272 ms | +1 | +4 KB | 개선 후보 |
| `/research/biodegradable` | 159 ms | 158 ms | -1 ms | 0.6% | 152 ms | 124 ms | 152 ms | 124 ms | +2 | +4 KB |  |
| `/research/films` | 160 ms | 164 ms | +4 ms | -2.5% | 128 ms | 148 ms | 128 ms | 148 ms | +2 | +4 KB |  |
| `/research/pfm` | 155 ms | 168 ms | +13 ms | -8.4% | 100 ms | 148 ms | 100 ms | 148 ms | +2 | +4 KB |  |
| `/reset-password` | 162 ms | 213 ms | +51 ms | -31.5% | 152 ms | 160 ms | 152 ms | 160 ms | +2 | +4 KB | 반복 측정 후보 |
| `/simulation2` | 204 ms | 262 ms | +58 ms | -28.4% | 216 ms | 264 ms | 216 ms | 264 ms | +4 | +43 KB | 비인증 redirect |
| `/viewer` | 149 ms | 156 ms | +7 ms | -4.7% | 120 ms | 140 ms | 356 ms | 376 ms | +2 | +4 KB |  |

### 비교 관찰

- 단일 샘플 기준 Load event는 20개 route 중 5개 개선, 15개 악화로 측정되었다.
- 전체 평균 Load는 222.0 ms에서 235.3 ms로 +13.3 ms, median Load는 172 ms에서 183 ms로 +11 ms 증가했다.
- 전체 median request 수는 +2, median transfer size는 +3.5 KB 증가했다. failed request median은 before/after 모두 3건으로 동일하다.
- 악화 폭이 큰 후보는 `/introduction`(+70 ms), `/simulation2`(+58 ms), `/reset-password`(+51 ms)이다.
- 개선 폭이 큰 후보는 `/publications`(-37 ms), `/board/news`(-9 ms)이다.
- `/simulation2`는 실제 simulation 화면이 아니라 login redirect 결과이므로 authenticated flow에서 별도 측정해야 한다.
- 대부분의 route 차이는 수 ms에서 수십 ms 수준이므로, 이 표만으로 성능 개선 또는 회귀를 단정하지 않는다.

## 15. DevTools Network/Performance 추가 비교 필요 항목

이번에 수집한 것은 before/after 단일 cold-load 샘플이다. 다음 항목은 아직 로그인 상태와 반복 측정 기준으로 수집되지 않았다.

- warm navigation request count
- 실제 backend/API response time
- duplicate API calls
- login 이후 초기 데이터 waterfall
- WebSocket 연결/close/retry 패턴
- 10회 반복 median/p90
- 로그인 후 before branch와 after branch의 동일 조건 비교

추가 측정 시 전제:

- 동일 백엔드 환경
- 동일 테스트 계정
- 동일 데이터 개수와 상태
- DB seed 또는 테스트 데이터 상태 기록
- 서버 cold start 여부 기록
- backend log error 여부 기록

API 응답 시간이 달라져도 프론트엔드 리팩토링 효과로 바로 단정하지 않는다.

추가 Performance 분석 주의:

- Chrome DevTools Performance에서 반복 scripting/rendering 작업이 보이면 "불필요한 re-render 가능성"으로만 기록한다.
- 특정 React component re-render 원인으로 단정하려면 React DevTools Profiler 또는 별도 instrumentation이 필요하다.

## 16. Lighthouse 계획

Lighthouse는 보조 지표로만 사용한다.

- 각 브랜치 동일 조건 3회 이상 실행
- median 기록
- Performance score, FCP, LCP, TBT, CLS, Speed Index 수집
- Lighthouse 점수만으로 성능 개선을 주장하지 않는다.

## 17. 반복 측정 기준

| 반복 횟수 | 사용할 통계 |
| --- | --- |
| 5회 | median, min, max 중심 |
| 10회 | median, average, min, max, 참고용 p90 |
| 20회 이상 | p95를 보조 지표로 사용 |

수동 DevTools 측정은 10회를 기본 권장한다. 5회 측정에서 p95는 최댓값에 가까워 통계적 의미가 약하다.

## 18. Admin 시나리오 조건

`test/testtest` 계정에 admin 권한이 있는 경우에만 admin route를 측정한다.

권한이 없다면 admin route는 제외하고 일반 사용자 핵심 플로우로 대체한다. 이 경우 admin 성능 측정은 "권한 계정 필요"로 남긴다.

## 19. 개선 효과 요약

근거 기반으로 주장 가능한 개선:

- 대형 page container 라인 수 감소
- API helper 계층 확대
- 주요 page의 raw API 호출 및 `/api/v1` 문자열 감소
- `any` 및 TypeScript suppression 감소
- 테스트 파일 수 증가
- strict-scope, boundary, circular import, diff check 같은 검증 게이트 추가
- error envelope 표시 및 validation/upstream diagnostics 처리 공통화
- result/visualization/job/session 흐름에 대한 회귀 테스트 확대

아직 주장하면 안 되는 것:

- 초기 로딩 성능 개선
- `/simulation2` bundle 비용 감소
- API response time 개선
- Chrome DevTools 기준 main thread 비용 감소
- Lighthouse score 개선

현재 build 기준으로는 `/simulation2` First Load JS와 `.next/static` 크기가 증가했고, CDP before/after 단일 cold-load 비교에서도 after의 Load median/avg가 소폭 증가했다. 따라서 성능 개선 주장은 10회 이상 반복 측정과 로그인 후 핵심 플로우 측정 전에는 작성하지 않는다.

## 20. 남은 리스크

- 요청 브랜치명 `vts-js적용`과 실제 ref `vtk-js적용` 불일치
- `/simulation2` First Load JS 증가
- 전체 static asset gzip/brotli 크기 소폭 증가
- `Simulation2Page.tsx`는 여전히 큰 컨테이너
- page 계층의 API 호출 후보가 완전히 0은 아님
- DevTools 동적 측정은 before/after 단일 cold-load 샘플만 수행됐고, 로그인 후 warm navigation/interaction 반복 측정은 아직 없음
- 모든 route에서 failed request가 관찰되어 실제 env 기준 재측정 필요
- backend 데이터 상태가 고정되지 않으면 API response time 비교가 오염될 수 있음
- admin route는 테스트 계정 권한에 따라 측정 가능 여부가 달라짐

## 21. 후속 실행 단계

1. 비교 대상 브랜치명이 `vts-js적용`인지 `vtk-js적용`인지 확정한다.
2. clean Chrome profile 또는 incognito 환경을 준비한다.
3. 실제 public env/backend 연결 상태에서 failed request 원인을 먼저 제거하거나 분류한다.
4. before를 3000번 포트에서 실행하고 DevTools/CDP 측정을 10회 수행한다.
5. 브라우저 storage/cache/cookie/service worker를 초기화한다.
6. after를 같은 3000번 포트에서 실행하고 동일 시나리오를 10회 수행한다.
7. Network HAR, Performance recording, Lighthouse median, Coverage 결과를 표로 정리한다.
8. 성능 개선과 유지보수성 개선을 분리해 최종 발표자료를 작성한다.

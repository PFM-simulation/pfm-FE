# pfm-FE 디렉터리

## 현재 구조

```text
app/                       Next.js App Router route, layout, route handler
api/                       Vercel/legacy API function
components/
  pages/                   화면 단위 orchestration
  simulation/              /simulation2 전용 UI, result, viewer, workbench
  ui/                      shadcn/Radix primitive
hooks/                     재사용 React hook
lib/
  api/                     리소스별 backend adapter와 DTO
  apiClient.ts             auth, refresh, timeout, 공통 오류
pages/                     Pages Router 호환 파일
public/                    정적 asset
scripts/                   정적 경계와 QA 보조 도구
docs/
  api/specification.md     프런트가 소비하는 API 상세 계약
  architecture/            현재 구조, component, state, flow, environment
.codex/
  ai_rule_developer/       프로젝트 작업 규칙
  hooks/                   project-local Codex hook과 test
  ref_docs/pfm-api-server/ 선별된 backend 참고자료
```

## 주요 진입점

| Path | 역할 |
| --- | --- |
| `app/layout.tsx` | 전역 layout |
| `app/providers.tsx` | QueryClient, language, toast provider |
| `app/simulation2/page.tsx` | PFM simulation route |
| `app/api/v1/[...path]/route.ts` | same-origin PFM proxy |
| `components/pages/simulation/Simulation2Page.tsx` | simulation workflow orchestration |
| `components/simulation/workbench/SimulationTreeSidebar.tsx` | session과 Job 이력 tree |
| `components/pages/simulation/simulation2/ParameterPanel.tsx` | parameter 편집 UI |
| `components/simulation/results/ResultExplorerPanel.tsx` | result 탐색 UI |
| `components/simulation/viewer/VtkResultViewer.tsx` | direct VTK.js viewer |
| `lib/apiClient.ts` | 공통 client/auth/error 경계 |
| `lib/api/*.ts` | 리소스별 API adapter |

## 문서 인벤토리

| 문서 | 언제 읽는가 |
| --- | --- |
| `docs/architecture/architecture.md` | 제품/계층/API 경계 변경 |
| `docs/architecture/component.md` | 컴포넌트·hook·helper 소유권 변경 |
| `docs/architecture/directory.md` | 주요 경로 이동·추가·삭제 |
| `docs/architecture/environment.md` | 환경 변수와 upstream origin 변경 |
| `docs/architecture/flow.md` | 사용자 관찰 가능 workflow 변경 |
| `docs/architecture/state.md` | 상태 소유권·enum·전이 변경 |
| `docs/api/specification.md` | endpoint/request/response/error 계약 변경 |

## Backend 참고자료

`.codex/ref_docs/pfm-api-server`에는 프런트가 직접 소비하는 다음 자료만 유지한다.

- `api/endpoints.md`: endpoint 탐색용 짧은 index.
- `api/specification.md`: 루트 명세와 upstream 차이를 확인할 때 필요한 endpoint 절.
- `api/lab_runtime_frontend_development_guide.md`: Lab runtime integration 참고.
- `architecture/vtk_visualization_proxy_flow.md`: VTK file 인증 proxy 흐름.

Backend 배포, logging, 내부 component/state, DB schema/migration과 일회성 전달 문서는 프런트 저장소에 복제하지 않는다.

## 유지 규칙

- 날짜별 추가 내역과 일회성 handoff를 이 문서에 누적하지 않는다. 현재 구조만 유지한다.
- 파일을 이동하거나 새 계층을 추가할 때만 관련 행을 갱신한다.
- 생성 cache, browser profile, test artifact, dependency 폴더는 문서화 대상이 아니다.

# pfm-FE 작업 컨텍스트

이 파일은 Codex용 최소 운영 색인이다. 프로젝트 계약은 루트 `docs/`와 현재 소스·설정·테스트가 소유한다.

## 읽기 원칙

1. 이 파일을 한 번 읽고 아래 표에서 현재 작업에 해당하는 문서만 선택한다.
2. `docs/`와 `.codex/ref_docs` 전체를 매 작업마다 순회하지 않는다.
3. `.codex/ref_docs`는 루트 문서와 실제 구현만으로 upstream 계약을 판단할 수 없을 때만 연다.
4. 날짜형 audit, handoff, validation 문서를 새로 만들지 않는다. 일회성 판단과 증거는 Git 이력, 이슈 또는 PR에 남긴다.

## 제품 경계

| 영역 | 주요 경로 | 데이터/API 경계 | 변경 원칙 |
| --- | --- | --- | --- |
| 공공 사이트·CMS/게시판 | `/`, `/board/*`, `/people/*`, `/research/*`, `/cmsl*`, 관리자 화면 | `lib/api/cms.ts`, `/api/v1/cms*`, `/api/v1/admin/cms*` | 별도 요청이 없으면 기능·인증·스타일을 수정하지 않는다. |
| PFM 시뮬레이션 | `/simulation2`, `/simulation2/experiments`, `/simulation2/feedback-sheet`, `/viewer` | PFM auth/session/simulation/job/result adapter | session, simulation, job, result 식별자와 상태를 섞지 않는다. |
| 레거시 AI | `api/chat.js`와 명시된 legacy helper | 별도 외부 AI 연동 | PFM API origin이나 proxy fallback으로 사용하지 않는다. |

CMS와 simulation은 같은 Next.js 프런트에 있지만 인증 상태와 style/theme 소유권을 분리한다. 현재 CMS 런타임은 PFM backend API와 MySQL 계약을 기준으로 한다.

## 의존 방향

```text
app route/page
  -> page/feature component
    -> hook 또는 pure workflow helper
      -> lib/api/*
        -> lib/apiClient.ts
          -> same-origin /api/v1/*
            -> app/api/v1/[...path]/route.ts
              -> PFM backend
```

- UI가 endpoint, 인증 header, backend DTO mapping을 직접 소유하지 않는다.
- TanStack Query는 server state를, React state/context와 기존 Zustand store는 화면·초안 상태를 소유한다.
- `components/ui`는 shadcn primitive이고 제품 정책을 넣지 않는다.

## 핵심 실행 계약

- 브라우저 PFM JSON 요청은 same-origin `/api/v1/*`를 사용한다. Proxy origin은 `NEXT_PUBLIC_PFM_API_URL`, 그다음 legacy `NEXT_PUBLIC_PFM_API_BASE_URL`만 사용한다.
- 한 simulation에는 `submitted`/`pending`/`running` Job을 동시에 하나만 허용한다. Terminal Job 뒤에는 현재 canonical snapshot이 실행 가능할 때 같은 simulation에 순차 Job을 제출할 수 있다.
- Job monitor는 event `sync=true` 뒤 detail `sync=false` HTTP polling을 사용하고, terminal 상태는 같은 `jobId` 안에서만 유지한다.
- `/simulation2` 기본 viewer는 result API의 VTK XML을 VTK.js로 직접 렌더링한다. 브라우저가 Lab/Gateway URL을 직접 호출하지 않는다.

## 문서 라우팅

| 질문 | 먼저 볼 루트 문서 | 필요할 때만 볼 backend 참고자료 |
| --- | --- | --- |
| 전체 구조·의존 방향 | `docs/architecture/architecture.md`, `directory.md` | 없음 |
| 컴포넌트·상태 소유권 | `docs/architecture/component.md`, `state.md` | 없음 |
| 사용자·Job·결과 흐름 | `docs/architecture/flow.md` | 없음 |
| 환경 변수·origin | `docs/architecture/environment.md` | 없음 |
| API 계약 | `docs/api/specification.md`의 해당 endpoint 절 | `.codex/ref_docs/pfm-api-server/api/endpoints.md`, 필요 시 upstream `specification.md` 해당 절 |
| Lab runtime | 관련 소스와 테스트 | `.codex/ref_docs/pfm-api-server/api/lab_runtime_frontend_development_guide.md` |
| VTK 인증 proxy | result adapter와 proxy source | `.codex/ref_docs/pfm-api-server/architecture/vtk_visualization_proxy_flow.md` |

## 검증 선택

- 문서·Codex 규칙만 변경: 선택 문서의 conflict marker/경로, Markdown 구조, hook test, `git diff --check`, 최종 status.
- 코드/API 경계 변경: 관련 unit test와 필요한 boundary/type/lint 검사.
- UI/route/auth/반응형/접근성/motion 변경: localhost browser QA로 render, interaction, viewport, keyboard/focus, console, network, screenshot 확인.
- 넓은 test/build와 commit/push/deploy는 변경 위험 또는 명시적 요청이 있을 때만 수행한다.

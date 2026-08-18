# pfm-FE 컴포넌트 경계

## 분리 기준

| 계층 | 책임 | 금지 |
| --- | --- | --- |
| `app/**/page.tsx`, layout, route | route 진입, provider, guard, proxy | 대형 화면 로직과 backend 도메인 규칙 복제 |
| `components/pages/*` | 화면 단위 orchestration | endpoint·인증 header 직접 조립 |
| Feature component | 표시, 입력, 접근성, 사용자 intent 전달 | 다른 제품 영역의 상태/theme 소유 |
| Hook | query/mutation과 UI lifecycle 조합 | 재사용 가능한 순수 규칙을 closure 안에 중복 |
| Pure helper/module | validation, mapping, 상태 전이 | React·DOM·network 의존 |
| `lib/api/*` | endpoint, DTO, query/body/binary 정책 | UI component import |
| `components/ui/*` | shadcn/Radix primitive | 제품별 비즈니스 로직 |

## 주요 소유자

| 영역 | 주 소유자 | 경계 |
| --- | --- | --- |
| 공통 navigation | `components/Header.tsx`, `components/Navigation.tsx` | route 표시와 session action만 담당한다. |
| Simulation orchestration | `components/pages/simulation/Simulation2Page.tsx` | session/simulation/job/result 흐름을 조합하고 transport는 adapter에 위임한다. |
| Workflow model | `components/pages/simulation/simulation2/workflowTypes.ts`, `workflowMappers.ts`, `workflowHelpers.ts` | DTO를 화면 상태로 변환하고 terminal 안정성을 유지한다. |
| Session/job tree | `components/simulation/workbench/SimulationTreeSidebar.tsx` | session 아래 Job 이력, pagination, rename/delete intent를 표시한다. |
| Chat | `components/pages/simulation/simulation2/ChatPanel.tsx` | 메시지와 사용자 입력을 표시하고 API 호출은 상위 callback/adapter로 위임한다. |
| Parameter editor | `ParameterPanel.tsx`와 인접 mapper/helper | dictionary 기반 draft와 save intent를 담당한다. |
| Result explorer | `components/simulation/results/*` | Job/result 선택과 파일 action을 표시한다. |
| VTK viewer | `components/simulation/viewer/*` | result content 렌더링, cache, color map, 분석과 browser-local export를 담당한다. |
| Admin/CMS | `components/pages/admin/*`, `components/pages/cms/*` | CMS 전용 auth/API/style 경계를 유지한다. |

## 계약 규칙

- UI에서 backend URL, token, request serialization, response normalization을 직접 작성하지 않는다.
- Server state는 TanStack Query 또는 화면 orchestration이 관리하고, 동일 데이터를 별도 store에 이유 없이 복제하지 않는다.
- PFM draft와 canonical snapshot은 별도 모델이다. Save/Run 전에 adapter/helper 경계에서 변환한다.
- 공통화는 두 곳 이상에서 같은 책임과 변경 이유를 가질 때만 한다.
- `/cmsl*`의 selector/token을 `/simulation2`에 전파하거나 반대로 공유하지 않는다.

## 테스트 경계

- Pure helper와 adapter는 unit test로 path, mapping, 상태 전이를 고정한다.
- Component test는 사용자에게 보이는 상태, action 전달, 접근성 계약을 검증한다.
- UI/route/auth/반응형 변경은 정적 테스트에 더해 localhost browser QA가 필요하다.
- 문서만 바뀐 경우 browser QA나 전체 application suite를 실행하지 않는다.

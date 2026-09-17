# 원본 결과 필드 채팅 연결

2026-09-14. `origin/dev` `8914f2c`에서 작업했다. API 기준은 같은 날 dev `ebc580f`의
기존 manifest/chunk 계약과 이번 결과 분석 계약 추가분이다.

## 동작

2026-09-17 서버 dev 대조: [서버 결과 분석 계약](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/architecture/result-field-chat-integration.md)은
히스토그램 PNG도 기존 ChatImageMarkdownService로 검증·분리 저장하고 assistant의 `images`
metadata와 인증된 content URL로 제공한다. FE는 기존 채팅 이미지 adapter/renderer를 재사용하며
표를 역파싱하거나 별도 분석 이미지 API를 가정하지 않는다. PNG 한 장 180 KB/1600×1200,
텍스트 50,000자와 이미지 포함 transport 290,000자 제한은 서버 수신 검증의 책임이다.
API 수신 변경을 먼저 배포한 뒤 Worker 이미지를 활성화하며 기존 답변의 이미지를 소급 생성하지 않는다.
아래 과거 검증·배포 기록은 당시 상태이며 이번 문서 대조는 현재 운영 배포 확인이 아니다.

1. `VtkResultViewer`가 실제 렌더 완료한 원본의 결과/필드/출력 label/원본 버전/배열 위치를 알린다.
2. `ResultWorkspace`는 pane index와 함께 전달하고 `Simulation2Page`는 활성 pane의 프레임을
   채팅 전송 직전에 복사한다. 대기 중 슬라이더 값이나 단순 출력 개수를 시점으로 사용하지 않는다.
3. `lib/api/chatSessions.ts`는 `resultAnalysis.ts`로 컨텍스트 확인 API를 호출한다.
   `chatAnalysisAvailable=true` 및 세션/결과/버전 일치를 확인한 뒤 기존 메시지 POST에
   선택적 `resultContext`를 보낸다. 구 API의 조용한 필드 무시를 허용하지 않는다.
4. API가 local LLM 의도를 분류하고 분석 계획을 저장한다. 기존 pending/WebSocket/메시지 목록과
   Markdown renderer를 사용하므로 답변을 위해 새로운 채팅 UI나 이미지 저장 계약을 만들지 않는다.
5. 계산 완료 답변은 API가 저장하며 실험 파라미터 변경을 나타내는 simulationDraft는 null이다.

전송 전 컨텍스트 확인 실패는 `ChatMessageNotSubmittedError`로 구분한다. 프론트는
해당 요청을 즉시 전송 실패로 표시하고 설명·다시 입력 기능을 제공하며 전송 잠금을 해제한다.
이미 POST를 시도한 네트워크 오류만 접수 여부 미확인 상태에서 기존 이력 대조를 유지한다.
연결 비활성·권한 거절·버전 변경·사전 확인 시간 초과를 특정 문구에 의존하지 않고 동일하게 처리한다.
다른 세션으로 이동한 경우에도 오류와 입력 초안은 원래 세션에 남으며 실험 결과는 변경하지 않는다.

새 전송 값은 resultId, fieldName, arrayAssociation(point/cell), component(현재 뷰어는 0),
outputTimestep, contentVersion, physicalTime(환산 전 원본값/null), sourceKind=original이다.
원본 배열·URL·파일 경로·서비스 키·로그인 토큰을 message content에 넣지 않는다.

결과 탭에서 정상 프레임이 없는 동안에는 원본 선택을 안내한다. 구 IndexedDB 캐시에 버전이
없으면 새 manifest 버전을 옛 bytes에 붙이지 않고 새로고침을 요구한다. 파생/사용자 수식 필드는
원본처럼 전송하지 않는다. 일반 실험 질문은 채팅 탭에서 기존대로 사용할 수 있다.

## 시간과 해석

API manifest의 optional `physical_time_unit`은 실행 당시 VTK_TIME_UNIT이다. `physical_time`은
항상 초라는 기존 가정을 제거했다. unit이 확인된 경우에만 시간 축을 초로 환산한다.
단위가 없는 과거 API/캐시는 미확인으로 표시하며 현재 파라미터로 과거 실행 시간을 덮어쓰지 않는다.
API는 실행 스냅샷의 Fortran 문자열 표기(`'s'`, `'um'` 등)도 같은 단위로 정규화한다.
단위 정보 없이 저장된 기존 브라우저 캐시는 원본 새로고침으로 최신 manifest를 받아야 한다.
Agent는 화면 다운샘플이 아닌 원본 전체를 분석한다. 단위/물리 의미가 확인되지 않은 필드를
wt%/상분율로 변환하지 않으며, 특정 상이나 모양의 원인을 단일 scalar에서 확정하지 않는다.

사용 예:

- 지금 Zn 필드의 평균과 범위를 알려줘.
- 200 ms의 Zn 필드 통계를 정리해줘.
- Zn 필드를 200 ms와 300 ms에서 비교해줘.
- 현재 필드의 히스토그램을 보여줘.

현재 채팅은 전체 통계/분포/두 시점 비교를 지원한다. 선택 ROI·probe·line의 채팅 전송과
화면 이미지 기반 형태 판별은 별도 작업이다. 원본 크기 제한은 32MiB/300,000점/128파일이며,
시간 검색은 완전한 64출력 이하 카탈로그에서만 선택한다.

## 저장소·운영 상태

Desktop에는 dev `pfm-FE`만 남겼다. 중복 세 worktree는 삭제 대신
`/home/joonsimjoon/pfm-fe-archive-20260914.zdS8T9`에 보존했다. main-sync timer는 비활성화했다.
노드 의존성은 기존 package-lock으로 `npm ci --ignore-scripts`하여 복원했다.

운영 배포는 API/Worker의 서비스 계정 소유 compose 접근 제한으로 진행하지 않았다.
API와 consumer를 함께 교체하고 별도 키/URL을 구성한 뒤 분석 enabled flag를 활성화해야 한다.
기존 이미지 인증·원본 volumes는 보존한다. 실제 FE 로그인·재접속 검증은 활성화 후 필요하다.

검증은 타입 검사, 기존 Vitest, 프레임 version/field/성분 매칭 검사, 실제 local LLM 및
격리 Worker/Agent HTTP 수치 연동을 수행했다. 최신 lock의 Vitest/OXC JSX 호환 때문에
테스트 실행에만 OXC `{jsx:{runtime:'automatic'}}` override를 사용했으며 설정 파일을 추가하지 않았다.

최종 증거: Next.js production build 성공; 기존 201개 회귀와 신규 프레임 검사 1개 통과
(신규 사례를 포함한 관련 파일 16개 테스트 재검증). 익명 PVTR의 순서가 뒤집힌 두 조각도
실제 내부 HTTP 경로에서 전체 통계·시점 비교가 단일 VTR과 동일한 수치로 검증되었다.

## 2026-09-14 실제 결과 재검증과 수정

지정된 테스트 계정의 dev 사이트에서는 컨텍스트 조회가 200이지만
`chatAnalysisAvailable=false`였고 메시지 POST 전에 2분 이상 대기가 남았다.
전송 전 실패를 구분한 로컬 production build에서는 마지막 검증에서 3.009초 내 안내를
표시하고 초안 복원·재전송을 허용했다. 대기 문구·잘못된 전달 미확인 안내·UNKNOWN_ERROR는
표시하지 않았다. 메시지 POST는 0회이고 기존 서버 대화 기록은 동일했다.
이 검사는 **수정한 로컬 FE + 운영 dev API**이며 Vercel에 새 FE를 배포한 증거가 아니다.

동일 계정의 실제 Fe/Zn 원본 각각 51파일(50조각)을 격리 Agent HTTP 분석기로 읽었다.
274,500행 중 중복 24,500행을 제외한 250,000개 유효 값을 계산했고, 독립 XML 재계산과
최소·최대·평균이 일치했다. Fe의 0→1 출력 비교와 Worker Markdown 렌더도 HTTP200이었다.
Lab의 빈 `DataArray` 병렬 선언과 Fortran 인용 단위가 확인되어 Agent/API에서 보완했다.
Worker의 `0번`·`1번째` 출력 번호 근거 검사도 자연어 접사와 식별자를 구분하도록 수정했다.

검증: FE 기존 29파일 212테스트와 production build 통과. API는 작업 중 갱신된
dev `9d8c2dd`를 반영한 후 전체 786개 통과했다. 초기 검사에서 남았던 기존 공백 오류는
해당 upstream 변경에서 수정됐으며 이번 작업에서 별도로 고치지 않았다.
Worker 전체 1,420통과. Agent 716실행, 실패0·기존 skip31.
코드/설정은 로컬 수정 상태이며 운영 배포·사이트 end-to-end 완료는 아직 아니다.
API/Worker 운영 설정 접근과 CMSL Vercel 배포 인증이 필요하다.

## 2026-09-14 릴리스 인계

후속 요청으로 위 수정의 커밋·dev PR을 진행한다. 사용자가 FE/API는 기존 Git CI/CD를
사용하도록 지정했으므로 이 작업에서는 Vercel 수동 배포나 dev 강제 merge를 하지 않는다.
이미 검증된 FE 소스는 변경하지 않았다. 배포 전 실패 안내와 접수 여부 미확인 안내를
분리한 수정이며, 상도/일반 채팅까지 막힌 Worker DNS 장애와는 별개다.
12:44 Worker 재생성 시 Proxy 공유 네트워크가 누락된 문제는 Worker 배포에서 복구한다.
dev 반영 후 실제 결과 화면에서 연결 미활성 안내·입력 복구와 분석 성공을 각각 확인한다.

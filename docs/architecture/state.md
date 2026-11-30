# pfm-FE 상태 모델과 전이

## PFM IDE 임시 상태

접속 IP·사용자명·시작 경로와 신뢰한 호스트 지문은 서버의 계정별 profile과 revision으로 관리한다. 공개 키 후보는 `useIdeConnection`에 잠시 두고 사용자가 신뢰할 때 서버에 저장한다. SSH 비밀번호는 신뢰 이후 로그인 입력 중에만 존재하며 제출 즉시 비운다. 성공한 `sessionId`는 `useIdeWorkspace` 메모리에만 있고 저장소·URL로 복제하지 않는다. 연결 전 → 키 확인 → 연결 중 → 작업 중 → 종료/만료로 전이한다. 파일 `content`와 `revision`은 서버에서 읽은 값이고 `draft`는 미저장 UI 상태다. 저장 성공 후 두 값이 같아지며 409 충돌 시 초안을 유지한다. 모바일 `files|editor|terminal`은 화면 표시 상태만 바꾸고 SSH 세션은 공유한다.

## 접수된 채팅 요청의 처리 실패 표시 (2026-11-30)

`ChatPanel`은 서버에 저장된 사용자 메시지의 `processingStatus=failed`를 `답변 처리 실패` 메타데이터와 alert로 표시한다. 서버 접수를 나타내는 `deliveryStatus=sent`는 그대로 유지하되 실패한 응답에 전송됨 체크만 표시하지 않는다. REST 복원과 WebSocket 갱신은 같은 view model을 사용한다. 이 표시 수정은 자동 재전송·파라미터 적용·솔버 실행을 수행하지 않으며, pending 잠금과 terminal 해제를 바꾸지 않는다. 서버 status만으로 실패 원인이나 설정 변경 여부를 추정하지 않는다.

## 수동 실험 게시판 상태

Simulation2Page가 모달 열림을 소유한다. 모달 내부 상세 선택은 local navigation이므로 URL/history/시뮬레이션 입력이 유지된다. query cache는 사용자 ID·역할·boardKind별로 분리한다. 피드백은 기존 연구자/admin gate, 실험은 인증 사용자 전체로 구성한다. 저장 진행률·PNG 캡처·전체 export/재시도 상태와 관련 hook은 제거한다.

## 공통 정적 이미지 복귀 (0.6.3)

`usePublicImageThumbnail.failedSource`는 마지막 파생 이미지 로딩 실패 원본 URL 또는 null이다.
현재 원본이 이 값과 같으면 srcset을 제거하고 원본만 표시한다. 다른 원본을 선택하면 해당 원본의
manifest 후보를 다시 사용한다. `CmsHtml`은 img의 `data-original-src`를 한 번 소비하여 원본으로
복귀하며 이 표시 상태를 CMS에 저장하지 않는다. 기존 관리자/본문 편집 상태와 분리한다.

## 가져온 논문 분석 자료 (2026-11-15)

자료 목록과 불변 본문은 API 소유 상태다. 선택한 조건·claim 체크 상태는 작성기 UI 상태이며 `researchSelection`은 다음 메시지 한 번에만 사용한다. 세션·인증 epoch·결과 탭 전환은 선택과 오래된 조회를 무효화한다. 접수된 정확한 선택 객체만 소비하며 새 선택은 보존한다. 검토 응답 상태는 `available`, `not_available`, `stale`이고 내부 검토는 `ready`, `needs_review`, `invalid`다. `ready`는 초안 연결 확인이며 실행 준비 완료가 아니다. 상세 전이는 [분석 자료 흐름](research-inputs.md)에 기록한다.

## 로컬 VTK 프레임 상태 (2026-10-18)

`useLocalVtkUpload`은 File catalog, 선택 프레임 geometry, field association/key, component, 표시 범위, 명시된 시간, loading/renderReady/playing/error를 화면 메모리에 둔다. 파일·프레임 선택은 generation과 AbortController로 이전 작업을 무효화한다. 읽기 성공 때만 geometry와 프레임 index를 함께 바꾸며 실패 때는 기존 값과 오류를 함께 보인다. 재생은 렌더링 완료를 기다리고 숨김·실패·마지막 프레임에서 멈춘다. 같은 series의 필드/프레임 전환과 탭 재진입에서 카메라를 복원하고 새 파일 선택 때 초기화한다. 서버·localStorage·IndexedDB에는 원본을 기록하지 않는다.

## Lab Meeting 파일 이동 상태 (2026-10-14)

외부 업로드의 `useLabMeetingUploadDrop`은 PC 여부, 드래그 진입 깊이, 강조 상태, 단일 파일 선택 오류만 화면 메모리에 둔다. 중첩 요소 사이 이동은 강조를 유지하고 영역 이탈·드롭·창 포커스 상실·폴더 변경·비활성화 시 강조를 지운다. 업로드 hook의 즉시 잠금과 workspace의 `uploadPendingRef`/`pendingAction`은 중복 드롭 및 파일 선택을 막는다. 요청 완료 후에는 다시 업로드할 수 있다. 파일 및 대상 폴더는 업로드 시작 시 결정하며, 응답 후에도 같은 폴더가 선택된 경우에만 목록을 다시 읽는다.

`useLabMeetingFileDrag`는 드래그 중 파일·포인터 좌표·대상 폴더 ID만 메모리에 둔다. 포인터 취소·창 포커스 상실·드롭 시 지우며 저장하지 않는다. `useLabMeetingWorkspace.pendingAction`은 이동 요청 동안 중복 조작을 막고 성공한 뒤 현재 보이는 폴더의 서버 목록을 갱신한다. API 실패 시 기존 목록을 성공 상태로 바꾸지 않고 오류를 보여 준다. PC 마우스와 모바일 터치가 동일한 이동 상태를 사용한다.

Lab Meeting의 폴더·파일 목록은 API 서버 상태를 조회한 메모리 snapshot이다. `selectedFolderId`는 목록 화면의 상태이며 저장하지 않는다. 미리보기 파일 ID는 별도 창의 route에만 두고 목록에서 `selectedFileId`나 미리보기 Blob을 소유하지 않는다. `useLabMeetingPreview`의 loading/url/filename/error는 파일 ID·인증 사용자별 상태이며 전환 시 이전 Blob을 해제하고 늦은 응답은 무시한다. 원본 bytes와 Blob URL은 storage에 저장하지 않는다. 새 창은 열릴 때 탭 세션을 복사하며 이후 세션은 각 창에서 독립 관리한다. 폴더 응답의 `parentFolderId`로 최상위·하위 폴더와 탐색 경로를 계산한다. 선택한 폴더에서 생성한 새 폴더는 그 선택을 부모로 저장하고 선택 상태를 새 폴더로 옮긴다. 빈 폴더는 API 서버가 영속한다. 삭제 대상은 확인 대화상자가 열린 동안만 보관하고 성공 시 목록과 선택 상태를 정리한다.

## 통합 피드백 이슈 상태 (2026-10-12)

`useFeedbackBoard`가 인증 사용자/역할별 전체 form query와 모든 form의 row query, 통합
목록 페이지를 소유한다. `useFeedbackIssueNavigation`은 선택한 이슈 ID를 메모리와 현재 탭의
브라우저 방문 기록 상태에 둔다. 상세 진입은 같은 URL의 방문 기록을 추가하며 뒤로가기는
목록 선택으로 복원한다. 화면의 `목록으로`도 이 상세 기록을 소비한다. 서버 저장 상태는 아니다.
`FeedbackBoardPage`의 Open/Closed 보기 선택과 새 글의 긴급 버튼 선택은 메모리에만 있다. 이슈의 실제 `status` enum은 `open`(일반 진행), `emergency_error`(긴급 진행), `closed`(종료)이며
API 서버의 row 상태 테이블에 영속 저장된다. 긴급은 Open 목록에 속하며 최신 일반 글보다 먼저 표시된다. 긴급 글은 POST로 `open` row를 만든 뒤 상태 PATCH로 전환한다. PATCH 실패 시 생성 ID를 유지해 상태만 다시 시도한다. 종료·재개 후 서버 목록을 다시 조회한다. form 또는 row 전체 조회 실패는 이전 캐시나 부분 목록을 성공 화면에 표시하지 않는다.

## 전체 타임스텝 자동 캐싱 복구 (2026-09-30)

현재 Result·선택 field의 전체 catalog를 설정된 next-first / previous-first / alternating 순서로
자동 순회한다. 현재 스텝 로딩 후 시작하며, 기존 4개 제한은 근접 window에만 남고
영속 background warming의 전체 범위를 제한하지 않는다. 모바일·데스크톱 공통이다.
자동 content transport는 탭당 1개를 유지하고, 한 content의 chunk는 최대 8개 병렬로 받는다.
캐시 hit는 재다운로드하지 않으며 설정된 IndexedDB 용량·브라우저 가용 공간을 초과해
모든 데이터를 무조건 보관하는 것은 아니다. 용량/쓰기 실패·서버 오류·인증 오류 시 중단하고
화면 이동·숨김·unmount로 취소된 스텝은 이후 순회에서 다시 시도할 수 있다.
아래 2026-09-20 기록의 ‘전체 순회 제거/4개 이웃만 로딩’ 정책은 이 변경으로 대체한다.

## 상태 갱신 피드백 (2026-09-21)

`useJobRefreshFeedback`의 JobRefreshFeedback은 Job 실행 상태와 독립된 UI 모델이다.
jobId(string|null), lastSuccessAt(number|null, 마지막 detail 성공 epoch ms), isRefreshing(boolean),
error(string|null), retryAt(number, 재개 가능 epoch ms), retryReady(boolean)를 제공한다.
조회 실패는 JobStatus/Workflow stage를 변경하지 않는다. 이벤트 조회 실패 후 detail 성공이면
상태 시각은 갱신하되 부분 실패 안내는 유지한다. 갱신 전체 성공은 오류·실패 횟수를 지운다.
취소는 알림이나 자동 retry를 만들지 않고 loading을 종료한다. Job 교체·세션 정리는 기존 요청과
후행 timer를 취소한다. 2회 연속 갱신 실패 또는 영구 오류는 자동 회복을 중지하며 수동 재시도는
cooldown 이후 실패 예산을 새로 시작한다. PC·모바일 실행 영역에 같은 모델을 표시한다.

## 실행 제어와 플로팅 숨김 (2026-09-18)

실행 시작 버튼·실행 메뉴는 요청/검토 중과 `isWorkflowJobActive(jobStatus, stage)` 또는 제출 불확실 상태에서 숨긴다. 동일 활성 상태는 `canStartSimulation`도 차단한다. 알려진 terminal Job 상태는 이전 queued/running stage보다 우선하며, 제출 시작 stage는 이전 terminal snapshot보다 우선한다.

`useFloatingChatDrag`는 pointer gesture, 휴지통 hover, 페이지 수명의 `isDismissed`를 소유한다. 취소·capture 손실은 gesture만 정리하고 숨기지 않는다. 숨김 시 popup open을 false로 수렴시키며 browser storage와 서버 상태를 변경하지 않는다. Desktop/Mobile 모두 같은 상태를 사용한다.

PC Job hover 미리보기의 open timer·portal host·DB 이미지 및 historical input parameter 조회 상태는 행에 귀속된 비영속 UI 상태다. 기본 viewer selection과 분리하며 300ms 이전 호버 해제는 조회를 시작하지 않는다. 이미지와 `/input-payload` 상태는 독립적으로 완료·실패하고 한쪽 결과로 다른 쪽을 대체하지 않는다. 종료·Job 변경·인증 변경 이후의 늦은 완료를 폐기하며 다시 호버할 때 둘 다 `no-store`로 재조회한다. browser storage나 공유 cache를 만들지 않으며 `JobVisualizationPreview`, `useJobVisualizationPreview`, `useJobParameterPreview`가 이 경계를 소유한다.

Chat/Parameters에서는 우측 context와 열기 버튼을 숨기며, 실행(`results`)과 컴퓨팅 자원(`nodeMonitoring`)에서만 활성화한다. 실행 진행과정은 `RunProgressSection`이 기존 `context.chat.progress` disclosure key를 유지해 표시한다. 탭 전환으로 숨긴 실행 panel과 VTK 도구 portal host는 mount를 유지한다. Desktop의 마지막 열림 선호를 복원하되 Mobile은 닫힌 drawer로 시작한다.

## 상태 분류

`useWorkspaceJobNavigation`은 workspace의 `{ requestId, sessionId, simulationId, jobId }` 선택 요청과 실행 화면에서 열어 둔 `{ sessionId, simulationId, jobId }`를 구분한다. 요청은 현재 session 복원과 authoritative Job snapshot 준비 후 소비하며 최신 요청만 유지한다. Result가 없는 Job도 선택을 유지해 실행 대기 화면과 Job 원문 미리보기를 제공한다. 열린 Job identity는 workbench 수명 동안 React state에 기억해 Chat/Parameters 탭으로 돌아와도 파란 강조를 유지한다. 최초 Chat 진입의 기본·모니터링 Job에는 표시하지 않고 session 변경·복원·Job 제거·선택 해제 시 표시를 지운다. API나 browser storage에 별도 저장하지 않는다.

`useJobInputPreview`는 `jobInputPreviewRequest`의 비영속 `idle | waiting | loading | ready | unavailable | error` 상태를 구독하고 다운로드를 제공한다. 이 상태는 Job 실행 상태와 별개다. 인증 epoch·공개 Job ID·저장 파일 종류로 활성 요청을 합치며 파일은 활성 소비자가 있는 동안만 메모리에 유지한다. 식별자 확인 전에는 `waiting`, 실제 파일 조회는 `loading`, 성공은 `ready`, 종료 Job의 식별자 없음·대기 한도 소진은 `unavailable`이다. HTTP 상태와 오류 코드를 함께 판별해 다른 오류는 `error`로 표시한다. 수동 재조회는 새 요청 세대를 시작한다. 상세 재조회 5회와 총 30초 한도는 같은 세대에서 초기화하지 않는다.

`jobInputPreviewRequest`는 하나의 Job entry에 상세/활성 Simulation WS/201의 준비 metadata와 요청을 함께 보관하고, 진행 중 제출 시도만 별도로 추적한다. 준비 metadata는 공개 Job ID·Simulation ID·Lab 식별자·상태 4필드만 유지한다. 제출 응답 전 새로 관측된 후보는 해당 시도에 연결해 보류하고 기존 Job과 이미 201로 확인된 Job은 다른 제출 때문에 차단하지 않는다. 201로 확인한 Job ID를 다른 진행 중 시도의 기존 Job 집합에 반영하므로 완료된 제출 ID의 별도 영구 집합은 필요하지 않다. 생성 결과가 불확실하면 기존 목록 reconciliation을 유지하고 미리보기는 POST를 재전송하지 않는다.

Job 변경·마지막 소비자 해제·인증 교체 시 요청과 모든 타이머를 취소하고 늦은 응답을 폐기한다. `ContextPanel`이 소유한 `ContextPanelActive`가 숨긴 탭과 닫힌 우측 panel/drawer의 미리보기를 비활성화한다. 입력 section만 `unmountOnCollapse`를 사용하며 다른 section의 유지 정책은 그대로다. 원문은 browser storage나 공유 Query cache에 저장하지 않는다. `context.visualization.input-preview`에는 열림 여부만 저장한다. 전체 화면 modal은 Job·조회 상태·panel 활성 상태가 바뀌면 닫힌다.

분석 카드 목록은 viewer별 `AnalysisType`당 최대 하나를 보유한다. 숨김·접힘·비활성화는 유형을 제거하지 않으며 삭제했을 때만 해당 유형을 다시 추가할 수 있다. Result 변경 시 유형별 기본 카드 한 장씩을 복원한다.

그래프의 `showDots`는 `AnalysisChartFrame`이 소유하는 기본값 `true`의 비영속 UI state다. 원래 그래프와 확대창은 같은 값을 사용하며 Desktop·Mobile 모두 토글할 수 있다. SVG와 PNG의 점 표시만 바꾸고 수치·field·분석 설정·Worker 계산 signature는 바꾸지 않는다. 그래프가 unmount되면 초기화된다.
Introduction demo는 native video의 자동 반복 재생·일시정지 상태를 사용한다.
별도의 스크롤 재생 상태, 페이지 잠금, 영속 재생 상태는 소유하지 않는다.

| 상태 종류 | Owner | Source of truth | Persisted | 예시 |
| --- | --- | --- | --- | --- |
| PFM server state | PFM API server | API response | backend DB | user, simulation, job, result, CMS, feedback |
| Query cache | TanStack Query | 마지막 성공 API response | 아니오 | admin, experiments, node monitoring |
| Feature read snapshot | `/simulation2` page/feature hook | 마지막 성공 HTTP 또는 WebSocket resource snapshot | 아니오 | session/simulation 목록, message history, Job/Result 목록, 선택 Result detail, Job UUID별 cached Job log section |
| Workflow view state | `Simulation2Page`/feature hook | 현재 UI orchestration | 일부 draft만 | selection, progress, stage, error |
| Destructive error modal stack | `ErrorModalProvider` | browser memory | 아니오 | 현재 mount된 오류 key별 owner, 중복 제거와 사용자 닫기 상태; 마지막 owner가 해제되면 닫기 상태도 폐기 |
| Workbench disclosure preference | `workbenchPreferencesStorage`/표현 hook | component state + browser `localStorage` | 예 | desktop 우측 context, 우측 context section, Desktop Job log panel/Mobile Job log sheet open 여부 |
| Workbench user settings | `workbenchSettingsStorage`/`useWorkbenchSettings` | component state + browser `localStorage` | 예 | 탭·창·분석 도구 shortcut, GPU renderer, geometry point budget, render resolution, IndexedDB cache 상한, 서버 전송 `vtkTransferGzip` boolean(기본 true), background strategy와 Result 간 retention policy |
| Tutorial first-visit prompt | `workbenchTutorialPromptStorage`/`WorkbenchHelpMenu` | browser `localStorage` + prompt UI state | 예 | Desktop 최초 안내의 `pending|handled`; tutorial 진행 상태와 사용자/resource 식별자는 저장하지 않음 |
| Help tutorial practice | `WorkbenchTutorialDialog` | viewport-sized dialog-local mock state | 아니오 | 단계 index, production Workbench tab/Workspace disclosure, mock LLM message, option, 선택 Job Result viewer 진입, timeline, analysis 완료 상태 |
| Results floating chat first-use guide | `floatingChatFirstUseStorage`/`Simulation2Page` | browser `localStorage` + spotlight UI state | 예 | Results 최초 진입의 `pending|handled`; 실제 플로팅 채팅 버튼을 열면 완료하며 tutorial 안내가 표시되는 동안 대기 |
| Home publication popup dismissal | `homePublicationPopupStorage` / `useHomePublicationPopup` | localStorage + mount-local close | 오늘 또는 7일 | exact popup ID/revision/expiresAt; 새 ID·revision은 재노출. Desktop 위치는 별도 저장 |
| Floating chat popup size | `useFloatingChatResize` | component state + pointer gesture ref | 아니오 | 기본 440×620px에서 모서리 drag/방향키로 조절한 선호 크기; 닫았다 다시 열어도 유지하며 viewport가 줄면 실제 표시만 제한하고 넓어지면 선호 크기로 복원. 닫기·anchor/viewport 변경·pointer 종료/cancel·capture 상실·blur·unmount는 gesture를 정리 |
| Workspace overlay disclosure | `PfmWorkbenchLayout` | component state | 아니오 | `closed`, desktop Chat 탭에서 edge hover 자동 열림, 집 아이콘과 Workspace 라벨 버튼으로 수동 고정 열림; 열린 상태는 dim backdrop 표시, 고정 상태만 backdrop pointer 입력으로 닫힘 |
| Chat / Parameters split ratio | `WorkbenchTabs` | component state | 아니오 | Desktop 통합 작업면에서만 기본 50:50이며 현재 main-stage 폭에 따른 양쪽 최소 폭 안에서 pointer·keyboard 입력으로 조절; Mobile은 독립 탭이므로 분할하지 않음 |
| Parameter navigation disclosure | `ParametersWorkbenchView` | component state | 아니오 | Desktop은 이름 포함 9rem rail 또는 아이콘 전용 3.75rem rail, 좁은 Mobile은 같은 section 상태의 selector |
| Parameter profile document | `parameterProfile` formatter | editable parameter state + 선택 template 기본값에서 파생 | 아니오 | Input setup, alloy family, TDB와 값이 있는 parameter를 category별 Markdown 원문 및 표시용 집계로 구성 |
| Parameter section selection | `useParameterSectionNavigation` | component state | 아니오 | Desktop·Mobile 공통 `profile` 기본 선택, `input-setup`, API category ID. 선택 항목이 사라지면 `profile`로 복귀 |
| Parameter profile format | `ParameterPanel` | component state | 아니오 | `markdown` 기본값 또는 `input`; 같은 Profile 안에서 하나만 표시하고 section·메인 tab 전환 시 유지 |
| Input file preview presentation | `Simulation2Page` → `InputFilePreview` | 기존 server-rendered input snapshot 및 loading/error, editor dirty state | 아니오 | 저장되지 않은 변경·loading·error이면 이전 파일을 표시하거나 복사·다운로드하지 않음. Markdown은 현재 editable 값에서 계속 파생 |
| Parameter list visible rows | `ParameterListFieldEditor` | component state | 아니오 | API dictionary가 제공한 반복 field 중 현재 표시할 행 수; canonical parameter 값과 분리 |
| Visualization fullscreen | `PfmWorkbenchLayout` | Fullscreen API + component state | 아니오 | 시각화 main stage와 접고 펼칠 수 있는 우측 Visualization context panel만 표시하며 상단 Workbench navigation·Results 실행 footer·하단 Job log는 숨김 |
| Mobile presentation | `useMobileWorkbenchPresentation` + presentation component | `matchMedia` 파생값 | 아니오 | phone portrait/낮은 landscape에서 Chat·Parameters 독립 탭과 독립 bottom-navigation item, compact top bar, panel bottom sheet, parameter selector를 선택하며 workflow/API state를 복제하지 않음 |
| Visualization split mode | `Simulation2Page`/ResultWorkspace | component state + viewer size capability | 아니오 | Desktop 상단 toolbar dropdown의 `single|split-2|split-4`; 지원하지 않는 mode는 현재 크기에 맞게 fallback. Mobile presentation에서는 control을 제거하고 유효 mode를 `single`로 제한 |
| Visualization UI visibility | `Simulation2Page` | component state + temporary availability | 아니오 | `VIEWER_UI_TOGGLE_ENABLED=false` 동안 Desktop·Mobile과 모든 pane의 유효 표시 상태는 `true`. UI 끄기 버튼·단축키 실행·설정 행은 숨긴다. 기존 토글 구현과 단축키 저장값은 보존. [현재 도구 모음](viewer-toolbar-controls.md) |
| Visualization playback | `VtkPlaybackDialog` | modal-local configuration/player state + shared VTK cache | 아니오 | Desktop에서만 제공하는 inclusive start/end, pivot, frame index, `playing|paused|buffering|failed`, speed와 loop. 원본 viewer 선택과 server state를 변경하지 않음 |
| Sidebar Simulation status filter | `SimulationTreeSidebar` | component state | 아니오 | `all`, `draft`, `ready`, `queued`, `running`, `completed`, `failed` |
| Bulk session deletion state | `BulkSessionDeleteDialog`/`useBulkChatSessionDeletion` | component/hook state | 아니오 | modal step, page 간 선택 Map, `soft|hard` 방식, hard 확인 입력, 순차 삭제 진행률과 session별 실패 |
| Admin Simulation selection | `useAdminUrlState`/`AdminPage3` | URL `simulationId`/`jobId`/`resultId` | URL | 상세 모달 open 여부와 모달 내부 Job/Result 선택 |
| Form state | 각 form/component | 사용자 입력 | 기능별 | login, CMS edit, manual MPI node/slot selection |
| Auth token state | `authTokenStorage` | `sessionStorage` | 탭 session | access/refresh token |
| Recoverable draft | Zustand stores | browser storage | 예 | chat/parameter draft, uncertain create marker |
| In-flight chat operation | `useChatMessageOperations` session-keyed registry | browser memory | 아니오 | client message identity, pending/uncertain phase, known server IDs, authoritative pending session IDs, optional not_submitted failure kind |
| Viewer timeline metadata | `useVtkPhysicalTimeCatalog` | component memory | 아니오 | Desktop의 authoritative timestep별 content manifest `physical_time`, 조회 진행 상태 |
| AI parameter review metadata | Simulation detail `diagnostic`, `generationStatus` | API server | 예 | 값이 있는 diagnostic.REVIEW_REQUIRED가 우선; diagnostic 없는 legacy 항목만 값이 있는 AI_GENERATED/REVIEW_REQUIRED로 판단 |
| Parameter review operation | `Simulation2Page` | browser memory | 아니오 | 단일 `inputName`의 검토 완료 요청 lock, pending identity와 정규화된 오류 |
| Viewer hot cache | VTK hooks/providers | browser memory | 아니오 | timestep XML, parsed model, load status |
| Viewer persistent cache | `VtkIndexedDbCache` | IndexedDB | 예 | 한번 내려받은 timestep XML을 identity로 저장하고 기존 `gzip-json` 읽기 지원. 저장 byte 기준 LRU 적용 |
| User preference | provider/hook | `localStorage` | 예 | Desktop 설정 modal 또는 Mobile 설정 page의 `en|ko` language·shortcut, workbench disclosure, 워크벤치 설정의 시각화 항목에서 VTK rendering/IndexedDB cache 설정. 뷰어 toolbar의 설정 버튼은 제거 |

UI는 backend resource status를 임의로 확정하지 않는다. create/update response 또는 후속 조회가 성공했을 때만 server state를 갱신한다. Simulation inventory의 mutable offset pagination은 ID 중복/`total` 변화를 검사하고 최대 3회 전체 pass를 다시 읽으며, 완전한 단일 pass가 아니면 기존 snapshot을 교체하지 않는다.

Workbench disclosure preference는 browser profile 범위의 UI 설정이다. Desktop/compact별 Workspace·Context와 우측 context section, Job log, 분석 바로가기의 마지막 open 여부를 `pfm-workbench-preferences-v1`에 기록한다. Job log는 Desktop에서 높이 조절 panel, Mobile에서 하단 modal sheet로 표현하되 Results 탭 또는 Mobile presentation 진입 때 강제로 닫지 않고 복원한다. 로그 sheet는 실행 탭이 활성이고 튜토리얼이 막고 있지 않을 때만 표시한다. Visualization의 필드 선택·VTK 분석 도구·전기화학 전위 분석은 개별 disclosure state를 갖지 않고 하나의 `context.visualization.tools` open 상태를 공유한다. 좌측 Workspace는 desktop overlay와 compact modal drawer를 유지하되 명시적 열기/닫기를 각각 저장하고 진입·layout mode 전환 시 복원한다. Hover preview와 자동 숨김은 명시적 선호를 덮어쓰지 않는다. Panel 폭·높이와 분할 비율은 별도 `pfm-workbench-layout-v1`에 저장한다. 화면 축소는 표시만 clamp하며 활성 route/tab, 일반 modal, 편집 상태와 session/Simulation/Job/Result 식별자는 저장하지 않는다. 저장소가 없거나 schema가 손상되면 각 component의 기존 기본값을 사용한다.

Workbench user settings는 `pfm-workbench-settings-v1`에 저장하는 browser profile 범위 설정이다. 단축키는 탭·창·분석 도구별 중복 없는 binding 또는 `null`을 가지며 전체 enable 값을 별도로 둔다. `Alt`에 숫자 1~9, `Shift+1~9`, `A/C/L/U`를 조합한다. 기본값과 실행 범위는 [편의 단축키](ui-preferences.md#편의-단축키)를 따른다. 분석 바로가기 펼침 상태는 browser-local disclosure(기본 true)이며 단축키와 버튼이 함께 갱신한다. GPU renderer preference는 `auto|webgl|webgpu`이고 기본 `auto`는 WebGPU adapter/device 확인에 성공하면 WebGPU를, 아니면 WebGL을 사용한다. Geometry detail은 `performance|balanced|quality|original`이고 각각 최대 7.5만/20만/50만/원본 point를 렌더 model에 유지한다. 기본값은 기존 20만 point와 같은 `balanced`다. Render resolution은 CSS viewport 크기를 바꾸지 않고 device pixel framebuffer에 `0.5|0.75|1`을 곱하며 기본값은 `1`이다. IndexedDB cache 상한은 `1|2|4|8 GiB` 중 하나이고 기본값은 `4 GiB`다. 실제 한도는 사용자 상한과 browser origin 가용 quota 중 작은 값이며 memory hot set은 설정과 무관하게 250 MiB에서 정리를 시작해 200 MiB까지 줄인다. Background cache strategy는 `next-first|previous-first|alternating`이며 기본값은 `next-first`다. 현재 timestep demand는 strategy와 무관하게 항상 최우선이고, strategy는 현재 주변의 window prefetch와 최대 4개 이웃 persistent warming 순서를 함께 바꾼다. 현재 timestep이나 strategy가 바뀌면 기존 낮은 우선순위 순회를 취소하고 새 기준으로 다시 시작한다. Result retention policy는 `retain-across-results|clear-on-result-change`이고 기본값은 기존 동작인 `retain-across-results`다. Clear policy에서는 마지막 non-null Result ID와 새 Result ID가 다를 때 shared memory request cache를 동기적으로 초기화하고 IndexedDB content cache clear를 직렬 write queue에 넣는다. Result를 닫아 null이 된 구간은 마지막 Result ID를 지우지 않으므로 닫기 후 다른 Result 열기도 전환으로 판정한다. 설정 변경은 현재 탭의 React state에 즉시 적용한다. vtkTransferGzip만 다음 content 다운로드의 전송 query에 반영하며 인증 사용자 정보와 server workflow는 바꾸지 않는다. Renderer 변경은 vtk scene을 재생성하고, geometry detail 변경은 현재 model을 새 point budget으로 다시 만들며, resolution 변경은 scene을 유지한 채 framebuffer만 조절한다. IndexedDB 상한을 줄이면 persistent adapter가 직렬 write queue에서 access LRU가 가장 오래된 entry부터 정리한다. 저장소 접근이나 schema 검증이 실패하면 현재 탭은 기본 설정으로 계속 동작한다. Version 1~8 settings payload는 기존 값과 단축키 해제를 보존하고 누락된 UI·단축키 기본값을 충돌 없이 채워 version 9로 저장하며, version 4의 memory cache 값은 의미가 다른 IndexedDB 상한으로 이관하지 않는다.

도움말 튜토리얼의 단계 index와 production Workbench의 tab/Workspace disclosure, mock LLM message, option, 선택 Job Result viewer 진입, timeline, 분석 상태는 `WorkbenchTutorialDialog` instance에만 존재한다. Dialog는 100vw × 100dvh surface로 실제 작업영역 비율을 재현하며 열 때마다 상태를 초기화하고 닫으면 보존하지 않는다. `PfmWorkbenchLayout`은 tutorial 조합에서 `disclosurePersistenceEnabled=false`를 받아 우측 panel open 값을 항상 초기값으로 시작하고 browser preference를 쓰지 않는다. `WorkbenchTutorialSpotlight`는 Dialog portal의 tutorial 작업영역 callback ref가 연결되는 상태 전이를 관찰한 뒤 현재 production control 또는 mock data control의 실제 DOM bounds를 측정한다. 대상이 조건부 panel 전환 뒤 늦게 mount되거나 CSS transition 중 이동해도 mutation과 안정화 frame에서 대상을 다시 찾고 위치를 갱신하므로, 최초 Workspace 단계와 이후 반응형 폭·내부 scroll을 포함한 강조 영역을 화면 안에 제한한다. 어떤 mock 상태도 API adapter, workbench workflow, browser storage, 실제 VTK cache로 전달하지 않는다.

최초 튜토리얼 안내는 `pfm-workbench-tutorial-prompt-v1`의 version 1 상태로 관리한다. Desktop Workbench가 처음 mount될 때 값이 없거나 유효하지 않으면 `pending`을 기록하고 안내 modal을 연다. 사용자가 튜토리얼 시작, 건너뛰기 또는 modal 닫기를 선택하면 `handled`로 기록하여 같은 browser profile에서 자동 안내를 다시 열지 않는다. `pending` 상태에서 화면을 이탈하면 다음 Desktop 진입에서 안내를 다시 제공하고, 도움말 메뉴의 수동 튜토리얼 실행은 이 상태를 읽거나 바꾸지 않는다. Mobile은 interactive tutorial을 제공하지 않으므로 이 최초 안내 상태를 읽거나 소비하지 않는다. Storage 접근이 실패하면 현재 안내와 Workbench 사용은 유지하되 이후 방문의 중복 억제를 보장하지 않는다.

Mobile 도움말은 `WorkbenchTutorialDialog`와 tutorial open state를 생성하지 않고 `WorkbenchHelpDescriptionDialog`만 mount한다. Desktop breakpoint로 돌아오면 기존 tutorial component를 새로 mount하므로 mobile에서 숨은 tutorial 실행 상태가 남지 않는다.

단일·다중 session 삭제 UI의 기본 방식은 `soft`이고 frontend adapter는 upstream 기본값 `hard`에 의존하지 않도록 모든 DELETE에 선택한 `deletionType`을 명시한다. `soft`는 일반 API에서 세션을 제외하지만 하위 server/Lab 데이터를 보존하고, `hard`는 하위 resource와 Lab 결과를 영구 삭제한다. 두 방식 모두 성공한 세션은 더 이상 일반 API로 접근할 수 없으므로 client draft/message operation을 정리하고 현재 session workflow를 초기화한다. 하위 Simulation/Job 목록의 삭제 갱신은 응답의 실제 삭제 건수가 있는 `hard` 성공에서만 수행한다.

다중 session 삭제의 선택 Map, 삭제 방식과 hard 확인 input은 modal instance에만 존재하고 browser storage에 저장하지 않는다. Modal page 이동은 선택 snapshot을 유지하지만 실제 삭제 성공으로 취급하지 않는다. 선택 후 session이 message 처리나 URL 복원 상태로 잠기면 해당 session을 선택에서 제거하고 기존 확인 input도 무효화한다. `soft`는 별도 문구 입력 없이 확인하고, `hard`는 exact `영구 삭제` 입력 뒤에만 요청한다. 단건 DELETE가 성공한 session만 client state 정리와 목록 invalidation 대상이 되며, 실패 session은 server state를 추측하지 않고 실패 result와 함께 선택 상태에 남긴다. 현재 session workflow는 해당 session의 DELETE 성공 응답이 집계된 경우에만 초기화한다.

관리자 Simulation 상세 모달은 독립적인 open state를 저장하지 않고 active Simulations tab과 URL `simulationId`에서 파생한다. 목록에서 새 Simulation을 선택하거나 모달을 닫을 때 `jobId`와 `resultId`도 함께 초기화해 서로 다른 Simulation의 하위 선택이 남지 않게 한다.

URL session 복원은 server state hydration이며 mutation이 아니므로 session/simulation 목록 refresh를 발생시키지 않는다. 복원과 workbench refresh는 session generation, resource별 refresh sequence와 session별 message mutation revision을 모두 확인해 가장 최신 snapshot만 게시한다. Session 목록의 현재 pagination page는 `useChatSessions`의 local view state다. Workbench refresh, visible-focus 재검증과 session/Job 조회에 동반된 외부 invalidation은 현재 page를 유지하며, 검색 조건을 제출하거나 해제할 때만 page 1로 초기화한다. 삭제로 마지막 page가 사라지면 새 total의 마지막 유효 page로 보정한다. Stale message transport callback의 POST response와 reconciliation read는 operation/draft만 수렴시키며 화면 snapshot을 직접 게시하지 않고, 현재 session restore가 끝난 뒤 sequence-guarded fresh refresh를 사용한다. Session detail과 messages는 독립 resource이므로 message success snapshot은 동시에 시작한 detail 요청이 settle되기 전에 게시할 수 있고, 한쪽 실패가 다른 쪽의 성공 snapshot, 특히 pending indicator를 폐기하지 않는다. 첫 history-ready snapshot 뒤에는 현재 session의 message event WebSocket을 유지해 session/simulation HTTP 요청 지연과 독립적으로 full message snapshot을 적용한다. 복원 중 terminal을 확인하면 related-resource refresh intent를 보존하고 복원 완료 직후 실행한다. 수락된 AI message는 session 정렬 metadata가 바뀌므로 session 목록을 한 번 갱신하고, `draftUpdateAllowed=true`이거나 연결 simulation identity/status가 실제로 바뀐 경우에만 simulation 목록을 한 번 갱신한다. Create/update/delete와 terminal Job 확인도 영향받은 resource의 단일 owner에 한 번만 refresh를 요청한다. 같은 event에서 parent callback, child hook과 workflow status effect가 각각 같은 resource를 갱신하지 않는다. Job/Result 목록의 mutation 후 refresh는 mutation 전에 시작한 in-flight GET의 응답을 최신 결과로 채택하지 않고, 그 요청이 끝난 뒤 fresh read를 한 번 실행한다. 동일 terminal/cancel transition key로 동시 진입한 consumer는 그 fresh read를 공유한다. Result availability와 최신 completed Result는 공유 Result 목록 snapshot에서 파생하며, terminal 전이는 현재 Job ID와 일치하는 Result만 사용한다.

Linked Simulation을 가진 URL session의 실행 workflow hydration은 `idle|loading|error`인 별도 Job snapshot 복원 phase를 사용한다. `loading` 동안 Simulation status는 Job 목록 owner를 활성화하는 내부 snapshot일 뿐이며 실행 stage나 오류 UI의 최종 source가 아니다. 같은 session/simulation generation의 Job snapshot이 도착하면 active Job, active가 없으면 최신 terminal Job, Job이 없으면 Simulation status 순으로 최종 상태를 한 번만 게시한다. `error` phase에서는 최신 Job을 알 수 없으므로 실행·파라미터 mutation을 차단하고 마지막 Simulation status로 성공·실패·취소를 추측하지 않는다. 명시적 새로고침으로 같은 Job snapshot을 확인하면 phase를 `idle`로 끝내고 일반 Job reconciliation에 소유권을 넘긴다.

WebSocket connection의 `connecting|open|reconnecting|closed|failed`는 transport-only browser memory
state이며 backend domain status와 persisted draft에 섞지 않는다. Resource event의 sequence는 연결
generation 안에서만 단조 증가하며 reconnect의 새 snapshot에서 다시 시작한다. Catalog version도
opaque invalidation token으로만 사용하고 저장하거나 Simulation parameter draft에 복사하지 않는다.

## Backend 계약 enum

### 계정과 인증

| Enum | 값 | 의미 | Terminal/비고 |
| --- | --- | --- | --- |
| Account request | `pending` | 관리자 검토 전 | 비종료 |
|  | `approved` | 계정 승인 | 종료 |
|  | `rejected` | 요청 거절 | 종료 |
| User role | `user` | 일반 PFM 사용자 | role |
|  | `admin` | 전체 관리자 | role |
|  | `kmu_cmsl` | node monitoring/feedback 권한이 추가된 특수 사용자 | role |
| User status | `active` | 로그인/보호 기능 사용 가능 | 활성 |
|  | `inactive` | 보호 기능 차단 | 비활성 |

`emailVerified`는 별도 boolean이다. `/simulation2` guard는 token뿐 아니라 `emailVerified=true`도 요구한다.

### Chat

| Enum | 값 | 의미 | Terminal |
| --- | --- | --- | --- |
| Chat session status | `active` | 메시지/연결 simulation 작업 가능 | 아니오 |
|  | `closed` | 닫힌 세션 | 예 |
| Message role | `user` | 사용자 메시지 | 해당 없음 |
|  | `assistant` | LLM 응답 | 해당 없음 |
|  | `system` | 시스템 메시지 | 해당 없음 |
| Message processing status | `pending` | LLM 응답 처리 중 | 아니오 |
|  | `completed` | LLM 응답 처리 완료 | 예 |
|  | `failed` | LLM 응답 처리 실패 | 예 |
| Message feedback | `LIKE` | 긍정 평가 | 해당 없음 |
|  | `DISLIKE` | 부정 평가 | 해당 없음 |

대기 문구의 index `0..9`와 점 개수 `1..3`은 `useAssistantPendingAnimation`의 비영속 presentation state다. 서버 메시지 상태와 별개이며 API·storage에 기록하지 않는다. pending 말풍선 mount 시 `0/1`로 시작하고 각각 4000ms/450ms에 순환한다. pending 해제·세션 교체·unmount 시 interval 두 개를 해제한다. 일반 채팅/파라미터 요청을 분류하거나 서버 처리 단계를 합성하지 않는다.

Chat message의 UI-only `deliveryStatus`는 client-to-API transport 상태인 `sending`, `sent`, `failed`이며 API DTO에 저장되는 field가 아니다. 서버 DTO에 user message가 존재하면 저장이 확인된 것이므로 `deliveryStatus=sent`이고, LLM 처리 상태는 별도 `processingStatus=pending|completed|failed`로 보존한다. 서버 확인 전 optimistic message만 `sending`으로 표시한다. GET/POST의 `status`는 필수이며 누락, `null`, 빈 문자열과 미지원 값은 주변 row로 추론하지 않고 contract error로 처리한다. 응답 대기 UI는 현재 session의 API-derived pending message, 마지막으로 확인한 session별 server pending 집합 또는 local sending operation에서 파생한다. Pending이 message 생성 시각부터 message request timeout인 10분 이상 유지되면 `processingTimedOut=true`인 회복 가능 상태로 파생해 준비 문구와 `sent` 상태를 유지하고 composer 잠금만 해제한다. 이는 server status를 terminal로 추측하는 것이 아니라, 다음 POST가 stale pending을 정리할 수 있게 하는 UI recovery boundary다. 기존 session은 현재 session ID와 일치하는 첫 authoritative message snapshot이 성공해야 history-ready가 되며, 그 전에는 composer를 잠근다. 새로 생성되어 비어 있음이 확정된 session은 즉시 history-ready다. 이 정보는 `pfm-new-empty-chat-session-v1` one-shot marker로 URL hydration까지만 전달하며 60초 뒤에는 신뢰하지 않는다. `status=failed`에는 처리 실패 안내를, terminal `completed`인데 usable assistant message가 없는 경우에는 응답 부재 안내를 표시한다. 둘 다 전달 성공과 별도이며, 전달 여부가 불확실한 UI-only `deliveryStatus=failed`와 혼용하지 않는다. Local 전송 작업은 session/client message identity로 소유권을 확인한 뒤에만 갱신·삭제하므로 오래된 callback이 같은 session의 새 작업을 지울 수 없다. `uncertain` 작업은 성공한 authoritative message 조회에서 새 저장 row가 3회 연속 없을 때만 `failed`로 수렴한다. GET 오류는 negative evidence가 아니므로 횟수와 관계없이 `uncertain`을 유지한다. Authoritative GET에서 확인한 session별 pending 여부는 다른 session을 선택한 뒤에도 유지해 해당 session의 rename/delete를 잠그며, session 선택 자체는 허용한다. 이 상태는 Job monitor loading과 별도로 관리하며, active Job 자체는 Chat composer를 잠그지 않는다.
Parameter 검토 대상은 fresh Simulation detail의 optional `diagnostic`으로 결정한다. 값이 있는 `REVIEW_REQUIRED`만 확인 대상으로 표시하며 source와 generationStatus는 독립적이다. Diagnostic이 없는 legacy 응답만 값이 있는 `AI_GENERATED|REVIEW_REQUIRED`로 대체 판단한다. 빈 값, `REQUIRED_MISSING|INVALID|INACTIVE|OPTIONAL_UNSET|UNKNOWN`은 확인 버튼의 대상이 아니다. 파라미터 상태 요약은 authoritative snapshot에서 별도 view model로 파생하고 editable draft나 sessionStorage에 저장하지 않는다. 따라서 metadata 갱신만으로 편집이 dirty가 되거나 이전 진단이 재접속 후 복구되지 않는다. 전체 양식 항목 수·값 설정 수와 추가 입력·값 검토·수정 필요 항목 수를 분리한다. 미저장 편집 중에는 요약이 저장된 값 기준임을 안내하고 확인 action만 잠그며 값 편집은 유지한다. 검토 완료 PUT 성공 시 전체 Simulation 응답을 workflow의 authoritative metadata로 교체한다. 검토 operation은 ref lock과 pending `inputName`을 browser memory에만 두며 session/Simulation identity가 바뀐 뒤 도착한 callback은 현재 상태를 갱신하지 않는다.
Message feedback PUT은 `{sessionId, messageId}`별 browser-memory operation이다. 같은 message에는 한 요청만 진행하며 identity가 바뀐 뒤 도착한 success/error/finally callback은 새 message의 선택·pending·오류 state를 갱신하지 않는다.

### Simulation

| 값 | 의미 | Terminal |
| --- | --- | --- |
| `draft` | 입력이 불완전하거나 검토 중 | 아니오 |
| `ready` | 실행 가능한 입력 완성 | 아니오 |
| `queued` | 실행 요청이 대기 중 | 아니오 |
| `running` | 실행 중 | 아니오 |
| `completed` | 실행 흐름 완료 | 예 |
| `failed` | 실행 흐름 실패 | 예 |

현재 parent Simulation status는 최신 Job 하나의 terminal 결과가 아니다. 자식 Job 중 `running`이
하나라도 있으면 `running`, 없으면 `isExecutable`에 따라 `ready|draft`로 집계한다.
`queued|completed|failed`는 기존 row/응답 호환 enum이며 현재 실행 종료 판정에는 사용하지 않는다.

Simulation status, 전체·선택 Job status와 과거 Job 이력은 Parameters UI의 편집·저장 잠금 기준이 아니다. `running` Job이 있어도 parameter 입력·파일 가져오기·PyCalphad 재계산·저장을 허용한다. 저장은 Simulation의 canonical parameter를 교체하고 기존·실행 중 Job의 immutable parameter snapshot은 유지한다. 같은 Chat session과 Simulation의 1:1 연결을 유지한 채 후속 Job을 같은 Simulation 아래에 추가한다.

Run request는 첫 click 시 ref 기반 동기 lock과 UI pending state를 함께 설정한다. 실행 전 검토와 해당 Job create 요청 중에만 모든 Run 진입점을 비활성화한다. Create 성공 뒤에는 lock을 해제하며 기존 `submitted|pending|running` Job은 독립된 후속 Job 제출을 차단하지 않는다. 제출 동시성 경계는 request single-flight와 검토한 입력·실행 준비 snapshot CAS뿐이다. 비동기 Job 목록 조회 뒤에도 최신 화면 snapshot을 읽고, 서버 상세 검증 중 도착한 Job 이벤트는 재조회로 확인한다. WebSocket Simulation detail의 optional 실행 준비 metadata는 제공되면 검증해 반영하고 생략되면 기존 값을 보존한다. `409`는 canonical/prepared snapshot precondition 실패로 처리하고 기존 active Job에 귀속하지 않는다. 성공 직후 부모 Simulation에 `queued`를 합성하지 않는다. 검증된 LLM 응답이 저장한 canonical snapshot도 수동 PUT snapshot과 같은 실행 source이며, terminal chat reconciliation에서 `isExecutable=true`가 확인되면 이전 local 편집 상태를 남겨 실행을 차단하지 않는다.

Job create가 422로 실패하면 FastAPI 원본 `sourceField`로 UI 복구 상태를 결정한다. 모든 검증 항목이 `body.parameters` 또는 그 하위일 때만 `draft` 단계와 parameter 편집 상태로 복귀한다. Top-level Job DTO를 포함한 그 밖의 body 오류는 `failed`로 남겨 실행 요청 실패로 표시하고 parameter panel에 전달하지 않는다.

### Job

| 값 | 의미 | Active | 취소 가능 | Parameter 편집·저장 차단 | Terminal |
| --- | --- | --- | --- | --- | --- |
| `submitted` | API 서버에 등록됨 | 예 | 예 | 아니오 | 아니오 |
| `pending` | Lab 실행 대기 | 예 | 예 | 아니오 | 아니오 |
| `running` | Lab 실행 중 | 예 | 예 | 아니오 | 아니오 |
| `completed` | 정상 완료 | 아니오 | 아니오 | 아니오 | 예 |
| `failed` | 실패 완료 | 아니오 | 아니오 | 아니오 | 예 |
| `cancelled` | 취소 완료 | 아니오 | 아니오 | 아니오 | 예 |

위 표처럼 어떤 Job status도 parameter 입력, 파일 가져오기, PyCalphad 재계산과 저장 control을
차단하지 않는다. Canonical parameter 저장 뒤에도 기존 `submitted|pending|running` 및 terminal Job이
소유한 snapshot은 불변이며, 새 Job만 저장된 최신 canonical snapshot을 사용한다. Active Job은 별도 Job
제출도 막는 uniqueness 조건이 아니다.

취소 endpoint는 즉시 종료된 경우 `cancelled`, upstream 정지가 아직 완료되지 않은 경우 응답 전용 상태 `stop_pending`을 반환할 수 있다. UI는 취소 요청 중을 `cancelRequested=true` transient flag로 별도 관리하며 backend Job enum에 `stop_pending`을 섞지 않는다.

Terminal status를 관찰한 뒤 늦게 도착한 non-terminal snapshot은 무시해 상태가 되돌아가지 않게 한다.

### Result와 파일

| Enum | 값 | 의미 | Terminal |
| --- | --- | --- | --- |
| Result status | `completed` | 결과 사용 가능 | 예 |
|  | `failed` | 결과 생성 실패 | 예 |
| Frontend Result file type | `input` | 입력 snapshot | 해당 없음 |
|  | `output` | 시뮬레이션 출력 | 해당 없음 |
|  | `log` | 실행 로그 | 해당 없음 |
|  | `metadata` | 메타데이터 | 해당 없음 |
|  | `image` | 이미지 결과 | 해당 없음 |
|  | `other` | 기타 결과 파일 | 해당 없음 |

`Result.status=completed`는 Result artifact가 사용 가능한 상태라는 뜻이며 owning Job의 terminal을 의미하지 않는다. 실행 종료는 canonical Job status 또는 Result detail의 authoritative `summary.jobStatus`로 판단한다. `summary.simulationStatus`는 위 parent aggregate를 표시하며 특정 Result의 성공/실패 상태로 덮어쓰지 않는다.

### Derived output와 Feedback

| Enum | 값 | 의미 |
| --- | --- | --- |
| 전기화학 전위 분석 상태 | `queued`, `running`, `completed`, `failed` | `dohyen` wire contract를 사용하는 파생 결과 lifecycle |
| Feedback role | `admin`, `kmu_cmsl` | form 관리/row 작성 가능 role |
| Feedback column type | `text`, `number`, `boolean`, `datetime`, `json`, `file` | 일반 타입은 표시 metadata, file은 UUID 배열 문자열; cell은 문자열 저장 |

### UI/Local enum

| Enum | 전체 값 | Owner |
| --- | --- | --- |
| Workflow stage | `idle`, `chatting`, `draft`, `submitting`, `queued`, `running`, `completed`, `visualizing`, `ready`, `failed`, `cancelled` | `workflowTypes.ts` |
| Result availability (`visualizationAvailability`) | `checking`, `available`, `unavailable`, `error` | Simulation workflow의 Result 준비 여부 |
| Visualization preparation | `idle`, `loading`, `ready`, `failed`, `cancelled` | `workflowTypes.ts`의 중앙 direct viewer 준비 상태 |
| Backend action | `cancel-job`, `open-viz` | Simulation UI intent. `cancel-job`은 API mutation이며 `open-viz`는 server session 제어가 아닌 browser direct viewer 전환이다. 시각화는 선택 Job을 항상 표시하므로 별도 close action은 두지 않는다. |
| CMS admin access | `loading`, `anonymous`, `forbidden`, `authorized`, `error` | `useCmsAdminUser` |
| Lab health | `unchecked`, `healthy`, `needs-attention` | `useLabHealthCheck` |
| VTK cache entry | `loading`, `ready`, `error` | `useVtkTimestepCache` |
| Language | `en`, `ko` | `LanguageProvider`; 사이트 전체의 초기값과 Provider 없는 경우의 대체값은 `ko`. 공개 페이지는 `app-language`, IDE는 `pfm-simulation-language` 선택을 복원한다. IDE 값이 없으면 기존 공개 언어로 초기화하고 둘 다 없으면 한국어 유지 |
| Manual alloy type | `aluminum`, `ndfeb` | simulation adapter |
| CMS resource | `notices`, `gallery`, `publications`, `projects`, `members`, `alumni`, `popups` | CMS adapter |
| Public publication popup | `closed`, `visible`, `suppressed` | 모든 viewport에서 하나의 수동 carousel. `useHomePublicationPopup`은 현재 ID, mount-local closed IDs와 만료 suppression을 관리. Desktop만 drag 상태/좌표 사용 |
| Member 표시 직책 카테고리 | `Emeritus Professor`, `Research Professor`, `Postdoctoral Researcher`, `Ph.D. Student`, `M.S. Student`, `Undergraduate Student` | `EditMemberPage`/`MembersPage`가 소유하는 frontend-only 분류. Backend CMS의 `position`은 free-form string |
| Sidebar Simulation status filter | `all`, `draft`, `ready`, `queued`, `running`, `completed`, `failed` | `SimulationTreeSidebar`; `all`은 API query를 생략하는 UI-only 값 |
| VTK renderer preference | `auto`, `webgl`, `webgpu` | browser-local setting. 지원되지 않는 명시 backend는 사용 가능한 backend로 fallback |
| VTK resolved renderer | `WebGL`, `WebGPU` | capability 확인 뒤 `VtkResultViewer` scene에 전달하는 vtk.js view API |
| VTK geometry detail | `performance`, `balanced`, `quality`, `original` | 구조 보존 rendering point budget 75K, 200K, 500K, 원본 |
| VTK render resolution | `0.5`, `0.75`, `1` | CSS 크기와 무관한 framebuffer scale |
| VTK rendering capability | `checking`, `ready` | `useVtkRenderingCapabilities`; ready에서 WebGL/WebGPU 지원 boolean 제공 |

### People CMS 표시 계약

| 영역 | 저장 계약 | UI 파생 상태 |
| --- | --- | --- |
| Professor | CMS page key `professor`의 단일 profile object | 공통 faculty profile view model 한 개 |
| Emeritus Professors | CMS page key `emeritus`의 `profiles[]`; 배열 순서가 표시 순서 | 관리 목록은 ordered profile view model, 등록·수정 화면은 선택한 배열 index의 profile form state이며 교수 field 중 `experience`는 표시·편집에서 제외 |
| Members | `position`: `Research Professor`, `Postdoctoral Researcher`, `Researcher`, `Ph.D. Student`, `M.S. Student`, `Undergraduate Student` | 빈 group은 숨기고 현재 언어의 group/filter/badge label을 계산 |
| Alumni | `degree`: `Research Professor`, `Ph.D.`, `M.S.`를 category wire value로 사용 | `Research Professors` → `Ph.D.` → `M.S.` 순서의 비어 있지 않은 group; 한국어 `Research Professor` label은 `연구교수` |
| Alumni image | `image_asset_ids` 배열; 첫 asset ID가 대표 사진 | 사진이 있을 때만 카드 이미지 영역 표시 |

인물 입력값은 한 번만 저장하며 EN/KO별 복제 field를 만들지 않는다. `LanguageProvider`의 `en|ko` 상태는 navigation, section, category, loading/error/empty, 관리자 form label에만 적용한다. 교수·명예교수 page form은 로드한 원본 JSON을 form state로 유지해 이 UI가 알지 못하는 field를 저장 시 보존한다. 졸업생 사진을 교체하면 `image_asset_ids=[선택 ID]`, 제거하면 빈 배열을 mutation body에 넣는다.

### 전위 전환 작업과 Workspace preview

- VTK pointer/gesture 상태는 scene-local 비영속 상태다. 전위 필드 전환·원래 필드 복귀 전에 진행 중 camera gesture와 native pointer cache/capture를 정리한다. 포인터 캡처 상실, 창 focus 상실, document hidden에서도 같은 정리를 수행하며 다음 입력은 새 gesture로 시작한다. 2D lock은 Desktop control 가시성과 독립적이고 mouse/touch/pen의 단일 drag에 동일하게 적용한다.

- `useElectricPotentialConversion`의 `isRunning`과 active request ref는 cache lookup부터 분석 완료까지 하나의 선택(`paneIndex`, `resultId`, `timestep`)을 소유한다. 첫 await 전에 ref를 설정하며 동시 클릭을 거절한다.
- `ElectricPotentialConversionEvent.status`는 `processing`(캐시 미적중 후 분석), `completed`(현재 분석 완료), `idle`(분석 실패·취소), `activate-cached`(완료 캐시 활성화), `restore`(원래 필드 복귀)다. Cache lookup 중 spinner는 hook의 로컬 상태이며 서버 Job 상태를 뜻하지 않는다.
- 캐시 실패는 기존 서버 조회/생성 경로로 처리한다. 선택 변경·unmount는 active request를 폐기하고 분석 AbortSignal을 취소하며, 취소할 수 없는 공유 캐시 읽기의 늦은 결과는 적용하지 않는다. 이전 작업의 종료는 새 작업의 ref나 isRunning을 변경하지 않는다. 진행 상태는 저장하지 않는다.
- Workspace는 `isSidebarOpen`과 `isSidebarManuallyOpened`로 자동 preview와 클릭 열기를 구분한다. `supportsWorkspaceHover`는 media query의 hover/fine-pointer capability이고 viewport 폭과 독립적이다. Compact modal 조건은 `isCompactLayout && isSidebarOpen && isSidebarManuallyOpened`이며 자동 preview에는 modal focus·inert를 적용하지 않는다.

## 상태 전이

### 인증 session

| From | To | Trigger | Validator | Side effect |
| --- | --- | --- | --- | --- |
| anonymous | authenticated | login 200 | access/refresh/user 응답 | token 저장, refresh timer 예약 |
| authenticated | refreshed | proactive timer, 401 | refresh token 유효 | token pair rotation |
| authenticated | anonymous | logout | 안전한 현재 내부 URL | 진행 중 refresh generation 무효화/abort, server revoke best-effort, local token/auth session flag와 사용자 귀속 query/draft 제거, public CMS query 보존, 보호 route guard가 현재 path/query/hash를 `next`로 가진 login 이동 |
| authenticated | anonymous | refresh 거부 | refresh가 400/401/403 반환 또는 refresh 뒤 원 요청이 다시 401 | 진행 중 refresh generation 무효화, token 제거, 중앙 auth-loss 전파 |
| authenticated | anonymous | 접근 권한 회수 | focus/수동 `GET /auth/me`가 403 반환 | token, 사용자 귀속 query/draft 제거; 보호 route만 guard가 login 이동, 공개 CMS는 익명 상태 유지 |
| authenticated | authenticated | refresh 일시 실패 | network/timeout/408/425/429/5xx | token과 현재 user를 유지하고 30초 뒤 또는 다음 보호 요청에서 재시도 |
| authenticated | authenticated | focus/visibility `GET /auth/me` 일시 실패 | retryable 오류 | 현재 user를 유지하고 중앙 provider에서 재시도 |
| token present | route allowed | `GET /auth/me` | active/verified/role 조건 | protected child render |
| token present | denied | `GET /auth/me` 실패/조건 불충족 | route별 guard | redirect 또는 403/error UI |

Login POST는 render state와 별도의 ref operation으로 한 번만 진행한다. Email verification code 발송과 확인은 dialog generation, login ID와 email identity를 함께 소유한다. Dialog close, 다시 로그인 또는 새 미인증 로그인은 generation을 증가시키며, 이전 operation의 늦은 callback은 success/error/focus/redirect와 새 operation의 loading state를 변경하지 않는다.

### Simulation과 Job

```text
Parent Simulation aggregate:
  any child Job running -> running
  otherwise executable  -> ready
  otherwise             -> draft

Job: submitted -> pending -> running -> completed
          |          |          \-> failed
          |          \------------> cancelled
          \------------------------> cancelled
```

Backend가 정확한 transition을 소유한다. UI mapping은 다음과 같다.

| Backend state | Workflow stage |
| --- | --- |
| Simulation `draft`, `ready` | `draft` |
| Simulation `queued` | `queued` |
| Simulation `running` | `running` |
| Simulation `completed` | `completed` |
| Simulation `failed` | `failed` |
| Job `submitted`, `pending` | `queued` |
| Job `running` | `running` |
| Job `completed` | `completed` |
| Job `failed` | `failed` |
| Job `cancelled` | `cancelled` |

Simulation의 `queued|completed|failed` mapping은 해당 enum을 실제 backend snapshot에서 받은 경우의
읽기 호환이다. Job create 성공을 근거로 부모를 `queued`로 설정하지 않으며, 새 Job의 workflow stage와
부모 Simulation aggregate를 분리한다.
자동 실행의 `LLM_JOB_TITLE_GENERATION_FAILED|LLM_JOB_TITLE_UNAVAILABLE`은 서버가 Job row와
Lab create를 만들기 전에 반환하는 요청 오류다. UI는 이를 Job `failed` snapshot이나 생성 결과
불확실 상태로 해석하지 않고, uncertain 저장·monitor·GET reconciliation을 시작하지 않는다.

`visualizing`과 `ready`는 backend Job 상태가 아니라 viewer 준비/사용 가능을 표현하는 UI stage다.

### Job monitor session

| From | To | Trigger | Validator | Side effect |
| --- | --- | --- | --- | --- |
| stopped | connecting | Job 선택/제출 | monitor generation 일치 | Job monitor `status,outputs` 구독과 최초 ordered HTTP snapshot 시작 |
| connecting/reconnecting | streaming | socket open + subscribe | current Job/simulation identity 일치 | stream 오류를 정리하고 canonical HTTP snapshot 한 번 요청 |
| streaming | refreshing | `status|outputs_snapshot|output_changed` | current generation event | events `sync=true` → detail `sync=false` 순차 조회 |
| refreshing | streaming | active canonical snapshot | 같은 generation | pending stream signal은 trailing refresh 한 번으로 합침 |
| streaming/refreshing | converging | terminal 관찰 | current Job/simulation identity 일치 | socket 정리, Result/Simulation ordered convergence 시작 |
| converging | stopped | convergence 성공 또는 8회/180초 상한 | terminal snapshot 검증 | timer/token 정리 |
| any active | replaced | 다른 Job monitor 시작 | generation 증가 | 이전 socket/응답/timer 정리 |

선택 Simulation의 전체 Job 배열은 `/simulations/{simulationId}/events/ws`의 `jobs` snapshot이
갱신하며 복수 active Job을 그대로 보존한다. 선택한 Job의 monitor는 `/jobs/{jobId}/monitor/ws`의
`status,outputs` event를 갱신 신호로 사용하고 canonical snapshot은
`GET /jobs/{jobId}/events?sync=true` 다음 `GET /jobs/{jobId}?sync=false` 순서로 한 번 읽는다.
고정 interval은 없고 in-flight 중 추가 event는 같은 generation의 trailing snapshot 한 번으로
coalesce한다. Job 또는 Simulation identity가 바뀐 뒤 도착한 event/HTTP 응답은 폐기한다. Active
Simulation 선택 시 초기 Result 목록은 생략하고 `resultReadyJobIds`에 새 Job이 나타나면 기존 Result
목록 HTTP owner를 한 번 갱신한다.

초기 session 복원 snapshot과 복원 이후의 일반 Job list reconciliation은 동시에 같은 snapshot을 workflow에 적용하지 않는다. 초기 복원 phase가 첫 authoritative Job snapshot을 소비하고 종료한 뒤에만 후속 snapshot이 monitor/reconciliation 경계로 전달된다. 따라서 부모 Simulation의 `failed` 중간 snapshot 뒤 최신 Job의 `cancelled`가 도착하는 경우에도 실패 stage나 오류 popup을 먼저 게시하지 않는다.

모든 terminal 상태는 events → pre-Result Job detail → Result domain → post-Result Job detail → parent Simulation → exact current Job list의 ordered convergence가 성공할 때까지 3초부터 최대 30초 backoff로 최대 8회 또는 180초까지 순차 재확인한다. Job list가 실패하거나 해당 row가 아직 active/다른 terminal status이면 완료 key를 기록하지 않고 다음 fresh read를 허용한다. `completed`는 현재 Job의 Result record materialization도 성공 조건에 포함한다. 이는 여러 HTTP resource의 비원자적 materialization을 수렴하는 bounded recovery이며 active 상태 polling이 아니다. Sidebar의 현재 Simulation은 list replica보다 canonical event/detail snapshot을 우선하고, 펼친 비현재 소유 Simulation은 각 Simulation event 구독으로 자식/부모 전체 snapshot을 받는다. Collapse/unmount는 구독을 정리하고 re-expand/visible focus는 HTTP fresh read와 새 구독 generation을 연다. 불확실 Job create reconciliation은 기존 bounded GET-only 확인을 유지한다. Stream 또는 event-driven Job detail 오류는 기존 snapshot과 reconnect/명시 refresh를 유지하며 transport 실패를 terminal Job `failed`로 바꾸지 않는다.

### Job log panel section state와 탭 memory cache

| From | To | Trigger | Validator | Side effect |
| --- | --- | --- | --- | --- |
| closed | loading | panel open + 대상 Job 존재 | public Job UUID 존재 | ready 탭 cache hydrate, count → 최신 section → count REST bootstrap; active Job은 `log` 구독 시작 |
| loading | ready/following | current section/count 성공 | exact snake_case DTO, 전후 count 일치, 동일 Job generation | 최신 index부터 감소시킨 `total_lines >= 50` 연속 window 조립 후 snapshot ready와 과거→최신 view model 게시 |
| loading/following | empty/following | Lab Job ID가 아직 없거나 조회 가능 section이 없음 | `409 LAB_JOB_ID_REQUIRED`, 또는 연속 두 번의 count `0` | section endpoint를 호출하지 않고 0줄 ready snapshot 표시; active Job은 log stream 유지 |
| following | following | `log_section` | 동일 Job generation과 strict section DTO | stable section snapshot을 cache에 적용하고 view model 게시 |
| following | following | `log_updates`의 append batch | identity/revision/line 단조 조건 | ordered `append.content`를 현재 section 아래에 그대로 붙임 |
| following | following | stream event `has_more=true` | non-null·미방문 cursor, 최대 100 batch | cursor HTTP backlog를 즉시 drain한 뒤 view model 게시 |
| following | resync | `reset=true`, `complete|section` event, append `complete=true`, cursor 단절 | 동일 Job generation | reset이면 cache를 비우고 count → 최신 section 후보 → count strict REST snapshot으로 복구; 누락 section은 오름차순 요청 |
| ready/following | loading/replaced | 사용자가 현재 session의 다른 Job 선택 | option이 공유 Job snapshot 또는 current workflow fallback에 존재 | 이전 generation 요청 취소, 선택 Job cache hydrate 후 fresh 조회 |
| ready/following | loading-older | viewport가 맨 위 + 과거 section 존재 | 현재 최소 section index `>0` | 현재 최소 index보다 하나 작은 section부터 번호를 감소시키며 API line 합계 50 이상까지 순차 요청 |
| loading-older | loading-older | 과거 section 한 건 성공 | 동일 Job generation, stable section index | 응답 즉시 cache/view model에 prepend하고 증가한 높이만큼 scroll anchor 누적 보정 |
| loading-older | ready/following | 과거 50줄 window 성공 | 동일 Job generation | 마지막 응답을 반영한 상태에서 loading 종료, 다음 과거 index 여부 갱신 |
| loading/following | error | current section/count/cursor/stream 오류 | abort가 아닌 현재 generation 오류 | 마지막 cache와 수동 refresh 유지; contract 오류는 strict REST recovery, transport는 bounded reconnect |
| loading/loading-older | ready/following + older-error | 초기 또는 추가 과거 section 오류 | count-stable 최신 section이 ready이고 abort가 아닌 현재 generation 오류 | 조회한 최신·연속 원문과 follow 상태를 유지하고 상단 overlay retry 제공 |
| older-error | loading-older | 사용자가 다시 시도 | 같은 Job과 더 작은 과거 section index 존재 | 실패한 50줄 window를 다시 요청 |
| any open | closed/replaced | panel close 또는 대상 Job 변경 | generation 증가 | socket/request 취소; 새 Job의 memory cache hydrate 또는 empty state |

`section=0`은 가장 오래된 원문이며 큰 section 번호일수록 최신이다. 화면은 contiguous index를 작은
번호부터 배치하고 section 사이에 `--------------------------------`만 넣는다. `/log/sections`의
`total_sections`는 조회 가능한 section 개수이고 유효 범위는 `0..total_sections-1`이다. 따라서
최신 section은 `section=total_sections-1`로 조회하며 `total_sections=0`이면 section API를 호출하지
않는다. Initial/older window의 page 단위는 section 수가 아니라 API `total_lines` 합계 50줄이다.

Module-scoped cache는 Job UUID별 `Map`이고, 가져온 모든 원문을 stable `section_id`와 stable 숫자
index로 보존한다. Count와 current snapshot이 원자적이지 않으므로 전후 count가 다르면 부분 mapping을
ready로 게시하지 않고 bootstrap을 최대 두 번 다시 시작한다. 같은 ID의 낮은 revision snapshot은 더
최신인 cache 본문을 덮지 않는다. Count-stable한 최신 section은 즉시 snapshot ready로 게시하며, 50줄
과거 보강 중 실패하면 최신 section부터 연속으로 확보된 cache는 표시와 stream follow에 유지한다. Runtime stream에서 최신 index가 증가하면
마지막 UI 표시 index 다음 번호부터 새 최신 index까지 누락 section을 오름차순으로 조회하고, 각 응답 직후
표시 index와 view model을 한 단계씩 전진시킨다. Forward gap 중단 시 이미 게시한 원문은 유지하지만 확인된
전체 section 수에 도달하기 전에는 cursor update를 사용하지 않고 다음 snapshot으로 이어서 복구한다.
Active Job의 `log_updates`는 `append` event만 배열 순서대로
원문 끝에 적용한다. `content`의 선행 newline은 그대로 보존한다. Append의 `complete=true` 전환은
section count 재조회 대상으로 처리한다. `complete|section` event의 전체
field set은 외부 계약에 공개되지 않았으므로 값을 추측하지 않고 strict section snapshot으로
재동기화한다. `reset=true`는 해당 Job cache를 비우고 bootstrap하며 cursor는 탭 메모리에만 둔다.
Panel close/Job 교체는 network lifecycle과 표시 state만 정리하고 cache 원문을 지우지 않는다.
Cache는 현재 browser 탭의 메모리에만 있으며 로그 원문, mapping, panel 높이는 `sessionStorage`,
`localStorage`, IndexedDB에 저장하지 않는다. Log target selector의 명시 선택도 browser storage와
Result/Job workflow selection에 저장하지 않는 `Simulation2Page` local UI state이며 chat session과
linked Simulation ID가 모두 같은 동안만 유효하다. Session/Simulation 변경 또는 authoritative Job
snapshot에서 선택 ID 제거 시 자동 선택으로 돌아간다. 명시 선택이 없으면 active workflow/latest
active Job을 자동 선택하고, active 대상이 없을 때 선택 Result/Job fallback을 사용한다. 최종 선택
대상이 `submitted|pending|running`이면 follow하고 terminal이면 fresh read 후 정지한다. Target ID가
바뀐 render에서 hook 내부 state identity가 아직 이전 Job이면 data/error/loading flag를 게시하지 않고
새 Job loading 상태를 반환해 이전 원문이 새 selector label 아래에 잠시 보이지 않게 한다.

### Result direct VTK

| From | To | Trigger | Validator | Side effect |
| --- | --- | --- | --- | --- |
| none | job-selected | Visualization 진입 또는 Job 선택 | 공유 Job snapshot과 Job ID 일치 | 명시 선택이 없으면 최신 active Job, 그다음 전체 최신 Job을 선택하고 해당 Job의 최신 Result 확인 |
| job-selected | waiting-result | 선택 Job에 Result가 없음 | authoritative Result snapshot에 Job ID가 없음 | 파란 CMSL object와 안내가 있는 browser VTK.js 대기 장면 표시, Simulation event WebSocket 유지 |
| waiting-result | metadata-loading | `resultReadyJobIds` 뒤 Result materialize | 공유 Result snapshot의 Job ID 일치 | Result detail과 fields/files/timesteps 조회 시작 |
| ready/active | metadata-loading | selector에서 다른 Job 선택 | 공유 Job/Result snapshot의 Job ID 일치 | 기존 source를 가리고 새 Job의 최신 Result loading 시작 |
| metadata-loading | ready | manifest와 선택 content 성공 | Result/field/timestep identity 일치 | browser VTK.js frame 표시 |
| ready | ready | active Result `outputs` snapshot/updated | current Result generation 일치 | metadata HTTP fresh read 뒤 새 field/timestep catalog 반영 |
| any active | error | HTTP/content/contract 오류 | current Result generation 일치 | 마지막 정상 frame 유지, retry 제공 |
| active | final | owning Job terminal | terminal 시점 fresh metadata 성공 | active Result event subscription 정리 |

Manifest의 `content_version|contentVersion`은 정확히 64자 lowercase SHA-256이고 chunk size가 64 KiB 이상이며 file이 16,384개 이하일 때만 수용한다.

Direct viewer는 server visualization resource나 session 상태를 만들지 않는다. Result detail에서 field 후보를 얻고 `fields`, `files`, `timesteps`, `content` 계약을 통해 VTK XML manifest와 chunk를 받은 뒤 browser의 VTK.js로 직접 렌더링한다. 한 manifest snapshot의 chunk HTTP는 동시 최대 8개로 제한하고 번호별 byte range 순서로만 조립한다. 실제 timestep label은 files 응답을 우선하며 timesteps count와 함께 검증하고 배열 index를 label로 합성하지 않는다. Representation은 `surface|wireframe|points`인 local view state다. Renderer background color도 local view state이며 기본값은 불투명 흰색이고 변경 시 scalar bar 대비색과 PNG 캡처에 반영한다. Desktop mouse interaction mode는 `rotate|pan|spin`인 비영속 local view state다. 실제 Shift/Control modifier를 우선하며 modifier가 없을 때 선택 mode를 적용한다. 2D lock을 켜면 기본 mode를 `pan`, 끄면 `rotate`로 전환하고 잠긴 동안 `rotate` 선택을 금지한다. Surface/wireframe 전이에는 polygon cell만, points 전이에는 vertex cell만 활성화해 actor 속성과 mapper topology를 원자적으로 맞춘다. 대용량 rectilinear model의 샘플링은 축별 stride와 끝점을 보존하고 유지된 이웃 좌표로 quad를 다시 구성한다. Owning Job이 active면 Result `outputs` event에서만 metadata를 fresh read하며 visible focus/manual read를 유지한다. Content 요청은 manifest/chunk 전체에서 추가 2회와 2초·4초+jitter backoff를 공유하고 prefetch는 재시도하지 않는다. Chunk `409`는 manifest를 한 번만 다시 받는다. Admin도 같은 Result HTTP adapter와 direct viewer를 사용한다. PNG와 CSV는 browser 기능으로 제공하며, 확인된 대체 계약이 없는 server animation/composite/export는 지원하지 않는다.

### Result/VTK identity 소유권

| Identity | Backend source | Frontend owner | 저장 방식 |
| --- | --- | --- | --- |
| 열 수 있는 Result | Result 목록의 `resultId` | `WorkflowState.visualizableResultId` | page `useState`, 비영속 |
| Visualization Job 선택 | 공유 Job 목록의 `jobId` | `visualizationJobTargetSelection` | page `useState`, 비영속, session·Simulation 범위 |
| 현재 viewer source Result | 사용자가 연 Result의 `resultId` | `WorkflowState.visualizationResultId` | page `useState`, 비영속 |
| Result Explorer 선택 | `ResultSummary.resultId` | `selectedResultSummary`와 일치하는 detail snapshot | page `useState`, 비영속 |
| Result Job input preview | 선택 Result의 `jobId`로 조회한 실제 Lab input | `useResultJobInputPreview`의 job-scoped data/loading/error | component `useState`, 비영속 |

Job monitor는 Job detail의 `resultId`를 viewer identity에 직접 쓰지 않는다. Terminal Result availability는 공유 Result 목록 snapshot으로 확인하고 `visualizableResultId`만 갱신한다. Visualization selector는 공유 Job snapshot에서 Result 유무와 관계없이 option을 만들고, 사용자 명시 선택이 없으면 최신 active Job을 우선하고 active Job이 없을 때 전체 최신 Job을 기본 대상으로 파생한다. 자동 Result open은 명시 선택 state를 만들지 않으며 사용자가 과거 Job을 고른 뒤에는 목록 갱신이 그 선택을 덮어쓰지 않는다. Job 선택 변경 즉시 해당 Job의 최신 Result metadata loading을 시작한다. Result가 없으면 Job 선택은 유지하고 별도 경량 browser VTK.js renderer에 파란 CMSL object와 대기 안내를 표시한다. VTK runtime 또는 WebGL 초기화가 실패해도 CSS fallback object와 안내는 유지한다. 선택 Simulation의 event WebSocket은 `resultReadyJobIds`를 계속 관찰하며 새 ID가 materialize되면 Result 목록을 fresh read하고 선택 Job의 Result를 자동으로 연다. 명시 선택은 session·Simulation 전환 또는 authoritative Job snapshot에서 대상이 사라질 때 비운다. `visualizationResultId`는 대상 Job 변경·error·session 전환에서 비우며, 별도의 server visualization ID나 session identity는 존재하지 않는다.

실행 Job input preview는 실제 Lab `AA_PFM_input.TXT` 원문을 실행 selector의 선택 Job에 연결하며 Result 유무와 독립적이다. 준비 상태·동시 요청·취소는 위 상태 분류의 coordinator를 따르고, 응답 `jobId`가 요청 대상과 일치할 때만 view model을 게시한다. 원문은 활성 소비자의 공유 메모리에만 유지하고 Zustand, browser storage 또는 recent file에 저장하지 않는다.

### Timestep playback

- 재생 설정과 player는 Desktop·Mobile에서 제공하며 player를 닫으면 재생 state를 폐기한다.
- 설정은 현재 선택 pane의 실제 timestep label catalog에서 시작·종료를 선택하고 `pivot >= 1`을 적용한다. Pivot은 catalog stride이며 `1`은 모든 label, `2`는 매 두 번째 label을 뜻한다. 선택한 종료 label은 항상 마지막 frame에 포함한다.
- Player의 frame index, 배속, 반복, pause, 렌더 완료와 실패 상태는 modal-local이고 browser storage, page workflow 또는 backend resource에 기록하지 않는다. 배속은 기본 1배(초당 2개), 범위 0.1~3배다. 입력 draft와 적용 배속을 분리하여 범위 밖·빈 입력은 적용하지 않고 blur에서 마지막 유효값으로 복원한다.
- `useVtkPlaybackBuffer`는 선택 frame을 shared request cache에 최대 8개씩 선행 로딩한다. 현재 frame의 일반 viewer 요청은 같은 in-flight/cache entry를 current priority로 승격한다.
- 자동 진행은 현재 timestep의 vtk.js canvas 렌더 완료 callback과 다음 frame의 preload 완료를 모두 확인한 뒤 배속별 timer를 시작한다. 다음 frame이 준비되지 않았으면 마지막 정상 frame을 유지하고 `buffering`으로 기다리며 frame을 건너뛰지 않는다.
- 개별 prefetch 실패는 이후 frame 준비를 계속하며, 실제 frame load가 실패하면 재생을 멈추고 해당 frame의 명시적 재시도를 제공한다.

### Research feedback board state

`useFeedbackBoard`는 계정 ID/role별 query key와 통합 이슈 페이지, pending/error를 소유한다. 댓글 페이지와 읽기/변경 상태는 계정·form·row별 `useFeedbackComments`가 소유한다. Query refetch는 GET만 수행한다. 새 이슈 click은 별도 명시적 mutation 경계에서 공통 form의 존재를 확인하고 필요한 경우 생성한다. 글쓰기·수정 의도에서 대상 form을 조회하고 누락된 제목·내용·선택적 첨부파일 컬럼을 준비한 뒤 편집기를 연다. draft는 편집 modal에 머물며 자동 refetch로 덮어쓰지 않는다. `useFeedbackEditor`는 schema/row 변경을 저장 직전 확인하여 초안을 덮어쓰지 않고 오류를 표시한다. 수정·삭제 후 관련 query를 invalidate한다. 미연결 upload UUID는 `useFeedbackAttachmentDraft`가 소유하고 등록 성공 시 정리 대상에서 제외하며 명시적 취소 시 DELETE한다. Blob URL은 비영속이고 인증 변경·unmount에서 제거한다. 상세 범위와 서버 권한 한계는 [게시판 명세](research-feedback-board.md)를 따른다.

### Query-backed Admin/Experiment state

Node monitoring query는 count/CPU HTTP bootstrap과 수동 refresh를 유지하고, node monitor
`snapshot|updated`가 오면 두 Query cache를 같은 event의 `data.count`/`data.cpuUsage`로 교체한다.
Stream 오류는 마지막 성공 data와 분리해 표시하며 connection open에서 transport 오류를 정리한다.

Admin CMS 목록은 `data === undefined`와 성공 snapshot 유무를 기준으로 초기 오류, 빈 목록, 기존 snapshot을 유지한 재조회 오류를 구분한다. CMS record/asset 전체 목록은 100-page safety cap 안에서 page metadata, exact item 수와 safe-integer unique ID를 확인하고 첫 page confirmation까지 같은 snapshot인 경우에만 query data로 게시한다. Consistency mismatch는 한 번 재순회하며 두 번째에도 실패하면 `CMS_PAGINATION_INCOMPLETE`로 전환하고 부분 배열로 기존 snapshot을 덮지 않는다. `useCmsRecordDelete`는 members/alumni/popups resource별 `pendingId`와 오류를 소유하며 pending 동안 편집·추가·중복 삭제를 잠그고 실패한 목록 snapshot을 보존한다. `useCmsAssetDelete`는 확인 dialog의 고정 target과 ref operation ID를 소유하며 실패 시 선택/target을 보존한다.

논문 팝업 편집의 PDF 원본과 browser canvas는 비영속 임시 상태다. 첫 페이지 JPEG 생성이 완료된 뒤 저장할 때만 JPEG file을 CMS asset adapter로 업로드하고 반환된 `assetId`를 popup record에 연결한다. 홈 카드의 `closedIds`는 mount-local이며, 오늘/7일 suppression과 Desktop 위치는 [Home 연구 카드](home-research-card.md)의 versioned localStorage 계약을 따른다.

`useExperimentDashboardData`는 Experiment의 최상위 Simulation query와 row별 detail, Job, Feedback annotation enrichment를 소유하고 `useExperimentSimulationEvents`는 현재 page의 구독 집합을 소유한다. 최상위 초기 오류와 stale snapshot 재조회 오류를 구분해 후자에서는 마지막 성공 목록을 유지하고, 각 source를 `loading|error|complete`로 표시한다. Job enrichment가 불완전한 row의 outcome은 `unknown`이며 확인된 집계에 포함하지 않는다. Job snapshot이 없거나 active Job이 있는 Simulation은 5초 서버 producer 주기의 event WebSocket으로 exact detail/Job cache를 갱신하고, terminal·page 변경·unmount에서 구독과 해당 stream 오류를 정리한다. Active stream 오류는 마지막 성공 data와 분리된 Job enrichment 오류로 표시한다. 최상위 query에 오류가 없고 모든 enrichment가 `complete`이며 관련 query가 refetch 중이 아닐 때만 CSV를 생성한다. Feedback pagination은 최초 `total`, page/size, exact item 수와 unique resource ID가 모두 일치해야 게시한다. `FEEDBACK_PAGINATION_INCOMPLETE` 뒤에는 `getCompleteCollectionQueryOptions`가 focus/reconnect/remount 자동 순회를 중단하고 화면의 명시적 새로고침만 새 순회를 시작한다. Network/5xx처럼 manual-only code가 아닌 오류는 정상 remount 복구를 유지한다.

Admin의 선택 Simulation/Job 초기 snapshot은 resource별 Query가 읽고, 이후 active 또는 초기 상태의 선택 Simulation은 `useAdminSimulationEvents`가 10초 서버 producer 주기의 event WebSocket으로 exact detail/Job cache를 갱신한다. Status filter가 적용될 수 있는 Simulation summary 목록은 직접 덮지 않고 실제 title/status 전이에 한 번 invalidate한다. 선택 Job 상태가 reconnect `snapshot`을 포함한 이전 cache와 달라지면 persisted events Query를 한 번 invalidate하고, 새 `resultReadyJobIds` 중 아직 materialize되지 않은 Job이 있으면 Result 목록을 한 번 invalidate한다. 수동 refresh와 visible/focus는 Job 목록 `sync=true`, 선택 Job detail/events `sync=false`를 single-flight로 한 번 읽는다. Simulation/Job 선택 변경, terminal snapshot과 unmount는 구독을 정리하며 transport 상태와 오류는 domain status와 분리한다.

Admin terminal Result materialization은 `useAdminResultMaterializationRecovery`가 Job snapshot별 async run으로 소유한다. 각 run은 최초 ordered convergence를 실행하고 Result가 아직 없으면 3초부터 최대 30초의 abort 가능한 delay와 fresh Result 목록 read를 순서대로 await한다. 최대 8회 또는 180초 상한은 유지하며 같은 Job snapshot의 run은 하나만 존재한다. Simulation/tab 변경과 unmount는 delay와 진행 중 HTTP request에 같은 `AbortSignal`을 전달해 이전 generation을 폐기한다. 상한 종료 snapshot은 완료로 기록하지 않으므로 이후 fresh Job snapshot이 새 bounded run을 열 수 있다.

Admin Simulation input preview는 `{ requestId, simulationId }`를 exact operation identity로 사용한다. 선택 simulation이 바뀌거나 page가 unmount되면 ownership을 무효화하고, success/error callback은 현재 operation과 선택이 모두 일치할 때만 preview state를 갱신한다.

## Draft와 browser persistence lifecycle

### 수동 파라미터 최초 입력값

Desktop·Mobile의 새 수동 초안은 현재 dictionary의 `requestPayload.parameters`를,
template 선택 초안은 현재 template 상세의 `requestPayload.parameters`를 그대로 복사한다.
프런트엔드는 `PH2`, `TEMGRADX`, 출력 주기 등의 값을 별도로 채우거나 서버의 literal을
덮어쓰지 않는다. 2026-10-26 로컬 `alsi_dendritic` 예시는 502개 identity와 nullable
`parameterLabel`을 가지지만 항목 수와 version은 고정하지 않고 대상 API의 live 응답을 따른다.
호환 draft와 저장된 서버값 복원, 파일·과거 실험 가져오기, 명시적인 빈 파라미터 생성은
각 source의 값을 보존한다. 사용자가 수정하거나 비운 값은 그대로 저장/미리보기 요청에
전달하며 `null`의 case 기본값 사용 의미도 유지한다. storage migration은 추가하지 않는다.

### `pfm-draft-store-v1` (`sessionStorage`, version 9)

- chat input: session ID별 저장, 새 session은 `__new-chat-session__`
- recent simulation file: `POST /simulation-input-previews`가 렌더링한
  `AA_PFM_input.TXT` generated input 또는 result excerpt
- recent content: 길이 1 MiB 이하만 원문 저장, 초과하면 metadata/길이만 저장
- uncertain Job submission: simulation ID와 요청 전 known Job IDs
- TTL: chat input/recent file만 12시간; 불확실 Job marker는 시간으로 결과를 확정하지 않고 reconciliation/사용자 확인/reset에서 제거
- persisted payload는 `ownerUserId`에 귀속된다. 인증 bootstrap에서 owner가 바뀌면 모든 draft/marker를 비우며, owner가 없던 version 7 이하 payload는 migration에서 폐기한다. Version 8 payload는 chat/recent file/uncertain Job 상태를 보존하고 legacy visualization marker만 제거해 version 9로 올린다.

Direct VTK viewer는 server visualization ID, session, readiness 또는 export Job reference를 저장하지 않는다. Result metadata와 VTK content cache는 아래 VTK cache lifecycle만 따른다.

수동 parameter의 `inputFileContent`는 저장된 canonical snapshot과 현재 TDB에서
렌더링한 transient `AA_PFM_input.TXT` 원문이다. 편집 또는 TDB 변경 시 즉시
무효화하고 POST renderer 성공 후 교체한다. 이 값은 Simulation/Job entity가 아니며,
renderer 요청은 Job, staging directory 또는 server file lifecycle을 만들지 않는다.
저장된 parameter의 `LATENT_HEAR_FACTOR`가 non-null이면 현재 Lab reader가 무시하므로
자동 미리보기와 실행 전 재검증은 renderer 호출을 중단하고 `LATENT_HEAT_FACTOR` 확인을 안내한다.
두 identity의 literal을 자동으로 옮기지 않으며 `null`의 템플릿 기본값 유지 의미도 보존한다.
AI chat 응답이 canonical draft를 갱신한 경우 `Simulation2Page`의 transient preview
refresh key를 증가시켜 최신 Simulation 상세 반영과 함께 renderer를 다시 호출한다.
Simulation WebSocket이 chat 완료보다 먼저 도착해 workflow snapshot이 이미 갱신되었어도,
완료 시점에는 editor에 마지막으로 반영한 canonical 값과도 비교한다. 실제 저장값이 바뀌면
이전 편집 draft를 정리하고 최신 값을 표시하며, 조회 전용 채팅과 runtime 이름/label 보강만으로는
미저장 편집을 지우지 않는다. 검증 범위는 [LLM 파라미터 표시](llm-parameter-reconciliation.md)를 따른다.
`InputFilePreviewDialog`의 open 여부는 browser storage나 workflow state에 저장하지 않는
local UI state다. Dialog는 Profile과 동일한 `inputFileContent`를 읽으며 별도 preview
요청을 만들지 않고, 편집·재렌더링으로 원문이 `null`이 되면 open 상태도 즉시 닫는다.

Parameter 저장은 render state와 독립적인 transient operation token을 소유하며 current token이 있는 동안 중복 저장을 허용하지 않는다. `useHistoricalJobInputSelection`의 open generation은 목록·선택·미리보기·import 전체를 함께 소유하고 import operation은 별도 single-flight token을 사용한다. 대화상자 close·재조회 후의 stale completion과 대체된 operation의 completion은 current draft나 오류 상태를 갱신하지 않는다.

`useParameterSectionNavigation`의 `activeSectionId`는 browser storage나 parameter view model에
저장하지 않는 local UI state다. 값은 `profile`, `input-setup`, 현재 동적 12-category Map의
category ID 또는 `uncategorized`이며, 초기 진입과 선택 section 제거 시 `profile`로 보정한다.
이 상태의 변경은 canonical parameter 값, draft와 API 요청을 변경하지 않는다.
Desktop category tablist는 본문 왼쪽의 vertical rail이며 높이가 부족하면 rail 내부만 scroll한다.
좁은 Mobile은 같은 순서와 선택 상태를 section selector로 표시한다.
Mobile Profile은 중복 제목·설명 header를 생략하고 Markdown 복사를 형식 탭 옆 아이콘으로
배치한다. AA_Input 도구도 아이콘으로 표시하며 읽기 전용 안내는 접근성 텍스트로 유지한다.
세로·가로 모드 모두 미리보기 본문은 기존 Parameters scroll 영역을 사용한다.
Toggle 종속 field visibility는 별도 저장 state가 아니라 현재 canonical parameter 값과
선택 case 기본값에서 매 render 파생한다. `ON|OFF`와 확인된 출력 switch의 `1|0` literal을
각각 유지하며 비활성 상태에서도 숨긴 field의 값과 identity는 form state에 보존한다.
Backend validation 대상 field는 숨기지 않는다.

### `pfm-parameter-draft-store-v1` (`sessionStorage`, version 7)

새 수동 dictionary/template draft는 위 서버 제공 최초 입력값을 복사한 편집 모델을 저장한다.
호환되는 기존 draft는 `null`을 포함한 사용자 값을 그대로 복원하며 초기값으로 덮어쓰지 않는다.
Phase 목록 변경은 입력값을 반영하고 `NPHAT`를 동기화한다.
NG/CYCLE의 표시 행 수는 `NPHAT`에서 파생하므로 별도로
저장하지 않는다. 상 감소로 숨긴 행도 canonical 값은 유지하고 상 증가 시 다시 표시한다.

- simulation ID별 `EditableSimulationParameters`
- 선택적 `appliedChatMessageId`는 편집 시작 시 관측한 마지막 성공 적용 assistant ID다. `null`은 적용 이력이 없는 것을 확인한 상태, 누락은 이전 버전/알 수 없는 baseline이다. 같은 ID로 재접속하면 후속 수동 편집을 유지하고, 새 성공 영수증이면 offline 동안 남은 편집 draft를 정리한다. 이전 marker 없는 draft는 임의로 삭제하지 않는다. 기존 version 7/owner/sessionStorage 경계를 유지한다.
- 새 manual simulation key: `__new-manual-simulation__`
- TTL: 12시간
- temporary key의 draft를 생성된 simulation ID로 이동 가능
- persisted payload는 `ownerUserId`에 귀속된다. owner가 바뀌면 draft를 비우며 owner가 없던 version 6 이하 payload는 migration에서 폐기한다.
- `AA_PFM_input.txt`를 불러온 경우 원본 content는 저장하지 않고, API가 변환한 current
  dictionary `inputName`, required exact `actualInputName`, nullable `parameterLabel`/`value`를
  직접 보존한다. Selected template 또는 live dictionary는 version·순서·canonical/runtime
  identity 대조에만 사용하고 runtime 철자를 재생성하지 않는다.
- 파일명, 미매핑 입력명과 import 성공/오류 상태는 현재 화면의 transient view state이며 저장하지 않음

### VTK cache

- pane별 현재 timestep은 `Simulation2Page`가 소유하며, 동일 result viewer가 재마운트되면 저장된 값을 초기 선택으로 복원한다.
- Desktop timeline의 전체 길이는 캐시 완료 개수가 아니라 authoritative catalog의 최대 timestep을 `max`로 사용한다. 위 slider는 그 전체 범위에 catalog index를 정규화해 실제 label 값 차이와 무관하게 모든 timestep 눈금을 동일 간격으로 놓는다. 아래 slider는 content manifest의 실제 `physical_time` 최솟값~최댓값을 좌표로 사용해 시간 차이에 비례한 간격으로 눈금과 핸들을 놓는다. 아직 memory/IndexedDB에 없는 timestep을 선택해도 current priority로 즉시 요청한다.
- Renderer shadow pass와 Main·Ground Plane·profile actor lighting을 끄되 ambient/diffuse는 vtk.js 기본값을 유지한다. WebGPU adapter는 lighting이 꺼진 actor의 `normalMC`를 pipeline hash 전에 제거해 flat scalar-color shader를 선택하므로 카메라나 표면 방향에 따른 광원 명암이 생기지 않는다. WebGPU 공용 render pass의 non-zero light buffer 계약을 위해 automatic headlight는 유지하되 unlit actor에는 관여하지 않으며, renderer light를 0개로 만들지 않는다. Scalar bar layout은 실제 CSS viewport 폭을 72~112px로 제한하고 axis/tick font는 `devicePixelRatio × renderResolutionScale`을 반영한 framebuffer pixel 크기로 계산한다.
- VTK scene은 scene 객체별 `ready`와 `disposed` 상태를 가지며 React 준비 상태도 boolean이 아니라 ready scene 객체 identity를 저장한다. 따라서 이전 scene의 `false`와 새 scene의 `true`가 한 batch에서 상쇄되지 않고 scene 교체마다 actor·컬러바 effect가 다시 실행된다. Backend 교체·viewer unmount cleanup은 현재 scene ref를 먼저 해제하고 `disposed`로 전환한 뒤 vtk.js 객체를 삭제한다. Layout/passive effect와 지연된 resize·camera callback은 ready scene identity, ref 동일성, scene 상태, vtk.js `isDeleted()`를 모두 확인한 활성 scene에만 접근하며 stale scene의 render 결과는 화면 상태나 playback 완료 상태로 게시하지 않는다.
- field 변경과 event-driven metadata refresh 중에도 현재 값이 catalog에 있으면 유지하고, 새 result이거나 값이 유효하지 않을 때만 첫 timestep을 선택한다.
- 선택 timestep content가 `loading`이면 viewer overlay도 로딩 상태다. Entry가 `ready`여도 `renderedTimestep`이 현재 선택과 다르면 cache hit 여부와 무관하게 렌더링 상태로 파생한다. Field·geometry·backend·Result 변경의 stale actor 정리는 먼저 선언된 `useLayoutEffect`에서 실행하고, 준비된 model·PolyData 생성과 vtk.js canvas render는 뒤의 `useLayoutEffect`에서 browser paint 전에 실행한다. 따라서 새 frame을 붙인 뒤 passive stale effect가 actor를 다시 떼는 순서 역전을 만들지 않으며, render 성공 뒤에만 `renderedModel`과 `renderedTimestep`을 함께 갱신해 ready 상태로 전환한다.
- Desktop의 두 slider는 같은 current timestep state를 사용하므로 어느 축에서 이동해도 두 핸들이 동시에 갱신된다. 위 slider drag는 가장 가까운 catalog index를, 아래 slider drag는 가장 가까운 실제 물리시간 entry를 debounce 없이 즉시 current selection으로 반영한다. 물리시간 manifest catalog는 단일 low-priority worker로 수집하며 첫 오류에서 해당 pass를 중단하고 전체 범위가 확정되기 전에는 아래 slider를 loading/disabled 상태로 둔다. `physical_time`이 없는 timestep에서는 하단 핸들을 임의 보간하지 않는다. Mobile presentation에서는 두 slider와 물리시간 catalog 조회를 모두 실행하지 않는다. 일반 timestep 이동에는 frame 대기를 추가하지 않되, 최초 WebGPU 데이터 pipeline만 다음 browser paint 직전 활성 scene을 확인하고 한 번 더 render해 초기 검정 frame을 사용자 상호작용 없이 확정한다. Shared request queue는 최대 2개 content를 병렬 로딩하고 최대 4개를 대기시키며 current 요청을 우선하되 진행 중 요청은 강제 선점 취소하지 않고, viewer는 기본 24개 이웃 raw content와 최근 32개 parsed model을 재사용한다.
- 분석은 `useAnalysisWorkspace`의 독립 인스턴스 배열과 id별 결과로 관리한다. `focusedId`는 캔버스 입력 대상을 구별할 뿐 다른 결과를 교체하지 않는다. 타입·설정·결과/source 계약, Result/timestep 변경과 Worker 무효화는 [분석 workspace](analysis-workspace.md)를 따른다. 바로가기 펼침 상태는 기존 browser-local disclosure로 유지한다.
- 활성 색상표(`activeLookupTableRef`)는 VTK scene 수명을 따른다. `manual` ↔ `auto-current`/`cached-global`, 컬러맵·timestep 변경에서는 같은 객체의 stop과 범위만 갱신한다. Scalar가 없는 frame도 객체를 삭제하지 않으며, scene 종료 때 렌더러와 mapper를 정리한 뒤 삭제해 컬러바 내부 mapper의 지연 참조를 보존한다.
- 분석 도구 도움말의 open 여부와 viewport-clamped 위치는 `VtkToolHelpPreview`의 일시적 component state다. 현재 활성 도구에서 파생한 localized content를 도움말 icon hover/focus 동안 document 또는 현재 fullscreen root portal에 표시하며 sidebar scroll/overflow 경계와 분리한다. Scroll·resize·fullscreen 변경 시 trigger bounds에서 위치를 다시 계산하고 Dialog, backdrop, focus trap 또는 영속 상태는 만들지 않는다.
- 분석 그래프 확대 여부·portal host·PNG 생성/실패 상태는 `AnalysisChartFrame`의 비영속 component state다. 확대 그래프는 원래 그래프와 같은 현재 props와 hover 상태를 사용하고 별도 분석 데이터나 VTK scene을 소유하지 않는다. PNG 생성은 첫 비동기 작업 전에 ref 잠금으로 중복 실행을 차단하고 성공/실패 후 해제한다. 생성용 SVG object URL은 변환 종료 시, 다운로드용 PNG object URL은 다운로드 시작 후 정리한다. Browser storage와 서버 상태에는 기록하지 않는다.
- Probe hover의 최근접 point ID와 pointer-inside 여부는 비영속 미리보기 상태이며 sidebar의 확정 `selectedPointId`와 분리한다. Mouse move는 animation frame당 한 번 미리보기만 교체하고, Probe 활성 상태의 click만 `selectedPointId`를 변경한다. Pointer leave·camera 조작·도구 또는 model 전환은 미리보기 상태만 비우며 확정 결과는 timestep·field가 바뀔 때까지 유지한다.
- content 캐싱은 shared priority queue에서 최대 2개를 병렬 처리하고 대기는 최대 4개다. 현재 화면 요청, 일반 demand, window prefetch, 이웃 background 순으로 선택하고 같은 priority는 FIFO로 처리한다. 사용자가 새 timestep을 선택하면 해당 current 대기 요청을 최상위로 승격하되 실행 중 요청을 우선순위만으로 중단하지 않는다. 현재 catalog index와 주변 24개 window를 먼저 버퍼링하며, current가 ready가 된 뒤에는 설정 strategy 순서로 전체 catalog를 자동 영속 캐싱한다. 선택이 바뀌면 새 current 기준으로 요청 우선순위를 다시 계산한다. 현재 Result/field에서 memory 또는 영속 cache hit가 확인되거나 prefetch가 완료된 timestep은 별도 완료 Set에 기록하고 catalog가 늘어나면 전체 개수만 증가시키며, 이 완료 개수와 현재 catalog 개수를 하단 상태줄에 `n/k` 숫자로 표시한다. 같은 위치에는 현재 보고 있는 Result의 짧은 식별자를 표시한다. 전체 IndexedDB 사용 byte와 browser 적용 최대 byte는 별도 progress로 표시하며 adapter 초기화 전에는 `확인 중`, unavailable이면 `사용 불가`로 표시한다. Result/field identity가 바뀌면 timestep 완료 Set만 초기화하고 IndexedDB 사용량은 전체 영속 cache 범위를 계속 나타낸다.
- 시간 분석은 Result의 실제 timestep catalog에서 사용자가 선택한 시작·종료 범위를 양끝 포함으로 검증한다. 그래프 간격 `N`은 시작점부터 catalog 순서상 N번째 sample마다 선택하며 `1`은 모든 timestep을 뜻한다. 간격이 종료점에 정확히 닿지 않아도 종료 timestep은 포함한다. 적용된 sample은 시간 분석 panel이 활성화된 동안 `useVtkAnalysisTimestepContents`가 오름차순으로 `demand` 요청하고 custom field 참조 field도 같은 timestep 단위로 함께 읽는다. 요청 결과는 shared request cache의 동일 byte-LRU와 IndexedDB 정책을 따르며 forward playback window state에는 포함하지 않는다. Hook은 각 content를 계산 직후 point count·평균·phase 후보 여부의 경량 sample로 변환하고 raw payload/model 참조는 자체 state에 보존하지 않는다. 현재 화면 요청이 분석 요청을 선점하면 선택 범위를 바꾸지 않고 중단된 sample을 다시 queue에 넣는다. 분석 panel 전환·범위/identity 변경·unmount에서는 consumer signal만 abort하고, 이미 완료되어 공유 cache에 들어간 content는 기존 LRU 정책에 맡긴다. Mass check 기준값은 전체 catalog 최초값이 아니라 적용 범위의 첫 sample이며 Phase fraction·Mass CSV는 범위 로드가 끝난 뒤 활성화한다. 이 그래프 간격은 분석 입력에만 속하며 일반 viewer timestep 이동 간격을 복원하지 않는다.
- owning Job이 `submitted|pending|running`이면 Result `outputs` WebSocket을 구독하고 event마다 metadata를 fresh read한다. Terminal/active viewer의 최초 mount와 visible focus, 사용자의 새로고침도 HTTP fresh read를 한 번 수행한다.
- preference key: `pfm.vtk.cache-preferences.v2`
- legacy key `v1`을 읽어 `previousSteps`/`nextSteps`를 multiplier로 변환
- multiplier: 정수 0~100, 기본 24
- window capacity: `multiplier + 1`
- request payload cache: memory hot set은 250 MiB에서 LRU cleanup을 시작해 200 MiB까지 축소한다. IndexedDB 영속 캐시는 사용자 설정 `1|2|4|8 GiB`와 browser origin 가용 quota 중 작은 값을 사용한다. 새 entry는 identity로 저장하고 기존 gzip-json entry는 해제해 읽는다. 서버 전송 gzip 선택과 cache identity는 독립적이며 설정 변경으로 cache를 지우지 않는다. [gzip 전송·캐시 호환](visualization-transfer.md)을 따른다.
- viewer cache entry와 retry identity는 `resultId + field + timestep`을 exact identity로 사용하고, 공유 content request는 여기에 `includePieces`를 포함한다. 현재 identity가 바뀌거나 viewer가 unmount되면 epoch/abort로 늦은 응답의 state/cache 재진입을 막는다.
- failed current timestep은 이전 정상 frame을 유지하며 현재 exact entry만 `error`로 기록하고, retry도 그 entry만 다시 요청한다.
- ElectricPotential 파생 분석은 cache lookup 시작 전에 source identity의 single-flight operation을 확보한다. Cache hit는 새 POST 없이 활성화하고, cache miss만 lifecycle을 시작한다. `queued|running`은 선택한 실제 output timestep의 Result `derived_outputs` WebSocket으로 terminal 상태를 기다리며 current operation과 일치하는 completion만 pane state에 반영한다.

- Scalar bar text settings는 field name/value별 CSS font size와 nullable 사용자 색상을 소유하는 비영속 local view state다. `null` 색상은 viewer 배경에 따른 자동 대비를 뜻한다. VTK axis/tick font는 이 CSS 크기에 `devicePixelRatio × renderResolutionScale`을 반영해 framebuffer pixel 크기로 계산한다. 컬러바 설정 panel의 open 여부는 `VtkScalarBarSettingsPanel` instance의 비영속 UI state이며 server/viewer 계산 state와 분리된다.
- Profile의 확정된 `lineStartPointId`/`lineEndPointId`와 pointer 후보는 `VtkResultViewer`의 비영속 local view state다. Desktop pointer 후보는 rendered model identity와 함께 ref에 보관하고 animation frame당 한 번만 갱신하며, 키 입력 시 `pendingProfilePointerRef`가 남아 있으면 예약 frame을 취소하고 최신 위치를 동기 계산한다. Profile 활성화 시 idle callback을 지원하는 browser는 충분한 유휴 시간에 현재 model의 typed-array axis 또는 spatial lookup cache를 준비하고, model identity가 바뀌면 해당 예약 작업을 취소한다. Lookup cache는 최근 model 3개만 보유한다. Camera drag 동안에는 후보를 유지하지 않고 pointer up 뒤 새 view에서 다시 생성하며 wheel zoom도 후보를 폐기한 뒤 현재 좌표를 다시 투영한다. `awaiting-start|awaiting-end|complete` 단계와 `hidden|preview|final` line 상태를 구분하며 완료 단계에서는 `1`만 상태를 다시 `awaiting-end`로 전환한다. Preview coordinate는 VTK actor 표시에만 사용하고 profile sample·graph·CSV는 확정된 서로 다른 두 point ID만 사용한다. Field/timestep/model 변경, Profile 이탈과 unmount에서는 예약 frame과 pointer 후보를 정리하며 Mobile은 keyboard/hover state를 만들지 않는다. Touch/pen 포인터는 viewport 폭과 무관하게 기존 mouse hover state를 정리한 뒤 순차 tap 경로를 사용한다.

## Validation 책임

Probe의 optional `phaseFractions`는 Worker 결과에 속하며 browser storage에 저장하지 않는다. source 상태는 `ready|loading|error|unavailable`이고 계산 결과에는 `missing-array|incompatible-grid|invalid-value`가 추가된다. `value=null`은 조회/검증 실패를 뜻하며 실제 분율 0과 구분한다. source가 바뀌면 Probe cache revision을 변경하고 model·signature·source identity가 일치하는 결과만 게시한다. 현재 운영 viewer의 source는 비어 있으며 실제 배열/상 매핑 연결은 [분석 workspace](analysis-workspace.md)의 확인 대기 사항이다.

| Validation | 책임 위치 |
| --- | --- |
| HTTP shape와 upstream auth/permission | PFM API server |
| DTO path/query/body serialization | `lib/api/*` |
| 공통 error/422 normalization | `lib/apiClient.ts` |
| Job 422 parameter/body 복구 분류 | `lib/api/errors.ts` + `Simulation2Page` workflow |
| manual parameter 저장 동시성/충돌 | feature save single-flight + backend canonical/snapshot `409`; Job status는 잠금 조건이 아님 |
| Job terminal 상태 역행 차단 | `workflowMappers.ts`, monitor hook |
| WebSocket/HTTP refresh identity와 generation | `resourceEvents.ts`, `jobMonitor.ts` + feature hook |
| phase request/TDB consistency | Python `phase_equilibrium.py` |
| route visibility | auth/permission guard |
| form required field/focus | 해당 form component |

## 문서 갱신 조건

### 시뮬레이션 UI Preferences

`UIPreferencesProvider`가 version 9 `pfm-workbench-settings-v1`의 단일 snapshot을 소유한다.
설정 Context·DOM token·모션·툴팁·알림·디버그 표시는 `/simulation2`에서만 적용한다. 이탈 시 DOM 변경을 복원하고 optional 소비자에게 기본값을 제공하며 저장값은 유지한다. 언어는 IDE의 `pfm-simulation-language`와 공개 페이지의 `app-language`를 분리한다.
모든 field의 enum·기본값·validation·Auto 계산은 [UI Preferences](ui-preferences.md)를 따른다.
`isReady=false`인 hydration 이전은 기본값을 사용하고 복구 후 token을 적용한다. 설정 변경은
현재 snapshot과 같은 key에 반영하며 storage 거부 시 메모리 값을 유지한다. 다른 탭의 동일 key
변경은 storage event로 복구한다. Theme OS 변화와 viewport 변화는 비영속 환경 상태다.
테마 기본값과 초기화 값은 `light`다. 저장된 `system`/`dark`는 Desktop과 Mobile 모두 `/simulation2`
IDE에서만 표시하고 나머지 경로는 라이트를 강제한다. 경로 이동은 저장된 IDE 테마를 변경하지 않는다.
검색어, 선택한 설정 카테고리, Mobile 목록/상세 위치, 숫자 입력 중간값과 import 오류는 form instance에만 존재한다.
Import는 전체 검증 후 UI와 shortcut을 한 번에 교체하고 기존 언어 setter를 호출한다.
UI reset은 UI/shortcut/언어만 기본값으로 되돌리고 VTK option, 인증, draft, resource와 cache를 보존한다.

새 status/role/enum 값, transition, persisted key/version/TTL, retry 또는 terminal 판정이 바뀌면 이 문서와 관련 [기능 흐름](flow.md), [저장소 문서](../database/schema.md)를 함께 갱신한다.

## 채팅 이미지 수명 (2026-09-10)

서버 message의 `images` (이전 응답 생략은 빈 배열로 정규화) metadata는 HTTP/WS authoritative state이며 Blob은 로그인 세션 범위의 메모리·IndexedDB 캐시다. UI는 `idle`(화면 밖), `loading`(원본 읽기), `ready`(원본 표시), `error`(조회 실패/권한 폐기)를 구분한다. 확대 Dialog가 열려 있으면 원본 참조를 유지하고 그렇지 않으면 viewport를 벗어날 때 참조를 반환한다. 소비자 없는 미완료 요청은 중단하고 완성된 원본은 시간 만료 없이 유지한다. 메모리 용량 64 MiB/16항목은 미완료 예약도 포함한다. `invalidateAuthRefreshSession`은 auth epoch 변경으로 이미지 요청·object URL 및 영속 저장 세션을 폐기하며 정상 access-token 갱신은 epoch를 바꾸지 않는다. 채팅 삭제 성공은 해당 채팅의 원본을 삭제한다. 새로고침 복원과 저장소 실패 동작은 [캐시 계약](chat-image-cache.md)을 따른다.

표시 중인 채팅 원본은 60초마다 인증 HEAD 요청으로 접근 권한과 메타데이터를 다시 확인한다. 유휴 캐시 재사용과 백그라운드 탭 복귀 시에도 만료된 권한을 확인한다. HEAD는 이미지 바이트를 재전송하지 않으며 실패 시 Blob URL과 표시 참조를 폐기한다.

## 다운로드 상태 (2026-09-12)

Integrated 그래프는 다운로드 dialog와 독립적인 비영속 상태를 가진다. `idle`, `loadingCatalog`, `ready`, `loadingData`, `plotting`, `shown`, `error`, `cancelled`를 사용하며 [각 상태의 의미와 복구](integrated-data-charts.md#상태와-복구)를 따른다. `loadingData`는 단일 timestep별 CSV를 같은 snapshot에서 누적하는 동안 유지한다. X 선택은 가상 `'timestep'` 또는 실제 CSV 열 index이며 기본값은 가상 축이다. 범위 변경은 이전 그래프와 열 선택 UI를 지우되 완료 Worker 데이터는 캐시에 보관한다. 축 변경은 Worker 수치 데이터와 record별 timestep metadata를 다시 사용한다. Snapshot 만료/변경 오류는 부분 데이터와 캐시를 폐기하고 목록 재확인 후 사용자 재요청을 기다린다.

`IntegratedChartCache`는 현재 Job·owner·인증 세션에 귀속된 완료 범위를 snapshotId·양 경계로 구별한다. 최대 3개 범위/합산 64 MiB 수신 bytes/2,000,000 cell을 LRU로 보관한다. 창을 닫아도 유지하며 재열기는 마지막 범위·축·그래프를 네트워크와 재파싱 없이 복원한다. 완료 데이터는 서버 TTL 이후에도 과거 값으로 재사용하고 최신 데이터는 목록 새로고침으로 요청한다. 명시적 새로고침, Job/owner/인증 세션 변경, unmount에서 전부 해제한다. 실패·취소된 부분 데이터는 보관하지 않으며 IndexedDB/localStorage 영속 상태는 추가하지 않는다. [캐시 수명과 예산](integrated-data-charts.md#완료-범위-메모리-캐시).

Workbench 그래프의 ownerKey는 선택 Job ID다. `VisualizationContextPanel`이 Result 유무와 관계없이 같은 그래프 컴포넌트를 유지하므로 기본 그리드→실제 파일 렌더, 첫 Result 도착·갱신, 필드·선택 pane 전환은 상태 초기화 조건이 아니다. 이 전환 중에도 `loadingCatalog`, `loadingData`, `plotting`, `shown`과 완료 캐시를 유지한다. Job 변경·선택 해제 및 인증 세션 변경은 기존 요청을 취소하고 늦은 완료를 폐기한다.

`useIntegratedChartViewport`는 각 축의 `scale`(0.5~1000)과 `center`(원래 축 범위의 정규화 좌표 0~1)를 비영속 UI 상태로 소유한다. 초기값은 양 축 scale=1, center=0.5다. 슬라이더는 해당 축 배율만, 확대/축소는 양 축 배율을 바꾼다. 일반 휠은 Y축, Shift+휠은 X축 중심을 바꾼다. Space+드래그/터치 드래그는 두 축 중심을 한 번에 갱신한다. 원본/확대창에서 상태를 공유하고 새 그래프 모델 또는 보기 초기화에서 기본값으로 돌아간다. CSV/Worker 원본·다운로드 범위·VTK timestep 상태는 변경하지 않는다.

`useIntegratedPlotNavigation`은 SVG별 Space 눌림·드래그 활성 상태, pointer ID·직전 포인터 좌표를 보유한다. 드래그는 Space+왼쪽 pointerdown 또는 primary touch에서 시작한다. 키 해제·pointerup/cancel/lost capture·포커스 이탈·페이지 숨김·unmount에서 종료하고 capture와 listener를 정리한다. 입력 컨트롤의 Space 기본 동작과 숨겨진 원본 plot의 키 경계를 보존한다.

`IntegratedChartPlot`은 현재 표시 모델 참조와 hover 결과를 일시 상태로 보유한다. 결과는 계열·좌표·원본/보간 구분·양 끝 record이며 원본 CSV record와 섞지 않는다. 모델 참조가 바뀌면 이전 결과를 즉시 숨긴다. 포인터 이탈/빈 영역·blur에서 해제하고 Space/드래그 중에는 표시하지 않는다. 터치 탭의 값은 pointerleave 이후에도 유지하며 다음 드래그에서 폐기한다. 확대창은 자체 hover 상태를 가지되 같은 viewport 데이터에서 계산한다.

`useSidebarDownload`는 비영속 owner별 state를 가진다. `idle` 초기/파일 미선택, `loading` 목록 준비, `ready` 범위 선택, `downloading` 선택 파일의 순차 수신/계산/ZIP 생성, `saved` 완성 Blob의 브라우저 저장 시작, `error` 실패, `cancelled` 명시적 취소다. 목록/snapshot은 server state이며 `selectedIds`, `rangeKey`별 from/to와 진행 문구는 UI state다. 같은 rangeKey만 목록과 범위를 공유한다. 전체 선택/해제와 개별 체크는 진행 중인 목록 조회를 교체하며 늦은 응답은 폐기한다. 파일 생성 중에는 선택 변경을 막는다. 설정은 창을 열 때 고정한다. Snapshot 만료/변경은 해당 목록만 갱신한 뒤 ready로 돌아가며 파일 선택과 유효한 경계를 유지하고 자동 저장하지 않는다. 일괄 다운로드는 모든 파일이 완료되기 전에는 저장하지 않는다. Cursor 복구는 동일 ID로 최대 한 번이다. Owner/pane/field 전환과 인증 epoch 변경은 요청·Worker·목록을 폐기하고 늦은 응답을 무시한다. 영속 token/cursor 저장이나 새 DB state는 없다.

## 마지막 표시 이미지 저장 상태

프레임이 실제 보인 후에만 저장 후보를 만든다. 후보는 resultId·fieldName·timestep·viewedAt·PNG를 함께
보관한다. 600ms 동안 새 후보가 오면 마지막 후보만 유지한다. 뷰어 종료 시 완료된 후보를 전송한다.
인증 변경은 대기 후보를 폐기하고 진행 중 업로드를 취소한다. 오래된 비동기 캡처는 generation 검사로
제외한다. 업로드 실패는 실제 뷰어를 막지 않으며 다음 표시에서 다시 저장을 시도한다.

게시글별 댓글은 `FeedbackComments.tsx` / `useFeedbackComments.ts`가 공용 댓글과 분리된 계정·form·row query 및 페이지/편집 상태를 소유한다. 게시글 전환 시 local 상태를 초기화하고 scope가 다른 응답·변경을 거부한다. 자세한 경로와 오류 동작은 [게시글별 댓글](research-feedback-board.md#게시글별-댓글)을 따른다.

## 시각화 요청 조절과 다운로드 오류 처리 (2026-09-19)

PC·모바일 공통 manifest 공유·동시성·대기열·재시도 예산, CSV snapshot 복구와 검증 한계는 [요청 조절 명세](visualization-resilience.md)를 따른다. `lib/api/visualizationManifestRequests.ts`가 탭 단위 manifest 요청과 세션별 구독을 소유하고 기존 UI hook은 선택과 표시 상태를 소유한다.


## 시각화 증분 갱신 적용 (2026-09-20)

시간 store는 인증 epoch·Result·field로 분리하며 비활성 store 8개를 보존한다. field generation과 pending 재검증 pass로 늦은 응답을 제어한다. 자동 content 시도 이력은 XML 캐시 eviction과 분리한다. 권한 오류는 새 인증 epoch까지 모든 자동 field를 중지한다.

기존 전체 catalog 자동 캐싱·24개 선행 로딩 설명은 현재 기준 최대 4개 이웃 정책으로 대체한다. 24개 window는 보존 범위다. 상세 계약 한계와 검증은 [구현 결과](visualization-incremental-update-plan.md#구현-결과-2026-09-20)를 따른다.

## 부분 timestep 발견과 준비 오류 (2026-09-21)

`catalogReady=false`에서도 확인된 초기 timestep 또는 files page에서 발견된 실제 label의 current content는 `loading→ready`로 전이할 수 있다. Count만으로 label을 합성하지 않는다. 부분 발견은 완성 catalog 삭제 판정이나 시간축/background pass를 활성화하지 않는다. 후속 page 실패는 metadataError를 표시하고 선택·ready content를 유지한다. Fields/detail 준비가 failed여도 이미 확인된 field가 있으면 visualizationStatus는 active로 남는다. 같은 Result의 재확인은 pane별 timestep·field·파생 선택을 초기화하지 않는다. Jobs/results 실패도 기존 성공 snapshot과 결과 가용성을 보존하며 다른 Simulation에는 전달하지 않는다. [상세와 검증](visualization-early-load.md).


## 실험 간 비교 (2026-10-18)

비교 목록·선택·보고서는 창 수명 동안 메모리에만 존재한다. 선택/인증 변경·취소·닫기는 이전 요청을 취소하고 늦은 응답을 폐기한다. 기존 뷰어와 파라미터 상태를 변경하지 않는다. [상세 명세](experiment-comparison.md).


## 작업 상태 저장·복원

서버 저장 상태: empty/current/stale/unavailable. UI pending restore는 현재 세션·실험의 기존 복원이 끝난 뒤 한 번 적용한다. current 보고서도 선택 변경 시 숨긴다. revision conflict는 명시 재조회하며 자동 덮어쓰기하지 않는다.

분석 근거 패널은 `useAnalysisEvidence`의 세션·인증 epoch 범위 읽기 상태다. localStorage에 저장하지 않으며 파라미터 편집기와 독립적으로 닫고 복원한다. 명시 근거 이동은 saved workspace 자동 선택을 해제하고 렌더 완료 원본을 검증한다. [상세](analysis-evidence.md).

### 업로드 결과 상태 (2026-10-20)

JobStatus에 `imported`를 추가한다. 외부 원본을 저장한 terminal 상태로, `completed` 솔버 실행과 구분한다. Job/Result DTO의 선택적 `sourceType`은 `simulation | uploaded`다. 시작·종료 실행 시각과 파라미터 snapshot은 업로드에서 null이다. LocalVtkUpload는 로컬 선택 상태를 유지하고 useResultImport가 saving/error/saved 및 동일 선택의 importId를 관리한다. 인증 세대·선택·세션이 변경되면 진행 응답을 폐기한다.

카메라·줌과 이름 있는 최대20개 결과 보기 저장은 [저장한 보기 계약](viewer-snapshots.md)을 따른다. 기존 마지막 작업 저장은 유지하고, 원본 hash·선택·소유권을 검증한 뒤 동일 source의 카메라를 복원한다. `state/useViewerSnapshots.ts`가 CAS·인증 세대·실패 보존을, `ViewerSnapshotsDialog.tsx`가 PC·모바일 UI를 소유한다.

### 실행 준비

Workflow에는 서버 `executionPreparation`을 optional로 보존하며 모든 authoritative
SimulationDetail 갱신에서 함께 교체한다. `not_required`는 기존 경로,
`unprepared`는 준비 기록 없음, `prepared`는 현재 입력에 결합된 준비 기록,
`stale`은 입력 변경으로 무효화된 기록이다. `unprepared`와 `isExecutable=true`인
기존 수동 READY는 종전 실행 경로를 유지한다. `prepared` receipt는 TDB·MPI에 결합된다.
초안 표시, 사용자 값 승인, technical preparation, Job 제출은 서로 다른 상태다.
준비 dialog·busy·오류·AbortController는 hook의 일시 UI 상태이며 영속 저장하지 않는다.

## 피드백 모달 상태

Workbench와 실험 대시보드는 각각 피드백 모달의 열림 상태를 소유한다. `FeedbackBoardDialog`는 열릴 때만 기존 게시판을 mount하며 닫으면 로컬 목록·상세·편집 상태를 해제한다. `useFeedbackIssueNavigation`의 `local` 모드는 브라우저 방문 기록과 popstate를 사용하지 않는다. 독립 route와 관리자 embed의 기본 `history` 모드는 유지한다. 게시글·댓글·첨부의 서버 상태와 권한은 기존 hook/API adapter가 계속 소유한다.

`useFeedbackDialogPosition`은 화면 내 x/y 좌표, 수동 width/height, 현재 포인터 제스처(`move|resize`)와 위치 조작 여부를 모달 UI 상태로 소유한다. 수동 크기가 null이면 기존 작은 기본 크기를 사용한다. 이동·크기 조절은 동시에 한 포인터만 캡처한다. 수동 크기 조절은 왼쪽 위를 고정하며 화면 축소 시 크기와 위치를 경계 안으로 보정한다. 포인터 취소·종료·창 blur·viewport 변화·닫기에서 캡처를 해제한다. 이동 손잡이의 Home은 현재 크기로 중앙 배치하고, 크기 조절 손잡이의 Home과 재진입은 기본 크기도 복원한다. 서버·URL·localStorage에는 저장하지 않는다. 크기 변화로 기존 게시판을 재마운트하지 않는다.


## Source draft review and application (Stage B)

Research draft state is server-authored available/stale/applied/not_available. Exact input/preparation changes refresh open evidence, while apply locks, account/session scopes and original source hashes guard adoption. See [research drafts](research-drafts.md).


## Stage C literature comparison

See [literature comparison](literature-comparison.md) for original-preserving image alignment, per-result CAS restoration, protected image lifecycle and quantitative-basis separation.

### Feedback mention draft

Selected user IDs and display names remain local editor state until content saves and the target mention PUT completes. Existing tags are loaded before editing; failed reads block save. Saved target identity is retained across notification failures, content is locked, and explicit retry writes only mentions. SMTP `pending|sending|sent|failed` is server state; the FE treats only `sent` as accepted delivery and never claims inbox receipt. No localStorage persistence is used.

### VTK 타임스텝 draft와 준비 상태

Slider의 draft 좌표는 선택된 timestep과 분리한다. 마우스·터치 release는 한 번 commit하고 cancel은 기존 선택을 보존한다. Player ready set은 rolling 8-frame 창에서 모든 source의 raw content와 decoded model 준비가 끝난 항목만 포함한다. 준비 실패는 별도 failed set에 두고 실제 선택 frame의 오류/재시도를 유지한다. `renderedTimestep`은 canvas render 성공 때만 바뀌며 기다리는 동안 표시된 마지막 정상 장면의 identity를 유지한다. Worker completion은 취소된 effect나 교체된 scene에 적용하지 않는다. Result/field 전환은 slider 및 player의 수명을 분리한다.


### 관리자 체크포인트 상태 갱신

`adminJobMutations.ts`의 `useAdminCheckpointRefresh`가 선택 Job ID를 검사하고 기존 Job 조회를 취소한 뒤 확인된 상태를 캐시에 반영한다. 시뮬레이션·Job 목록·상세·이벤트·Result query를 무효화한다. 재개 완료(`running` + 보관 이력)의 operation ID가 바뀌면 해당 Job의 Result 캐시 세대를 갱신하고 `AdminPage3`의 뷰어를 재마운트한다. 체크포인트 hook의 선택 변경 후 늦은 응답 차단과 불명확한 POST 이후 GET 복구를 그대로 사용한다. 중지 `stop_pending`을 cancelled로 추정하지 않는다.

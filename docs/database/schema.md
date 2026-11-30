# pfm-FE 데이터베이스와 브라우저 저장소

Lab Meeting의 이름 기반 폴더와 PDF/PPTX 원본·PDF 미리보기는 PFM API 서버의 `lab_meeting_folders`, `lab_meeting_files`가 소유한다. 파일은 폴더 ID로 연결되며 기존 날짜별 자료도 마이그레이션 때 연결한다. FE는 폴더나 파일을 브라우저 영속 저장소에 복제하지 않고, PDF 미리보기 Blob URL을 화면 수명 동안만 유지한다.

## 수동 실험 게시판 (1.0.0)

FE는 feedback_forms.board_kind의 공개 DTO boardKind만 소비한다. 실험 글·댓글·사용자 선택 파일은 API의 기존 피드백 테이블/MySQL에 저장한다. 브라우저에 결과 파일을 복제하거나 NAS 큐를 생성하지 않는다. 스키마 보강과 구 미완료 저장 종료는 API 7.0.0이 담당한다.

## 결론

`pfm-FE` 저장소에는 애플리케이션 데이터베이스, ORM, migration 또는 persistence entity가 없다. MySQL을 포함한 PFM 도메인 영속성은 별도 PFM API 서버가 소유하며 이 저장소는 HTTP DTO만 소비한다.

2026-10-05 피드백 폴더 추가도 같은 경계를 따른다. 서버의 `feedback_form_folders`와
`feedback_forms.folder_id` 이관은 PFM API 서버가 소유한다. FE는 `folderId`를 form DTO로
받아 탐색에 사용하며 테이블·마이그레이션을 추가하지 않는다.
이슈의 `open|closed` 상태도 API 서버의 `feedback_form_row_states`가 소유한다. FE는
`FeedbackFormRow.status`를 조회하고 상태 변경 API를 호출하며, 브라우저 DB에 상태를 저장하지 않는다.

따라서 이 문서에 frontend가 소유하지 않는 `users`, `simulations`, `jobs`, `results` 등의 table/column을 복제하지 않는다. Backend의 공개 계약은 [외부 API 서버 명세](../../.codex/ref_docs/specification.md)를 참고하며 DB schema 자체는 backend 저장소의 migration/schema 문서가 source of truth다.

## DB table inventory

2026-09-17 서버 저장소 변경은 [서버 문서 대조 기록](../api/upstream-sync-20260917.md) 기준이다.
서버의 feedback form 권한·코멘트·첨부 테이블과 Job UUID의 일반 text 컬럼 이관은
백엔드 소유이며 FE table inventory에 추가하지 않는다. 피드백 최초 접근의 스키마/데이터
이관 실패는 `503 FEEDBACK_MIGRATION_UNAVAILABLE`다. 부분 DDL이 남을 수 있고 서버가
다음 접근에서 재시도하므로 FE가 직접 이관·추정 복구·대체 row 생성을 수행하지 않는다.

파라미터의 서버 storage-only `_parameterDiagnostics`는 exact 값과 전체 과학 문맥 SHA-256에
연결된다. 공개 DTO에는 현재 유효한 per-item `diagnostic`만 노출한다. Worker의 진단 생략은
동일 문맥의 기존 진단만 유지하고 빈 배열은 제거하며 수동 전체 PUT은 과거 진단을 지운다.
이 map을 FE 영속 모델·편집 draft·Worker/Lab/Job 입력으로 복제하지 않는다.
채팅 outbox는 서버 최초 접근 lazy DDL 대상이고 시각화 preview 저장소도 최초 이미지 API
접근 시 준비된다. FE는 서버 startup에서 이 저장소들이 모두 준비되었다고 가정하지 않는다.

| Table | 목적 | Owner module | Soft delete | Migration |
| --- | --- | --- | --- | --- |
| 없음 | pfm-FE는 DB에 직접 연결하지 않음 | 해당 없음 | 해당 없음 | 해당 없음 |

## 영속성 경계

| 데이터 | Source of truth | pfm-FE 보관 방식 | 주의 |
| --- | --- | --- | --- |
| 사용자/role/email verification | PFM API server | current user DTO만 메모리/query cache | UI guard가 server authorization을 대체하지 않음 |
| Access/refresh token | PFM auth service | browser `sessionStorage` | 실제 값 로그/문서/응답 예시에 노출 금지 |
| Chat/session/simulation/job/result | PFM API server | 화면 state/query cache | API response 원본을 장기 저장하지 않음 |
| Job 로그 section | Lab `simulation.log` / PFM API server | Job UUID별 탭 memory `Map`; stable `section_id` 본문/cursor/revision cache + 오래된 0부터 최신 방향으로 증가하는 index mapping + ready/empty snapshot flag | Ready cache의 cursor append와 원문 또는 확인된 0줄 empty 상태만 표시하며 reset 때 폐기하고 새로고침 시 소멸; browser storage와 DB에는 쓰지 않음 |
| CMS content/asset metadata | PFM API server | 화면/form state와 query cache | `professor` singleton, ordered `emeritus.profiles[]`, Member/Alumni record와 asset ID를 저장하며 `public/`는 사용자 업로드 DB가 아님 |
| Feedback form/column/row/comment/attachment | PFM API server | 화면 state/query cache | soft delete는 backend가 수행 |
| Manual/chat draft | browser `sessionStorage` | Zustand persisted state | 탭 범위이며 server entity가 아님 |
| VTK content | PFM/Lab result storage | browser memory LRU + IndexedDB | localStorage에는 payload를 쓰지 않음 |
| Language preference | browser localStorage | 작은 string | 사용자 환경설정 |
| Workbench disclosure preference | browser localStorage | 작은 versioned boolean map | 구조적 panel open 상태만 저장하고 resource identity와 payload는 저장하지 않음 |
| Workbench user settings | browser localStorage | 작은 versioned settings object | 탭·창·분석 도구 shortcut, VTK renderer·geometry·resolution, IndexedDB cache 상한, background strategy와 Result retention policy만 저장하며 사용자·resource identity와 VTK payload는 저장하지 않음 |
| Workbench tutorial prompt | browser localStorage | 작은 versioned 상태 object | Desktop 최초 튜토리얼 안내의 미응답·처리 여부만 저장하고 tutorial 진행 상태와 사용자/resource identity는 저장하지 않음 |
| Results floating chat first-use guide | browser localStorage | 작은 versioned 상태 object | Results 최초 채팅 버튼 안내의 미완료·완료 여부만 저장하고 사용자/resource identity와 채팅 내용은 저장하지 않음 |
| Home research card preferences | browser localStorage | popup ID·revision·만료 시각, 별도 Desktop 좌표 | 오늘/7일 숨김과 위치만 저장하며 PDF, 첫 페이지 이미지, 링크와 CMS payload는 저장하지 않음. 기존 v1/v2 오늘 숨김도 읽음 |

## Browser storage schema

Browser storage는 관계형 DB가 아니며 FK, index, unique constraint 또는 transaction을 제공하지 않는다. 아래 shape는 frontend migration과 복구 동작을 위해 문서화한다.

### `sessionStorage`: PFM 인증

#### `access_token`

| Field | Type | Required | Default | Index | Unique | 설명 |
| --- | --- | --- | --- | --- | --- | --- |
| value | string | token session에서 예 | 없음 | 아니오 | 아니오 | PFM bearer JWT. 현재 탭 session 범위 |

#### `refresh_token`

| Field | Type | Required | Default | Index | Unique | 설명 |
| --- | --- | --- | --- | --- | --- | --- |
| value | string | token session에서 예 | 없음 | 아니오 | 아니오 | Opaque refresh token. 현재 탭 session 범위 |

#### `pfm_auth_session:{flag}`

| Field | Type | Required | Default | Index | Unique | 설명 |
| --- | --- | --- | --- | --- | --- | --- |
| key suffix `flag` | string | 예 | 없음 | 아니오 | key unique | session에서 한 번만 보여야 하는 UI flag 이름 |
| value | string enum | 예 | 없음 | 아니오 | 아니오 | 현재 `true`만 기록 |

`beginSession()`과 `clearTokens()`는 token뿐 아니라 기존 `pfm_auth_session:*` flag를 함께 정리한다.

### `sessionStorage`: `pfm-new-empty-chat-session-v1`

- Owner: `lib/newEmptyChatSessionMarker.ts`
- 목적: `POST /chat-sessions` 직후 비어 있음이 확정된 session ID를 URL hydration 경계까지 전달
- 수명: 현재 탭에서 한 번 읽으면 즉시 삭제하며, 생성 후 60초가 지나거나 session ID가 다르면 사용하지 않음
- 실패 fallback: storage를 읽거나 쓸 수 없으면 기존 session과 동일하게 fresh message history 성공 전까지 composer를 잠금

| Field | Type | Required | Default | 설명 |
| --- | --- | --- | --- | --- |
| `sessionId` | string | 예 | 없음 | 방금 생성되어 message가 없는 chat session ID |
| `createdAt` | number | 예 | 없음 | marker 생성 시각의 Unix epoch milliseconds |

### `sessionStorage`: `pfm-draft-store-v1`

- Owner: `components/simulation/sessions/usePfmDraftStore.ts`
- Zustand persisted version: `9`
- TTL: chat input과 recent simulation file만 12시간(명시적 cleanup action이 실행될 때 적용)
- 불확실 Job create marker: 시간만으로 결과를 확정할 수 없으므로 자동 TTL 삭제하지 않으며 reconciliation/사용자 확인 또는 store reset에서만 제거
- Soft delete: 해당 없음; key/action으로 즉시 제거

#### Root

| Field | Type | Required | Default | 설명 |
| --- | --- | --- | --- | --- |
| `state.ownerUserId` | string 또는 null | 예 | `null` | persisted payload를 소유한 인증 사용자 ID |
| `state.chatInputs` | object<string, PfmChatDraft> | 예 | `{}` | chat session별 미전송 입력 |
| `state.recentSimulationFile` | PfmRecentSimulationFile 또는 null | 예 | `null` | 최근 generated/result 파일 |
| `state.uncertainJobSubmissions` | object<string, PfmUncertainCreateMarker> | 예 | `{}` | simulation별 create 결과 불확실 marker |
| `version` | integer | 예 | `9` | Zustand migration version |

현재 viewer의 `visualizationResultId`는 page workflow의 비영속 Result 선택 state이며 이 persisted store에 저장하지 않는다. Direct VTK viewer는 backend visualization ID, session, readiness 또는 export Job reference를 만들거나 저장하지 않는다. Result metadata와 VTK content는 browser memory/IndexedDB cache lifecycle만 따른다.

Version 8 payload는 owner-bound chat input, recent simulation file과 uncertain Job marker를 보존하면서 legacy visualization marker/export reference만 제거한다. Owner가 없거나 version 7 이하인 payload는 계정 경계를 보장할 수 없어 초기화한다.

#### `PfmChatDraft`

| Field | Type | Required | Default | 설명 |
| --- | --- | --- | --- | --- |
| `value` | string | 예 | 없음 | 미전송 chat input; 빈 값이면 entry 삭제 |
| `updatedAt` | integer | 예 | 현재 epoch ms | TTL 기준 |

Map key는 chat session ID이며 새 session은 `__new-chat-session__`을 사용한다.

#### `PfmRecentSimulationFile`

| Field | Type | Required | Nullable | 설명 |
| --- | --- | --- | --- | --- |
| `simulationId` | string | 예 | 아니오 | 소유 simulation ID |
| `resultId` | string | 아니오 | 예 | result excerpt이면 source result |
| `fileId` | string | 예 | 아니오 | backend file ID 또는 local preview ID |
| `name` | string | 예 | 아니오 | 표시 filename |
| `source` | enum | 예 | 아니오 | `generated-input` 또는 `result-excerpt` |
| `content` | string | 예 | 예 | 1 MiB 이하일 때만 원문, 초과하면 null |
| `contentPersisted` | boolean | 예 | 아니오 | content 저장 여부 |
| `contentLength` | integer | 예 | 아니오 | 원문 JS string 길이 |
| `metadata` | object<string, string\|number\|boolean\|null> | 예 | 아니오 | 안전한 표시 metadata |
| `updatedAt` | integer | 예 | 아니오 | epoch ms |

`source=generated-input`인 수동 parameter preview는
`POST /simulation-input-previews` 응답의 `AA_PFM_input.TXT` 원문을 사용한다.
`fileId`와 `name`은 `AA_PFM_input.TXT`이며 metadata에는 안전한 simulation 상태,
실행 가능 여부, preview source와 nullable TDB filename만 기록한다. 이는 backend
file entity가 아니라 교체 가능한 browser recent item이다.

#### `PfmUncertainCreateMarker`

| Field | Type | Required | Nullable | 설명 |
| --- | --- | --- | --- | --- |
| `updatedAt` | integer | 예 | 아니오 | create attempt 시각 |
| `knownJobIds` | string[] | 아니오 | 아니오 | Job submit 직전 존재한 Job ID deduplicated snapshot |

Marker는 성공 resource가 아니라 reconciliation 필요 상태다. Marker만으로 POST 성공/실패를 단정하지 않는다.

### `sessionStorage`: `pfm-parameter-draft-store-v1`

- Owner: `components/simulation/sessions/usePfmParameterDraftStore.ts`
- Zustand persisted version: `7`
- TTL: 12시간
- Migration: owner가 없는 version 6 이하 draft는 계정 경계를 보장할 수 없으므로 폐기

#### Root

| Field | Type | Required | Default | 설명 |
| --- | --- | --- | --- | --- |
| `state.ownerUserId` | string 또는 null | 예 | `null` | persisted parameter draft를 소유한 인증 사용자 ID |
| `state.parameterDrafts` | object<string, PfmParameterDraft> | 예 | `{}` | simulation별 manual parameter draft |
| `version` | integer | 예 | `7` | Zustand migration version |

Map key는 simulation ID이고 생성 전 draft는 `__new-manual-simulation__`이다. Store는 token과 같은 현재 탭의 `sessionStorage`에만 존재하므로 다른 탭/계정이 같은 browser profile에서 값을 덮지 않는다. 인증 bootstrap이 다른 owner를 확인하거나 logout/auth-loss가 발생하면 현재 탭의 전체 draft를 초기화한다.

#### `PfmParameterDraft`

| Field | Type | Required | Nullable | 설명 |
| --- | --- | --- | --- | --- |
| `params` | EditableSimulationParameters | 예 | 아니오 | 편집 중 canonical input view model |
| `updatedAt` | integer | 예 | 아니오 | epoch ms, TTL 기준 |

#### `EditableSimulationParameters`

| Field | Type | Required | Nullable | Enum/설명 |
| --- | --- | --- | --- | --- |
| `alloyType` | string | 예 | 예 | `aluminum`, `ndfeb`; 미선택 null |
| `inputTemplate` | string | 예 | 예 | 선택 template; blank draft는 null |
| `inputTemplateVersion` | string | 예 | 예 | template hash/version |
| `parameterDictionaryVersion` | string | 예 | 아니오 | dictionary 호환성 확인 |
| `parameters` | EditableManualParameterValue[] | 예 | 아니오 | API DTO에서 변환한 편집 view model 목록 |

#### `EditableManualParameterValue`

| Field | Type | Required | Nullable | 설명 |
| --- | --- | --- | --- | --- |
| `inputName` | string | 예 | 아니오 | API의 대문자 canonical identity |
| `actualInputName` | string | 예 | 아니오 | current dictionary의 exact Lab runtime 철자; identity 아님 |
| `parameterLabel` | string | 예 | 예 | API가 제공한 표시 metadata; identity 아님 |
| `parameterName` | string | 예 | 아니오 | UI 표시/그룹명; API label, friendly-name Map 또는 indexed `inputName` family에서 파생 |
| `occurrence` | integer | 예 | 아니오 | 같은 UI 그룹 안의 응답 순서 기반 표시 순번 |
| `value` | string | 예 | 예 | 편집 literal; null은 template/case baseline 유지 |

Draft는 server parameter entity가 아니다. 저장 성공 후 server response가 source of truth가 되고 관련 draft를 제거한다.

`AA_PFM_input.txt` import도 이 기존 draft schema만 사용한다. 업로드 원문, 파일명,
`unmappedInputNames`는 `localStorage`/`sessionStorage`에 기록하지 않으며, 변환 응답의
canonical `inputName`, required exact `actualInputName`, nullable label과 exact
`string|null` 값을 직접 보존한다. 선택 template 또는 같은 version의 live dictionary는
version·순서·canonical/runtime identity 대조에만 사용하고 runtime 철자를 재생성하지 않는다.

### `localStorage`: `app-language`

Owner는 `LanguageProvider`이며 `/simulation2` 외 페이지의 언어를 저장한다. IDE 설정 변경·import·reset은 이 값을 수정하지 않는다.

| Field | Type | Required | Default | Enum/설명 |
| --- | --- | --- | --- | --- |
| value | string | 아니오 | `ko` | `en`, `ko`; document language에도 반영 |

사이트 전체의 기본 언어는 한국어(`ko`)다. 값이 없거나 유효하지 않거나 storage를 읽을 수 없으면 한국어로 표시한다. 저장된 `en` 또는 `ko` 선택은 복원하며 기본 언어 변경으로 덮어쓰지 않는다.

### `localStorage`: `pfm-simulation-language`

| Field | Type | Required | Default | Enum/설명 |
| --- | --- | --- | --- | --- |
| value | string | 아니오 | `ko` | `en`, `ko`; `/simulation2` 전용, 활성 경로의 document language에도 반영 |

Owner는 `LanguageProvider`다. 값이 없거나 유효하지 않으면 기존 `app-language`의 유효한 선택을 초기값으로 사용하고, 그것도 없으면 `ko`다. 언어 변경·설정 import·reset은 현재 경로의 저장 key만 갱신한다. 경로 간 이동 시 각 언어를 복원하며 storage 실패는 in-memory 상태로 처리한다.

### `localStorage`: `pfm-workbench-preferences-v1`

- Owner: `components/simulation/workbench/workbenchPreferencesStorage.ts`
- 목적: 재접속 후 구조적 workbench disclosure의 마지막 open 상태 복원
- 저장하지 않는 값: 활성 route/tab, 일반 modal/form 상태, resource UUID와 API payload. 패널 크기는 별도 `pfm-workbench-layout-v1`에 저장한다.
- 실패 처리: storage 접근 실패, JSON/schema 손상 또는 알 수 없는 값은 component 기본값으로 복구

| Field | Type | Required | 설명 |
| --- | --- | --- | --- |
| `version` | integer enum `1` | 예 | storage schema version |
| `disclosures` | object<string, boolean> | 예 | stable disclosure key별 open 여부 |
| `disclosures.layout.right-sidebar` | boolean | 아니오 | desktop 우측 context sidebar |
| `disclosures.layout.left-sidebar` | boolean | 아니오 | desktop Workspace 명시적 open; 기본 false, hover preview 제외 |
| `disclosures.layout.mobile-left-sidebar` | boolean | 아니오 | compact Workspace drawer; 기본 false |
| `disclosures.layout.mobile-right-sidebar` | boolean | 아니오 | compact Context drawer; 기본 false, 좌측 drawer와 동시 복원하지 않음 |
| `disclosures.viewer.analysis-shortcuts` | boolean | 아니오 | 분석 바로가기 펼침; 기본 true |
| `disclosures.parameters.navigation` | boolean | 아니오 | 파라미터 navigation 펼침; 기본 true, 튜토리얼은 저장 제외 |
| `disclosures.panel.job-log` | boolean | 아니오 | 하단 Job log panel |
| `disclosures.context.*` | boolean | 아니오 | Chat/Result/Visualization 우측 section별 open 여부 |

`localStorage` read/write가 보안 설정이나 quota 등으로 실패해도 `LanguageProvider`는 예외를 UI 경계 밖으로 전파하지 않고 현재 탭의 in-memory 언어 선택과 `<html lang>`을 유지한다.

### `localStorage`: `pfm-workbench-layout-v1`

Owner: `workbenchLayoutStorage.ts`. Payload는 `{ version: 1, sizes: { ... } }`이며 모든 크기 field는 optional finite number다. 사용자가 드래그/키보드로 변경했을 때만 저장한다. 없거나 유효하지 않으면 기존 기본값으로 표시하며 viewport 축소에 따른 clamp는 저장값을 바꾸지 않는다. 저장 실패 시 현재 UI는 계속 동작한다.

| `sizes` field | 저장 범위 | 기본값/의미 |
| --- | --- | --- |
| `sidebarWidth` | 160~4000 | UI 설정 sidebarWidth; UI scale을 제외한 px, 표시 시 240~512px 및 viewport 제한 |
| `contextWidth` | 160~4000 | UI 설정 rightPanelWidth; UI scale을 제외한 px, 중앙 최소 폭 확보 |
| `jobLogHeight` | 100~2000 | Job 로그 초기 200px; 현재 host 높이에 맞춰 표시 |
| `chatPanePercent` | 0~100 | 50%; 채팅/파라미터 분할 |
| `splitColumnPercent` | 0~100 | 50%; 시각화 열 분할 |
| `splitRowPercent` | 0~100 | 50%; 시각화 행 분할 |
| `floatingChatWidth` | 100~4000 | 440px; popup 가용 폭 내 표시 |
| `floatingChatHeight` | 100~4000 | 620px; popup 가용 높이 내 표시 |

전체 작업영역의 높이는 항상 viewport(`100dvh`, fallback `100vh`)에 맞춘다. 이전 payload의 `workbenchHeight`는 무시하고 다음 크기 저장 시 제거하며 나머지 저장값은 유지한다.

브라우저 profile 범위이며 서버 동기화나 사용자/resource 식별자는 포함하지 않는다. 기존 UI 설정 import/export/reset 및 홍보용 페이지와 분리한다. 튜토리얼의 `disclosurePersistenceEnabled=false` layout은 저장값을 읽거나 갱신하지 않는다.

### `localStorage`: `pfm-workbench-settings-v1`

아래 settings와 별도로 `pfm-workbench-layout-v1`은 마지막 사용 크기를 보존한다. UI 설정에서 sidebar 폭을 명시적으로 바꾸면 해당 마지막 사용 폭도 갱신한다.

- Owner: `components/simulation/workbench/workbenchSettingsStorage.ts`
- 목적: 현재 browser profile의 UI 개인화, 탭·창·분석 도구 shortcut 및 기존 VTK 옵션 복원
- UI owner: 전역 `UIPreferencesProvider`; 언어/UI/shortcut form은 `WorkbenchSettingsDialog`, 기존 VTK 옵션은 `VtkOptimizationSettingsPanel`
- 저장하지 않는 값: 사용자 ID, session/Simulation/Job/Result ID, 인증 정보, VTK payload와 cache entry
- 실패 처리: storage 접근 실패, JSON/schema 손상, 지원하지 않는 shortcut/cache size/strategy 값은 안전한 기본값으로 복구

| Field | Type | Required | Default | Enum/설명 |
| --- | --- | --- | --- | --- |
| `version` | integer enum `9` | 예 | `9` | version 1~8의 기존 UI·단축키·렌더러·용량 설정 보존. 로컬 압축 설정은 제거하고 서버 전송 gzip을 기본 활성화. version 4 memory cache 값은 IndexedDB 상한으로 이관하지 않음 |
| `keyboardShortcutsEnabled` | boolean | 예 | `true` | Workbench 탭·창·분석 도구 shortcut 전체 사용 여부 |
| `uiPreferences` | object | 예 | UI 기본값 | 모든 field의 타입·기본값·enum·허용 범위는 [UI Preferences 저장 모델](../architecture/ui-preferences.md)에 명시. null 불가 |
| `shortcutBindings.chat` | string/null | 예 | `1` | `Alt`를 제외한 키: `1..9`, `Shift+1..9`, `A`, `C`, `L`, `U`; 모든 action 간 중복 불가, `null`은 미지정 |
| `shortcutBindings.parameters` | string/null | 예 | `2` | 다른 action과 중복 불가 |
| `shortcutBindings.results` | string/null | 예 | `3` | 다른 action과 중복 불가 |
| `shortcutBindings.nodeMonitoring` | string/null | 예 | `4` | 권한이 없으면 실행하지 않음 |
| `shortcutBindings.floatingChat` | string/null | 예 | `C` | 데스크톱 채팅 팝업 열기/닫기 |
| `shortcutBindings.jobLog` | string/null | 예 | `L` | 실행 탭 작업 로그 펼치기/접기 |
| `shortcutBindings.viewerUi` | string/null | 예 | `U` | 실행 탭 시각화 내부 UI 켜기/끄기 |
| `shortcutBindings.analysisShortcuts` | string/null | 예 | `A` | 데스크톱 선택 뷰어 분석 바로가기 펼치기/접기 |
| `shortcutBindings.analysisColorMap` | string/null | 예 | `Shift+1` | 컬러맵 선택 |
| `shortcutBindings.analysisRange` | string/null | 예 | `Shift+2` | 범위 선택 |
| `shortcutBindings.analysisProbe` | string/null | 예 | `Shift+3` | 프로브 선택 |
| `shortcutBindings.analysisProfile` | string/null | 예 | `Shift+4` | 프로파일 선택 |
| `shortcutBindings.analysisStatistics` | string/null | 예 | `Shift+5` | 통계 선택 |
| `shortcutBindings.analysisTime` | string/null | 예 | `Shift+6` | 시간 분석 선택 |
| `shortcutBindings.analysisExport` | string/null | 예 | `Shift+7` | 내보내기 도구 선택(다운로드를 시작하지 않음) |
| `vtkRenderingBackend` | string enum | 예 | `auto` | `auto`, `webgl`, `webgpu`; 확인된 browser capability에 따라 실제 vtk.js backend 결정 |
| `vtkGeometryDetail` | string enum | 예 | `balanced` | `performance`, `balanced`, `quality`, `original`; 렌더 point budget 75K, 200K, 500K, 원본 |
| `vtkRenderResolutionScale` | number enum | 예 | `1` | `0.5`, `0.75`, `1`; CSS viewport와 별개인 device-pixel framebuffer 배율 |
| `vtkCacheStrategy` | string enum | 예 | `next-first` | `next-first`, `previous-first`, `alternating`; current demand 이후 window/background caching 순서 |
| `vtkTransferGzip` | boolean | 예 | `true` | null 불가. true는 서버 gzip 전송, false는 원본. 기존 `vtkCacheCompressionMode`는 전송 설정으로 해석하지 않고 제거. [전송·캐시 호환](../architecture/visualization-transfer.md) |
| `vtkCacheRetentionPolicy` | string enum | 예 | `retain-across-results` | `retain-across-results`, `clear-on-result-change`; 후자는 다른 Result를 열 때 memory와 IndexedDB content cache를 초기화 |
| `vtkIndexedDbCacheSizeGiB` | integer enum | 예 | `4` | `1`, `2`, `4`, `8`; persistent timestep IndexedDB의 사용자 상한. 실제 한도는 browser origin 가용 quota보다 클 수 없음 |

설정은 현재 browser profile에만 적용되며 API나 서버 사용자 설정으로 동기화하지 않는다. VTK content 자체는 이 payload에 포함하지 않고 기존 memory LRU와 IndexedDB lifecycle을 따른다.

### `localStorage`: `pfm-workbench-tutorial-prompt-v1`

- Owner: `components/simulation/workbench/workbenchTutorialPromptStorage.ts`
- 목적: Desktop 시뮬레이션 Workbench 최초 진입에서 튜토리얼 진행 여부를 한 번만 묻기 위한 browser-profile marker
- 저장하지 않는 값: tutorial 단계, mock 입력·메시지, 사용자 ID, session/Simulation/Job/Result ID와 API payload
- 실패 처리: storage 접근 실패가 Workbench 또는 현재 안내를 중단하지 않지만 다음 방문의 중복 안내 억제는 보장하지 않음

| Field | Type | Required | Default | Enum/설명 |
| --- | --- | --- | --- | --- |
| `version` | integer enum `1` | 예 | `1` | storage schema version |
| `status` | string enum | 예 | `pending` | `pending`: 최초 안내 미응답, `handled`: 시작·건너뛰기·닫기로 안내 처리 완료 |

### `localStorage`: `pfm-floating-chat-first-use-v1`

- Owner: `components/simulation/workbench/floatingChatFirstUseStorage.ts`
- 목적: Results 작업영역의 플로팅 채팅 진입점을 browser profile당 한 번 안내
- 표시 조건: 실제 Results 탭이며 튜토리얼 최초 안내와 전체 화면 튜토리얼이 모두 닫힌 상태
- 완료 조건: spotlight가 가리키는 실제 플로팅 채팅 버튼으로 popup을 연 경우
- 저장하지 않는 값: 사용자 ID, session/Simulation/Job/Result ID, 채팅 메시지와 API payload
- 실패 처리: storage 접근 실패가 Results 또는 채팅 사용을 중단하지 않지만 다음 방문의 중복 안내 억제는 보장하지 않음

| Field | Type | Required | Default | Enum/설명 |
| --- | --- | --- | --- | --- |
| `version` | integer enum `1` | 예 | `1` | storage schema version |
| `status` | string enum | 예 | `pending` | `pending`: 안내 미완료, `handled`: 실제 플로팅 채팅 버튼으로 popup을 열어 안내 완료 |

### `localStorage`: `pfm-home-publication-popup-dismissals-v2`

이 항목과 v1은 호환 읽기용 legacy 계약이다. 새 Home 카드에서는 아래 v3 계약으로 기록한다.

- Owner: `components/pages/public/homePublicationPopupStorage.ts`
- 목적: 데스크톱 홈 논문 팝업별 `오늘 하루 보지 않기` 선택을 방문자 로컬 날짜까지 유지
- 적용 조건: 현재 활성 popup ID가 저장된 `popupIds`에 포함되고 `dismissedLocalDate`가 현재 로컬 날짜와 같을 때만 해당 popup을 숨김
- 다중 popup 동작: 한 popup을 숨겨도 다른 활성 popup은 유지하며, 같은 날 추가된 새 popup ID도 표시
- Migration: 같은 로컬 날짜의 legacy `pfm-home-publication-popup-dismissal-v1` 단일 `popupId`를 읽어 v2 저장 시 목록에 병합
- 저장하지 않는 값: PDF 원본, 생성된 첫 페이지 JPEG, 링크 URL, 제목, 사용자·인증 정보와 전체 CMS record
- 실패 처리: storage 접근 실패가 홈 화면이나 현재 popup 닫기를 중단하지 않지만 재방문 시 같은 날 숨김은 보장하지 않음

| Field | Type | Required | Default | Enum/설명 |
| --- | --- | --- | --- | --- |
| `version` | integer enum `2` | 예 | `2` | storage schema version |
| `popupIds` | positive safe integer array | 예 | `[]` | 오늘 숨긴 exact CMS popup record ID 목록; 중복 제거 |
| `dismissedLocalDate` | string | 예 | 없음 | 방문자 local timezone의 `YYYY-MM-DD` |

### `localStorage`: `pfm-home-publication-popup-dismissals-v3`

- Owner: `components/pages/public/homePublicationPopupStorage.ts`
- 목적: Desktop/Mobile Home 카드의 현재 보이는 carousel 목록을 오늘 또는 7일 숨김
- 적용: exact ID와 revision이 모두 같고 `expiresAt > Date.now()`일 때만 숨김. 새 ID/수정 버전은 표시
- 만료: 오늘은 다음 방문자 로컬 자정, 7일은 선택 날짜에서 7일 뒤 로컬 자정. 만료 항목은 읽기/쓰기 시 제거
- 호환: v1/v2의 현재 로컬 날짜 숨김도 계속 읽으며, 해당 legacy ID는 그 날짜 동안 숨김
- 저장 실패: mount 메모리에서 숨김 유지. 재방문 영속성은 보장하지 않음

| Field | Type | Required | Default | Nullable | 의미 |
| --- | --- | --- | --- | --- | --- |
| `version` | integer enum `3` | 예 | `3` | 아니오 | schema version |
| `entries` | object array | 예 | `[]` | 아니오 | 숨김 항목 |
| `entries[].id` | positive safe integer | 예 | 없음 | 아니오 | exact CMS popup ID |
| `entries[].revision` | string | 예 | 없음 | 아니오 | `updated_at`, 없으면 `created_at`; 둘 다 없으면 빈 문자열 |
| `entries[].expiresAt` | finite number | 예 | 없음 | 아니오 | 만료 epoch milliseconds |

### `localStorage`: `pfm-home-publication-popup-position-v1`

- Owner: `homePublicationPopupStorage.ts`, consumer: `useResearchPopupDrag.ts`
- Desktop에서만 읽기/쓰기. 복원/resize/카드 크기 변경 시 viewport 12px 여백 안으로 보정
- 기본값 (20,80)은 기존 60px 헤더 아래다. storage 실패 시 현재 mount 이동은 가능
- 논문 내용/사용자 identity와 독립적이며 관계형 index, unique, FK, migration은 해당 없음

| Field | Type | Required | Default | Nullable | 의미 |
| --- | --- | --- | --- | --- | --- |
| `version` | integer enum `1` | 예 | `1` | 아니오 | schema version |
| `x` | finite number | 예 | `20` | 아니오 | viewport 기준 좌측 CSS px |
| `y` | finite number | 예 | `80` | 아니오 | viewport 기준 상단 CSS px |

## VTK browser cache schema

### VTK request/content cache

| 항목 | 값 |
| --- | --- |
| Entry identity | result/field/timestep/`includePieces` 기준; derived field는 전기화학 전위 분석 source(`dohyen` wire key)로 구분 |
| Entry state | `loading`, `ready`, `error` |
| Memory budget trigger | 250 MiB |
| Memory cleanup target | 200 MiB |
| Persistent store | IndexedDB `pfm-vtk-content-cache`, `contents` object store |
| Persistent metadata | `metadata/stats`에 byte 합계와 entry 개수 저장 |
| Persistent budget | 사용자 설정 1/2/4/8 GiB와 browser origin 가용 quota 중 작은 값; 기본 4 GiB |
| Eviction | memory는 byte 기준 LRU; IndexedDB는 사용자/browser 한도를 넘기 전과 상한 축소 시 access-ordered LRU |
| Persistence | browser가 지원하면 `navigator.storage.persist()` 요청 |

Root와 piece XML의 response byte metadata를 합산해 용량을 계산한다. 선택 field에서 발견한
모든 timestep은 자동으로 IndexedDB에 저장하며, 실제 한도는 사용자 상한과 origin 전체 사용량이
추정 quota의 90%를 넘지 않는 가용 범위 중 작은 값이다. 설정 상한을 줄이면 직렬 write queue에서
가장 오래 접근하지 않은 entry부터 제거한다.

## 관계와 cardinality

Frontend browser storage에는 관계형 FK가 없다. 논리 관계만 다음과 같다.

| From | To | Cardinality | Delete behavior | Notes |
| --- | --- | --- | --- | --- |
| chat draft key | PFM chat session ID | 0..1 draft / session | soft/hard session delete 성공 시 UI가 draft 정리 | DB FK 아님 |
| parameter draft key | PFM simulation ID | 0..1 draft / simulation | save 또는 soft/hard session delete 성공 시 정리 | DB FK 아님 |
| uncertain Job marker | PFM simulation ID | 0..1 marker / simulation | reconciliation 후 제거 | 성공 resource 아님 |
| recent file | simulation/result/file ID | 최대 1개 global recent item | 새 item으로 교체 | 참조 무결성 없음 |

## 인증/보안 저장 규칙

- Token은 `localStorage`, cookie, navigation URL 또는 persisted Zustand store에 복제하지 않는다.
  Native WebSocket 인증만 연결 생성 시 direct PFM URL의 transient `accessToken` query를 사용하며
  이 credential URL 자체를 state/cache/storage에 보존하지 않는다.
- token/credential을 console, error details, screenshot filename 또는 문서 예시에 기록하지 않는다.
- refresh 400/401/403 거부, refresh 뒤 재요청 401 또는 logout 시 access, refresh와 auth-session flag를 함께 제거한다. 진행 중 refresh는 generation 무효화와 abort로 늦은 응답이 token을 복원하지 못하게 한다.
- refresh의 network/timeout/408/425/429/5xx 오류는 session 무효화 근거로 쓰지 않고 token을 유지한 채 제한된 간격으로 재시도한다.
- 브라우저 storage는 XSS에 대한 secret vault가 아니다. CSP/입력 sanitization과 짧은 token lifetime은 backend/deployment에서 함께 관리해야 한다.

## Migration 규칙

- 새 persisted field의 의미나 shape가 바뀌면 store version과 migration을 함께 변경한다.
- 의미가 달라 안전한 변환이 불가능한 draft는 version migration에서 폐기한다.
- storage key를 바꾸면 legacy read/cleanup 정책과 만료 동작을 문서화한다.
- PFM backend table/schema 변경은 이 저장소에서 migration을 만들지 않고, 대응 DTO/API 문서만 갱신한다.
- IndexedDB, Service Worker cache, browser cookie를 새 영속 경계로 도입하면 이 문서에 owner, schema, TTL, 삭제, 민감정보 정책을 추가한다.

## 채팅 이미지 클라이언트 저장 경계 (2026-09-10)

FE는 검증된 원본 Blob을 로그인 세션별 IndexedDB에 저장하고, 메모리는 최대 64 MiB/16항목으로 유지한다. 시간 만료는 없으며 로그인 교체·로그아웃·채팅 삭제 시 정리한다. 새로고침 후에는 HEAD 검증 후 복원한다. 서버 이미지 테이블은 PFM API가 소유한다. FE의 DB/store/index/필드와 삭제·실패·탭 종료 정책은 [채팅 이미지 캐시 스키마](../architecture/chat-image-cache.md)에 정의한다.

표시 중인 채팅 원본은 60초마다 인증 HEAD 요청으로 접근 권한과 메타데이터를 다시 확인한다. 유휴 캐시 재사용과 백그라운드 탭 복귀 시에도 만료된 권한을 확인한다. HEAD는 이미지 바이트를 재전송하지 않으며 실패 시 Blob URL과 표시 참조를 폐기한다.

## API 소유 result_visualization_previews

프론트는 DB를 직접 열지 않고 인증된 미리보기 API만 사용한다. API 서버는 최초 이미지 요청에서
Lazy Migration으로 결과당 1행의 result_id(PK/FK)·field_name·timestep·viewed_at(UTC)·image_data(PNG BLOB)를 준비한다.
기존 결과는 backfill하지 않는다. 표시 시각이 더 최근인 경우만 원자적으로 교체하며 결과 물리 삭제 시 cascade한다.

연구자 게시판의 form/column/row/comment/attachment와 allowedRoles 영속성은 PFM backend가 소유한다. FE DB 변경은 없으며 Job 일반 컬럼 이관도 서버 계약에 따른다. 댓글은 form에 연결하고 파일은 comment/file cell UUID로 참조한다. [게시판 명세](../architecture/research-feedback-board.md).


## 작업 상태 저장

FE는 별도 DB를 소유하지 않는다. API 2.9.0의 workbench_states(owner_id,slot composite PK, revision,payload,updated_at UTC)를 사용한다. users.id FK ON DELETE CASCADE. viewer/comparison 각 마지막 상태 하나. source 권한/버전 재검증은 API, 렌더 이후 마지막 source 대조는 FE 책임. 인증 비밀 및 결과 배열을 브라우저 저장소에 넣지 않는다.


### Feedback mentions

The API server owns `feedback_mentions`, including target/user uniqueness and SMTP delivery state. The FE consumes the DTO in `lib/api/feedbackMentions.ts`; it stores neither emails nor mention records in browser persistence. Schema and migration are maintained in the API server repository.


## 체크포인트 제어 상태 (2026-11-21)

`pausing`, `paused`, `resuming`은 nonterminal Job 상태다. pause는 자원 해제 확인 후 확정하고 resume는 같은 Job/입력/MPI rank 구성을 재사용한다. `paused`는 노드 점유에서 제외한다. 세대별 관측·저장 조건과 이전 출력 보존 규칙은 [구현 계약](../operations/checkpoint-pause-20261121.md)을 따른다.

## 실행 버전 연결 (0.12.0)

새 브라우저 저장소나 DB field를 추가하지 않는다. 기존 선택 Simulation ID를 사전·template·파일 변환 context로 재사용하고 private runtime release는 API가 소유한다. 초안 생성 중 Promise는 세션 generation별 일시 메모리이며 reload 복원 자료가 아니다.

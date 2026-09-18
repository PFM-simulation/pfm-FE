# PFM API dev 문서 대조 기록

## 기준과 범위

2026-09-17에 [pfm-api-server dev/docs](https://github.com/PFM-simulation/pfm-api-server/tree/dev/docs)를 조회했다.
검토 기준 revision은 `fa659e5979f9de922838f0ebbc0204cb7e67aac0`이다.
아래 링크는 같은 revision에 고정한다. 브랜치 문서 확인은 운영 서버 배포·호환성 검증을 의미하지 않는다.

로컬 `.codex/ref_docs/specification.md`는 이 revision의 `docs/api/specification.md`와
텍스트가 동일했다. 사용자 수정 상태를 보존하고 이 작업에서는 `docs/`만 갱신한다.
서버 DB·배포 구조를 FE의 구현으로 복제하지 않으며, 서버 계약과 현재 FE 소비 상태를 구분한다.

## 원문과 프로젝트 문서 대응

| 서버 문서 | FE 반영 위치와 의미 |
| --- | --- |
| [API specification](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/api/specification.md), [endpoint index](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/api/endpoints.md), [OpenAPI](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/api/openapi.json) | [FE API 명세](specification.md), [소비 endpoint 목록](endpoints.md), [피드백 연동 계약](feedback-forms.md) |
| [Lab runtime FE guide](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/api/lab_runtime_frontend_development_guide.md), [자동 Job 제목](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/api/automatic_job_title_submission.md) | `inputName` identity, exact runtime literal, 서버 자동 제목, 실행 불명확 응답의 재제출 금지. 기존 FE 계약 유지 |
| [서버 architecture](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/architecture/architecture.md), [component](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/architecture/component.md), [flow](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/architecture/flow.md), [state](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/architecture/state.md) | [FE 아키텍처](../architecture/architecture.md), [흐름](../architecture/flow.md), [상태](../architecture/state.md). 서버 서비스·outbox·Lab/Worker 연동은 서버 책임 |
| [결과 필드 채팅](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/architecture/result-field-chat-integration.md) | [결과 필드 채팅 연결](../architecture/result-field-chat.md). 히스토그램 이미지도 기존 인증 이미지 계약 사용 |
| [CSV 재구현 기록](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/architecture/integrated_data_range_implementation.md) | [CSV 연동 계약](integrated-data.md). snapshot·범위·스트리밍 계약과 서버 구현/배포 기록 구분 |
| [DB schema](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/database/schema.md), [미리보기 lazy migration](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/database/result_visualization_preview_lazy_migration.md), [파라미터 lazy migration](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/database/simulation_parameter_lazy_migration.md), [채팅 이미지 lazy migration](https://github.com/PFM-simulation/pfm-api-server/blob/fa659e5979f9de922838f0ebbc0204cb7e67aac0/docs/database/chat_image_lazy_migration.md) | [FE 저장소 경계](../database/schema.md). FE DB/ORM/migration은 추가하지 않음 |

서버 `configuration.md`, `deployment.md`, `http_worker_runtime.md`, `logging.md`,
`upstream_error_status_code_runbook.md`, `vtk_visualization_proxy_flow.md`, 서버 디렉토리 문서와
장애 분석·Supabase 이관 기록은 서버 운영 참고자료다. FE 배포 설정이나 검증 결과로 옮기지 않는다.
`docs/etc/frontend_migration_lab_payload_skeleton.md`는 **Legacy Archive**이므로
현재 `inputName` 계약보다 우선하지 않는다. 보조 가이드의 과거 설명과 상세 API가 다르면
현재 상세 계약과 FE 소스를 확인하며, 보조 문구만으로 구현을 변경하지 않는다.

## 확인한 차이와 적용 상태

| 항목 | 최신 서버 계약 | 현재 FE 상태 / 이번 문서 반영 |
| --- | --- | --- |
| 피드백 row | Job과 독립, POST는 `values`만 허용. 응답과 목록 필터에 최상위 `jobId` 없음 | `lib/api/feedbackForms.ts`는 아직 `jobId`를 요청·타입·목록 query에 사용. 서버와 비호환이며 [이관 필요 사항](feedback-forms.md)에 명시 |
| 피드백 접근 권한 | `allowedRoles: USER\|ADMIN\|KMU_CMSL`, 모든 하위 리소스에 적용 | FE form DTO/편집 UI에 미반영. role별 서버 404를 단순 삭제로 단정할 수 없음 |
| 피드백 코멘트·파일 | 코멘트 CRUD, 10 MiB 파일, `file` 셀, 첨부 참조 | 전용 FE adapter/UI 미구현. 서버 제공 endpoint로만 별도 표기 |
| 파라미터 진단 | optional `diagnostic`, 진단 우선 검토 확인, 전체 과학 문맥에 연결된 저장 metadata | parser/view model/UI는 구현됨. generationStatus만으로 검토 대상을 정한다고 남아 있던 문구 수정 |
| 시각화 미리보기 | 결과별 마지막 표시 PNG를 DB 저장, Job 조회는 Lab fallback 없음 | `lib/api/visualizationPreview.ts`와 기존 문서에 반영됨. 신규 구현으로 표시하지 않음 |
| 결과 분석 이미지 | 히스토그램 PNG도 기존 assistant `images`와 인증 content API 사용 | 기존 이미지 소비 경로 유지. API 수신 변경 후 Worker 이미지 활성화 순서 및 과거 답변 소급 생성 없음 기록 |
| 버전 | 공개 `GET /ver.txt`, plain text, `/api/v1` 예외 | FE 호출/route 없음. 서버 전용 계약으로 아래 기록 |

## 서버 버전 조회

`GET /ver.txt`는 인증·path/query/body 없이 호출하며 `200 text/plain; charset=utf-8`,
`Cache-Control: no-store`를 반환한다. 기준 revision의 본문은 따옴표·줄바꿈 없는 `0.1.0`이다.
이후 값은 서버 루트 `ver.txt`를 따른다. 파일 누락 같은 구성 오류는 500이며 기본값으로 대체하지 않는다.
현재 FE `/api/v1/{path}` proxy는 이 경로를 제공하지 않으므로 FE same-origin `/ver.txt`가
동작한다고 가정하지 않는다.

## 원문 간 차이와 검증 한계

- 서버 상세 명세는 코멘트 응답 `attachmentIds`를 required로 설명하지만 같은 revision의
  OpenAPI `FeedbackFormCommentResponseDto.required`에는 없고 기본 배열로 정의한다.
  서버 상세 계약의 기대 응답은 빈 배열을 포함한다. FE 도입 시 실제 응답과 required 표기를
  확인해야 하며, 이번 작업에서 임의로 nullable 계약을 만들지 않는다.
- 서버 DB 문서에는 진단 우선 확인 규칙과 과거 generationStatus 전용 설명이 함께 남아 있다.
  FE의 검토 대상은 최신 공개 명세와 현재 진단 parser/view model을 기준으로 기록했다.
- 비교는 문서·OpenAPI·로컬 소스 정적 대조다. 실제 인증 API 요청, 업로드·변경, DB 이관,
  브라우저 연동, 배포 및 회귀 테스트 실행은 포함하지 않는다.
- 피드백 기능 이관은 후속 코드 작업이다. 모바일 디자인·기능 적용 범위를 확인한 뒤 진행해야 한다.

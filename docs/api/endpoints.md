# 엔드포인트 목록 - pfm-FE

이 문서는 목록 전용이다. Request/Response 상세를 작성하지 않는다.

## 예외
- `/health`는 리소스 API가 아니라 배포/운영 상태 확인을 위한 public operational endpoint이므로 `/api/v1` prefix 예외로 유지한다.

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | /health | public | 상태 확인 |

## 프론트가 소비하는 PFM Backend endpoint
| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| POST | /api/v1/auth/login | public | 로그인 및 email verification 상태 확인 |
| GET | /api/v1/auth/me | authenticated | 저장된 token 유효성과 email verification 상태 확인 |
| POST | /api/v1/auth/email-verifications | authenticated | 미인증 로그인 계정의 이메일 인증 코드 발송 |
| POST | /api/v1/auth/email-verifications/confirm | authenticated | 미인증 로그인 계정의 이메일 인증 코드 확인 |
| POST | /api/v1/auth/password-reset-codes | public | 인증된 이메일 계정의 비밀번호 재설정 코드 발송 요청 |
| POST | /api/v1/auth/password-resets | public | 비밀번호 재설정 코드 확인 및 새 비밀번호 저장 |
| GET | /api/v1/cms/pages | public | CMS page 목록 조회 |
| GET | /api/v1/cms/pages/{pageKey} | public | CMS page content 조회 |
| GET | /api/v1/cms/assets/{assetId} | public | CMS 파일 asset 메타데이터 조회 |
| GET | /api/v1/cms/assets/{assetId}/content | public | CMS 파일 asset 바이너리 본문 조회 |
| GET | /api/v1/cms/{resourceName} | public | CMS resource 목록 조회 |
| GET | /api/v1/cms/{resourceName}/{contentId} | public | CMS resource 단건 조회 |
| PATCH | /api/v1/admin/cms/pages/{pageKey} | authenticated admin | CMS page content 수정 |
| GET | /api/v1/admin/cms/assets | authenticated admin | CMS asset 목록 조회 |
| POST | /api/v1/admin/cms/assets/uploads | authenticated admin | 브라우저 multipart 파일을 CMS asset으로 업로드 |
| POST | /api/v1/admin/cms/assets | authenticated admin | 참조 스토리지 파일 1개를 CMS asset으로 가져오기 |
| POST | /api/v1/admin/cms/assets/batch | authenticated admin | 참조 스토리지 파일 여러 개를 CMS asset으로 가져오기 |
| PATCH | /api/v1/admin/cms/assets/{assetId} | authenticated admin | CMS asset 파일명 또는 논리 경로 수정 |
| DELETE | /api/v1/admin/cms/assets/{assetId} | authenticated admin | 참조 중이지 않은 CMS asset 삭제 |
| POST | /api/v1/admin/cms/{resourceName} | authenticated admin | CMS resource 생성 |
| PATCH | /api/v1/admin/cms/{resourceName}/{contentId} | authenticated admin | CMS resource 수정 |
| DELETE | /api/v1/admin/cms/{resourceName}/{contentId} | authenticated admin | CMS resource 삭제 |
| GET | /api/v1/admin/nodes/count | authenticated admin 또는 kmu_cmsl | Lab Gateway worker node 개수 조회 |
| GET | /api/v1/admin/nodes/cpu-usage | authenticated admin 또는 kmu_cmsl | Lab Gateway worker node별 CPU 사용량 조회 |
| POST | /api/v1/jobs/{jobId}/cancel | authenticated owner 또는 admin | 실행 작업 취소 요청 및 즉시 종료/종료 대기 상태 확인 |
| GET | /api/v1/results/{resultId}/fields/{fieldName}/timesteps | authenticated | direct VTK viewer timestep 총 개수(`total_timesteps`) 조회 |
| GET | /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content | authenticated | direct VTK viewer XML content와 `physical_time` 조회 |

## 2026-07-11 Feedback Endpoints

| Method | URL | Auth | Description |
| --- | --- | --- | --- |
| PUT | /api/v1/chat-sessions/{sessionId}/messages/{messageId}/feedback | authenticated admin or kmu_cmsl | Save LIKE/DISLIKE feedback for an AI assistant chat message |
| GET | /api/v1/feedback-forms | authenticated admin or kmu_cmsl | Feedback sheet form list |
| POST | /api/v1/feedback-forms | authenticated admin or kmu_cmsl | Create feedback sheet form |
| GET | /api/v1/feedback-forms/{formId} | authenticated admin or kmu_cmsl | Feedback sheet form detail with columns |
| PATCH | /api/v1/feedback-forms/{formId} | authenticated admin or kmu_cmsl | Update feedback sheet form metadata |
| DELETE | /api/v1/feedback-forms/{formId} | authenticated admin or kmu_cmsl | Delete feedback sheet form |
| POST | /api/v1/feedback-forms/{formId}/columns | authenticated admin or kmu_cmsl | Create feedback sheet column |
| PATCH | /api/v1/feedback-forms/{formId}/columns/{columnId} | authenticated admin or kmu_cmsl | Update feedback sheet column |
| DELETE | /api/v1/feedback-forms/{formId}/columns/{columnId} | authenticated admin or kmu_cmsl | Delete feedback sheet column |
| GET | /api/v1/feedback-forms/{formId}/rows | authenticated admin or kmu_cmsl | Feedback sheet row list, optionally filtered by jobId or authorUserId |
| POST | /api/v1/feedback-forms/{formId}/rows | authenticated admin or kmu_cmsl | Create feedback row for a job |
| PATCH | /api/v1/feedback-forms/{formId}/rows/{rowId} | authenticated admin or kmu_cmsl | Update own feedback row values |
| DELETE | /api/v1/feedback-forms/{formId}/rows/{rowId} | authenticated admin or kmu_cmsl | Delete own feedback row |

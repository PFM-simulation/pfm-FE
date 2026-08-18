# vtk.js Visualization Proxy Flow

## 작업 유형

- API 설계
- 컨트롤러 작성
- 서비스 로직 작성
- 랩서버 외부 연동 프록시
- 문서화

## 우선 적용 규칙

- API 서버는 FastAPI 기반이지만 Controller -> Service -> Gateway 계층을 분리한다.
- Controller 는 인증 계정 조회와 Service 호출만 수행한다.
- Service 는 결과 접근 권한과 랩서버 작업 연결을 확인한다.
- 랩서버 응답값은 DB에 저장하지 않는다.
- timestep count 조회 응답 payload 는 Lab Server 최신 계약에 맞춰 `total_timesteps` 단일 필드만 반환한다. 이 값은 label 목록이 아니다.
- 일반 output content는 manifest와 번호 기반 binary chunk를 분리해 프록시하고 API 서버에서 재조합하지 않는다.
- Dohyen content도 전용 manifest와 번호 기반 binary chunk를 분리하고 `tool`, `source_timestep`, 고정 field identity를 보존한다.

## 흐름

1. 프론트는 `GET /api/v1/results/{resultId}/fields/{fieldName}/files`를 호출해 실제 Lab output label을 `items[].timestep`에서 읽는다.
2. 필요하면 `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps`로 count를 별도 조회하되, `total_timesteps`로 `0..N-1` label을 합성하지 않는다.
3. `ResultController`는 인증 계정을 읽고 `WorkbenchResultService`로 위임한다.
4. `WorkbenchResultService`는 `WorkbenchAccessService`로 `resultId` 접근 권한을 검증한다.
5. `WorkbenchResultService`는 `simulation_jobs.lab_job_id`와 소유자 계정 UUID를 조회한다.
6. `LabServerGateway`는 count 요청 시 Lab Gateway `GET /api/v1/pfm/users/{user_uuid}/simulations/{simulation_id}/outputs/{field}/timesteps`를 호출하고 API 서버는 `{"total_timesteps": number}`를 반환한다.
7. 프론트는 files 응답에서 선택한 실제 label을 `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content`의 `{timestep}`에 그대로 넣는다.
8. API 서버는 동일한 권한 확인 후 Lab Gateway `GET /api/v1/pfm/users/{user_uuid}/simulations/{simulation_id}/outputs/{field}/{timestep}/content`를 호출하고 파일 범위·청크 크기·`content_version`이 담긴 manifest만 반환한다.
9. 프론트는 manifest의 `1..total_chunks`를 순회하며 `GET /api/v1/results/{resultId}/fields/{fieldName}/timesteps/{timestep}/content/{chunkNumber}?content_version={contentVersion}`를 호출한다.
10. API 서버는 각 요청을 Lab Gateway 번호 기반 chunk endpoint로 전달하고 `application/octet-stream` body와 `Content-Range`, `X-Content-Version`, `X-Chunk-Number`, `X-Total-Chunks`를 그대로 프록시한다.
11. 프론트가 청크를 순서대로 연결한 뒤 manifest의 `[offset_bytes, offset_bytes + size_bytes)` 범위로 root PVTR과 VTR piece를 분리해 vtk.js에 전달한다.
12. Lab이 snapshot 변경 `409`를 반환하면 프론트는 받은 청크를 폐기하고 manifest부터 다시 조회한다.
13. Trame session control의 timestep은 field file 배열의 0-based index이며 위 Lab output label과 별도다.

## Dohyen 흐름

1. 프론트는 Dohyen lifecycle 상태가 `completed`이면 `GET /api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content`로 전용 manifest를 받는다.
2. API 서버는 Lab의 `simulation_id`, `tool=dohyen`, `source_timestep`, `field=ElectricPotential_V`, 파일 범위와 snapshot을 검증하되 Lab 내부 ID는 공개 응답에서 제거한다.
3. 프론트는 `GET /api/v1/results/{resultId}/derived-outputs/dohyen/{outputTimestep}/content/{chunkNumber}?content_version={contentVersion}`로 `1..totalChunks`를 요청한다.
4. API 서버는 각 요청을 Lab의 Dohyen chunk endpoint에 전달하고 binary body와 네 청크 헤더만 반환한다.
5. 프론트가 청크를 연결하고 Dohyen manifest의 `files[].offsetBytes/sizeBytes`로 `ElectricPotential_V` PVTR/VTR을 분리한다. `409`이면 받은 bytes를 폐기하고 Dohyen manifest부터 다시 조회한다.

## 저장 정책

- timestep 총 개수 응답은 DB에 저장하지 않는다.
- 일반 output과 Dohyen의 PVTR/VTR manifest, 물리 경과 시간, chunk 본문, 파일 범위는 DB에 저장하지 않는다.
- API 서버는 여러 chunk를 연결하거나 XML 파일로 복원하지 않는다.
- 이 프록시 경로는 결과 상태 동기화와 출력 파일 카탈로그 동기화를 수행하지 않는다.
- 기존 결과 조회, 파일 목록 조회, 다운로드 API의 동작은 변경하지 않는다.

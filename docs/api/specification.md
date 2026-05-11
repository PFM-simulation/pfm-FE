# API 명세 - pfm-FE

정확한 API 계약을 이 문서에 기록한다.

## 엔드포인트
### GET /health
- 설명: 서비스 상태를 확인한다.
- 인증: public
- Path params: 없음
- Query params: 없음
- Request body: 없음
- Response body:
  - `status`: string, required, 서비스 상태. 정상 응답에서는 `healthy` 또는 이에 준하는 상태 문자열을 반환한다.
- Status codes:
  - `200 OK`: 서비스가 요청을 처리할 수 있다.
  - `5xx`: 서비스 또는 upstream 의존성이 요청을 처리할 수 없다.
- Error cases:
  - 장애 세부 형식은 health endpoint 구현체의 operational response를 따른다.

## 인증 계약
- token/session 형식, refresh 규칙, 만료, 필수 header는 인증 API가 public contract로 확정될 때 기록한다.

## 외부 API 매핑
- upstream 계약이 확인된 경우에만 내부 endpoint와 upstream 호출 관계를 기록한다.

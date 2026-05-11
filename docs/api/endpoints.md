# 엔드포인트 목록 - pfm-FE

이 문서는 목록 전용이다. Request/Response 상세를 작성하지 않는다.

## 예외
- `/health`는 리소스 API가 아니라 배포/운영 상태 확인을 위한 public operational endpoint이므로 `/api/v1` prefix 예외로 유지한다.

| Method | URL | Auth | 설명 |
| --- | --- | --- | --- |
| GET | /health | public | 상태 확인 |

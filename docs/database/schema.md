# DB Schema Ownership - pfm-FE

## 소유권

- `pfm-FE`는 데이터베이스, ORM model, migration 또는 backend table schema를 소유하지 않는다.
- 현재 확인된 CMS persistence는 backend가 소유한 MySQL 구현이다.
- CMS 외 backend 저장 엔진과 물리 schema는 frontend 명세 범위 밖이며 현재 미지정이다.
- frontend가 소유하는 영속 계약은 `docs/api/endpoints.md`와 `docs/api/specification.md`에 기록된 확인된 API 계약뿐이다.

## 문서화 원칙

- backend table, column, relation, index 또는 migration을 frontend에서 추측하거나 복제하지 않는다.
- API에 노출된 ID type, enum, nullable 여부, pagination, 삭제 동작은 API 계약으로 문서화한다.
- backend schema 원본이 제공되더라도 저장소 소유권이 명시적으로 변경되지 않는 한 외부 참고자료로만 취급한다.
- 아키텍처와 흐름 문서에 등장하는 backend table 이름은 구현 설명을 위한 비규범 참고이며 frontend DB 계약이 아니다.

## Frontend-owned schema

해당 없음. 이 저장소에는 frontend가 관리하는 table과 migration이 없다.

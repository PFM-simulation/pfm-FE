# Supabase CMS Migration Guide

## 목적

이 문서는 `.codex/ref_docs/수퍼베이스계정통합/supabase-export` 폴더를 원본으로 삼아 기존 Supabase CMS 데이터를 현재 API 서버의 MySQL CMS 스키마로 이전하는 절차를 정의한다.

이번 이전의 핵심은 Supabase Storage를 런타임 저장소로 사용하지 않는 것이다. `storage/` 하위 실제 파일은 API 서버를 통해 MySQL `cms_assets.content_data`에 바이너리로 저장하고, CMS 콘텐츠 테이블에는 Supabase public URL을 절대 남기지 않는다.

## 작업 유형

- 문서화
- DB 마이그레이션 운영 절차 정리
- Supabase export 데이터 변환 규칙 정리

## 우선 적용 규칙

- `.codex` 전역 규칙: Controller -> Service -> Repository -> Entity 계층을 기준으로 한 현재 구현을 문서에 반영한다.
- `.codex/ref_docs/수퍼베이스계정통합` 기준: `supabase-export/db`와 `supabase-export/storage`를 이전 원본으로 사용한다.
- 사용자 현재 요청: Supabase Storage URL 사용을 금지하고, 파일은 MySQL에서 직접 관리한다.

## 절대 금지 사항

아래 값은 운영 MySQL CMS 테이블과 프론트엔드 응답 데이터에 남기면 안 된다.

```text
https://hjaickjcmdxrsormsgve.supabase.co/storage/v1/object/public/
http://hjaickjcmdxrsormsgve.supabase.co/storage/v1/object/public/
supabase.co/storage/v1/object/public/
/storage/v1/object/public/
```

금지 URL이 요청 또는 저장 데이터에 포함되면 API 서버는 `SUPABASE_STORAGE_URL_FORBIDDEN` 오류로 차단한다.

## 원본 export 구조

이전 원본은 아래 경로만 사용한다.

```text
.codex/ref_docs/수퍼베이스계정통합/supabase-export/
  db/
    schema/schema.sql
    data/data.sql
  storage/
    member-photos/
    notice-attachments/
    professor-photo/
    project-thumbnails/
    public-assets/
    publication-images/
```

현재 확인된 storage 파일 수는 다음과 같다.

| 버킷 | 파일 수 | 주요 용도 |
| --- | ---: | --- |
| `member-photos` | 29 | `members.image_asset_id`, `members.image_asset_ids` |
| `notice-attachments` | 108 | `notices.attachment_asset_ids`, `notices.image_asset_ids`, 본문 이미지, gallery 본문/썸네일, `gallery.image_asset_ids` |
| `professor-photo` | 1 | 교수/대표 이미지 |
| `project-thumbnails` | 3 | `projects.thumbnail_asset_id`, `projects.image_asset_ids` |
| `public-assets` | 2 | 공용 로고 이미지 |
| `publication-images` | 3 | `publications.image_asset_id`, `publications.image_asset_ids` |

`.emptyFolderPlaceholder` 같은 폴더 보존용 파일은 실제 콘텐츠에서 참조하지 않으면 import하지 않는다.

## 이전 대상

Supabase `public` schema 중 아래 CMS 테이블만 이전한다.

- `pages`
- `notices`
- `gallery`
- `publications`
- `projects`
- `members`
- `alumni`
- `popups`

아래 데이터는 운영 MySQL로 이전하지 않는다.

- Supabase `auth` schema 전체
- Supabase `storage` schema 전체
- Supabase `storage.objects` 레코드
- Supabase realtime, vault, extension 관련 객체

`storage.objects`는 파일 경로와 MIME 타입을 대조하는 참고 자료로만 사용할 수 있다. MySQL에는 `storage.objects`를 복제하지 않고, 실제 파일을 `cms_assets`로 import한다.

## 목표 MySQL 구조

파일은 모두 `cms_assets`에 저장한다.

```text
cms_assets
  id
  asset_uuid
  source_relative_path
  file_name
  content_type
  size_bytes
  checksum_sha256
  content_data
  created_at
  updated_at
```

CMS 테이블의 파일 참조는 아래 새 컬럼을 사용한다.

| Supabase 원본 | MySQL 대상 |
| --- | --- |
| `notices.attachments` | `notices.attachment_asset_ids` |
| `gallery.thumbnail_url` | `gallery.thumbnail_asset_id` |
| `publications.image_url` | `publications.image_asset_id` |
| `projects.thumbnail_url` | `projects.thumbnail_asset_id` |
| `members.image_url` | `members.image_asset_id` |
| `popups.image_url` | `popups.image_asset_id` |

여러 이미지를 같은 CMS 콘텐츠에 연결해야 하면 아래 JSON 배열 컬럼에 `cms_assets.id` 목록을 저장한다.

| 대상 리소스 | 다중 이미지 컬럼 |
| --- | --- |
| `notices` | `image_asset_ids` |
| `gallery` | `image_asset_ids` |
| `publications` | `image_asset_ids` |
| `projects` | `image_asset_ids` |
| `members` | `image_asset_ids` |
| `alumni` | `image_asset_ids` |
| `popups` | `image_asset_ids` |

`pages.content`, 게시물 HTML 본문, `popups.styles` 같은 JSON/HTML 내부에 있는 Supabase Storage URL도 모두 치환해야 한다.

## 사전 준비

1. 운영 DB 백업을 생성한다.
2. 새 API 서버 버전을 배포해 startup 과정에서 CMS 테이블과 `cms_assets`가 생성되도록 한다.
3. MySQL에서 아래 테이블이 존재하는지 확인한다.

```sql
SHOW TABLES LIKE 'cms_assets';
SHOW TABLES LIKE 'pages';
SHOW TABLES LIKE 'notices';
SHOW TABLES LIKE 'gallery';
SHOW TABLES LIKE 'publications';
SHOW TABLES LIKE 'projects';
SHOW TABLES LIKE 'members';
SHOW TABLES LIKE 'alumni';
SHOW TABLES LIKE 'popups';
```

4. 기존 서비스 관리자 계정으로 로그인해 `Authorization: Bearer {accessToken}` 값을 준비한다.
5. API 서버가 참조할 storage 루트를 확인한다.

```text
PFM_CMS_REFERENCE_STORAGE_ROOT=.codex/ref_docs/수퍼베이스계정통합/supabase-export/storage
```

환경변수를 지정하지 않으면 위 경로가 기본값으로 사용된다.

## 전체 이전 순서

1. Supabase `data.sql`에서 `INSERT INTO "public"."..."` 블록만 추출한다.
2. `storage/` 하위 실제 파일을 먼저 `POST /api/v1/admin/cms/assets` 또는 `POST /api/v1/admin/cms/assets/batch`로 import한다.
3. import 응답의 `assetId`를 `sourceRelativePath`와 매핑한 표를 만든다.
4. Supabase public 데이터의 PostgreSQL 문법을 MySQL 문법으로 변환한다.
5. 기존 URL 컬럼과 HTML/JSON 내부 Supabase Storage URL을 asset ID 또는 백엔드 asset content path로 치환한다.
6. `pages`를 먼저 이전한다.
7. `notices`, `gallery`, `publications`, `projects`, `members`, `alumni`, `popups`를 이전한다.
8. 각 테이블의 `AUTO_INCREMENT` 값을 보정한다.
9. Supabase Storage URL이 남아 있는지 SQL과 API로 검증한다.
10. 프론트엔드가 Supabase가 아니라 백엔드 CMS API만 조회하는지 확인한다.

## 1. public CMS INSERT 블록만 추출

`data.sql`에는 `auth`, `storage` schema 데이터가 섞여 있다. 운영 MySQL에는 아래 public CMS 블록만 변환 대상이다.

```text
INSERT INTO "public"."alumni"
INSERT INTO "public"."gallery"
INSERT INTO "public"."members"
INSERT INTO "public"."notices"
INSERT INTO "public"."pages"
INSERT INTO "public"."popups"
INSERT INTO "public"."projects"
INSERT INTO "public"."publications"
```

`INSERT INTO "auth"...`, `INSERT INTO "storage"...` 블록은 실행하지 않는다.

## 2. storage 파일을 cms_assets로 import

파일 import는 관리자 API를 사용한다.

```http
POST /api/v1/admin/cms/assets
Authorization: Bearer {accessToken}
Content-Type: application/json

{
  "sourceRelativePath": "notice-attachments/public/images/1779343234844_KakaoTalk_20260521_143231772_03.jpg"
}
```

`sourceRelativePath`는 `PFM_CMS_REFERENCE_STORAGE_ROOT` 기준 상대 경로다. 절대 경로, `..` 포함 경로, storage 루트 밖 경로는 사용할 수 없다.

응답 예시는 다음과 같다.

```json
{
  "assetId": 1,
  "assetUuid": "4b01cdbf-0f2a-4a8a-9c8d-ec63d7f6fd8a",
  "sourceRelativePath": "notice-attachments/public/images/1779343234844_KakaoTalk_20260521_143231772_03.jpg",
  "fileName": "1779343234844_KakaoTalk_20260521_143231772_03.jpg",
  "contentType": "image/jpeg",
  "sizeBytes": 2442667,
  "checksumSha256": "sha256-value",
  "contentPath": "/api/v1/cms/assets/1/content",
  "createdAt": "2026-06-29T00:00:00Z",
  "updatedAt": "2026-06-29T00:00:00Z"
}
```

같은 `sourceRelativePath`를 다시 import하면 새 행을 계속 만들지 않고 기존 자산을 갱신한다. 따라서 마이그레이션 중 일부 파일 import를 재시도할 수 있다.

여러 파일은 배치 API로 한 번에 가져올 수 있다.

```http
POST /api/v1/admin/cms/assets/batch
Authorization: Bearer {accessToken}
Content-Type: application/json

{
  "items": [
    {
      "sourceRelativePath": "member-photos/public/member-photos/profile-a.png"
    },
    {
      "sourceRelativePath": "member-photos/public/member-photos/profile-b.jpg"
    }
  ]
}
```

배치 import도 각 파일 본문을 UTF-8 문자열로 해석하지 않고 MySQL `cms_assets.content_data`에 바이너리로 저장한다.

## 3. URL을 sourceRelativePath로 변환

Supabase Storage URL은 아래 규칙으로 import 경로를 계산한다.

```text
원본 URL:
https://hjaickjcmdxrsormsgve.supabase.co/storage/v1/object/public/{bucket}/{objectPath}

sourceRelativePath:
{bucket}/{objectPath}
```

예시는 다음과 같다.

```text
원본 URL:
https://hjaickjcmdxrsormsgve.supabase.co/storage/v1/object/public/notice-attachments/public/images/a.jpg

sourceRelativePath:
notice-attachments/public/images/a.jpg
```

이 `sourceRelativePath`로 `/api/v1/admin/cms/assets`를 호출하고, 응답의 `assetId`를 CMS 데이터 치환에 사용한다.

## 4. 테이블별 파일 참조 치환

### pages

- `page_key`, `content`, `updated_at`을 이전한다.
- `content` JSON 내부에 Supabase Storage URL이 있으면 재귀적으로 찾아 치환한다.
- 구조화된 이미지 필드는 가능하면 `assetId` 숫자 또는 `{ "assetId": 1 }` 형태로 저장한다.
- 프론트가 즉시 렌더링해야 하는 HTML/이미지 경로는 `/api/v1/cms/assets/{assetId}/content`만 사용한다.

### notices

- `attachments`는 버리고 `attachment_asset_ids` JSON 배열로 이전한다.
- `content`, `content_ko` 내부 `<img src="Supabase URL">`은 import한 asset의 content path로 치환한다.
- 예시:

```html
<img src="/api/v1/cms/assets/1/content" data-cms-asset-id="1">
```

### gallery

- `thumbnail_url`은 `thumbnail_asset_id`로 치환한다.
- `content`, `content_ko` 내부 이미지도 `/api/v1/cms/assets/{assetId}/content`로 치환한다.

### publications

- `image_url`은 `image_asset_id`로 치환한다.
- `doi_link`는 논문 외부 링크이므로 Supabase Storage URL이 아닌 경우 기존 문자열을 유지할 수 있다.

### projects

- `thumbnail_url`은 `thumbnail_asset_id`로 치환한다.
- `objectives`, `collaborators`는 PostgreSQL 배열에서 MySQL JSON 배열로 변환한다.

### members

- `image_url`은 `image_asset_id`로 치환한다.
- `education`, `awards`는 PostgreSQL 배열에서 MySQL JSON 배열로 변환한다.

### alumni

- 파일 참조 컬럼이 없다.
- `achievements`는 PostgreSQL 배열에서 MySQL JSON 배열로 변환한다.

### popups

- `image_url`은 `image_asset_id`로 치환한다.
- `styles`는 MySQL JSON으로 변환한다.
- `link_url`은 외부 이동 링크이므로 Supabase Storage URL이 아닌 경우 유지할 수 있다.

## 5. PostgreSQL 값을 MySQL 값으로 변환

공통 변환 규칙은 다음과 같다.

- `"public"."table"` 표기는 MySQL 테이블명으로 바꾼다.
- `OVERRIDING SYSTEM VALUE`는 제거한다.
- `true`, `false`는 MySQL boolean 값으로 사용할 수 있다.
- `created_at`, `updated_at`의 `+00` timezone 표기는 MySQL `DATETIME` 값으로 정규화한다.
- PostgreSQL `jsonb` 값은 MySQL `JSON` 값으로 저장한다.
- PostgreSQL `text[]` 값은 MySQL `JSON` 배열로 변환한다.
- 명시 ID를 유지한 뒤 이전 완료 후 `AUTO_INCREMENT`를 보정한다.

예시는 다음과 같다.

```sql
-- PostgreSQL 배열 원본
'{"A","B","C"}'

-- MySQL JSON 대상
JSON_ARRAY('A', 'B', 'C')
```

```sql
-- PostgreSQL timestamp 원본
'2026-05-21 06:00:36.490461+00'

-- MySQL DATETIME 대상
'2026-05-21 06:00:36'
```

## 6. MySQL insert 작성 순서

FK와 참조 무결성을 위해 파일 자산을 먼저 넣고 CMS 데이터를 넣는다.

1. `cms_assets`: API import로 생성한다.
2. `pages`
3. `notices`
4. `gallery`
5. `publications`
6. `projects`
7. `members`
8. `alumni`
9. `popups`

대표 이미지/썸네일 FK 컬럼이 있는 테이블은 해당 asset ID가 `cms_assets.id`에 먼저 존재해야 한다.

## 7. AUTO_INCREMENT 보정

명시 ID를 유지해 insert한 뒤 다음 ID 충돌을 막기 위해 각 테이블의 auto increment 값을 보정한다.

```sql
SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM notices;
ALTER TABLE notices AUTO_INCREMENT = 100;
```

`100`은 실제 `MAX(id) + 1` 값으로 바꿔 실행한다. 같은 방식으로 이전 대상 테이블에 적용한다.

## 8. 금지 URL 잔존 여부 검증

아래 쿼리는 대표 검증 예시다. 결과가 없어야 한다.

```sql
SELECT id, page_key
FROM pages
WHERE CAST(content AS CHAR) LIKE '%supabase.co/storage/v1/object/public%';
```

```sql
SELECT id, title
FROM notices
WHERE content LIKE '%supabase.co/storage/v1/object/public%'
   OR content_ko LIKE '%supabase.co/storage/v1/object/public%'
   OR CAST(attachment_asset_ids AS CHAR) LIKE '%supabase.co/storage/v1/object/public%';
```

```sql
SELECT id, title
FROM gallery
WHERE content LIKE '%supabase.co/storage/v1/object/public%'
   OR content_ko LIKE '%supabase.co/storage/v1/object/public%';
```

```sql
SELECT 'publications' AS table_name, id
FROM publications
WHERE doi_link LIKE '%supabase.co/storage/v1/object/public%'
UNION ALL
SELECT 'popups' AS table_name, id
FROM popups
WHERE content LIKE '%supabase.co/storage/v1/object/public%'
   OR link_url LIKE '%supabase.co/storage/v1/object/public%'
   OR CAST(styles AS CHAR) LIKE '%supabase.co/storage/v1/object/public%';
```

레거시 URL 컬럼이 남아 있지 않은지도 확인한다.

```sql
SELECT table_name, column_name
FROM information_schema.columns
WHERE table_schema = DATABASE()
  AND table_name IN ('notices', 'gallery', 'publications', 'projects', 'members', 'popups')
  AND column_name IN ('attachments', 'thumbnail_url', 'image_url');
```

결과가 있으면 새 스키마가 완전히 적용되지 않은 상태다.

## 9. API 검증

공개 조회 API로 데이터와 파일이 모두 백엔드에서 조회되는지 확인한다.

```text
GET /api/v1/cms/pages
GET /api/v1/cms/pages/home
GET /api/v1/cms/assets/{assetId}
GET /api/v1/cms/assets/{assetId}/content
GET /api/v1/cms/notices
GET /api/v1/cms/gallery
GET /api/v1/cms/publications
GET /api/v1/cms/projects
GET /api/v1/cms/members
GET /api/v1/cms/alumni
GET /api/v1/cms/popups?active=true
```

관리자 API도 확인한다.

```text
POST /api/v1/admin/cms/assets
PATCH /api/v1/admin/cms/pages/{pageKey}
POST /api/v1/admin/cms/{resourceName}
PATCH /api/v1/admin/cms/{resourceName}/{contentId}
DELETE /api/v1/admin/cms/{resourceName}/{contentId}
```

응답 JSON 또는 HTML 문자열 안에 `supabase.co/storage/v1/object/public`이 보이면 이전 실패로 본다.

## 10. 프론트엔드 확인 기준

프론트엔드는 Supabase SDK와 Supabase public storage URL을 사용하지 않는다.

- CMS 데이터 조회: `/api/v1/cms/*`
- CMS 파일 메타데이터 조회: `/api/v1/cms/assets/{assetId}`
- CMS 파일 바이너리 조회: `/api/v1/cms/assets/{assetId}/content`
- CMS 관리자 수정: `/api/v1/admin/cms/*`

프론트엔드 코드에서 아래 사용이 남아 있으면 제거 대상이다.

- `@supabase/supabase-js`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `supabase.from(...)`
- `supabase.storage...`
- `hjaickjcmdxrsormsgve.supabase.co/storage/v1/object/public`

## 운영 체크리스트

- [ ] 운영 DB 백업 완료
- [ ] API 서버 새 버전 배포 완료
- [ ] `cms_assets` 포함 CMS 테이블 생성 확인
- [ ] 관리자 access token 확보
- [ ] storage 파일 import 완료
- [ ] `sourceRelativePath` -> `assetId` 매핑표 작성 완료
- [ ] public CMS insert 블록만 추출 완료
- [ ] URL 컬럼을 asset ID 컬럼으로 치환 완료
- [ ] HTML/JSON 내부 Supabase Storage URL 치환 완료
- [ ] MySQL insert 실행 완료
- [ ] `AUTO_INCREMENT` 보정 완료
- [ ] 금지 URL 잔존 SQL 검증 완료
- [ ] 공개 조회 API 검증 완료
- [ ] 관리자 API 검증 완료
- [ ] 프론트엔드 Supabase 참조 제거 확인

## 최종 판단 기준

마이그레이션 완료 후 시스템은 Supabase를 런타임 의존성으로 사용하지 않아야 한다.

- 데이터 조회는 MySQL 기반 백엔드 API에서 수행한다.
- 파일 조회는 MySQL `cms_assets.content_data`를 반환하는 백엔드 API에서 수행한다.
- Supabase Auth 계정은 CMS 관리자 권한으로 사용하지 않는다.
- Supabase Storage public URL은 DB, API 응답, 프론트엔드 코드에 남지 않는다.

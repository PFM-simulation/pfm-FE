# CMS 프론트엔드 개발 가이드

이 문서는 프론트엔드가 CMS 기능을 구현할 때 따라야 하는 개발 기준을 정리한다.  
정확한 API 계약은 `docs/api/specification.md`를 기준으로 하고, 이 문서는 화면 개발, 상태 관리, 이미지 표시, 관리자 편집 흐름을 빠르게 구현하기 위한 실무 가이드다.

---

## 1. 기본 전제

- API prefix는 `/api/v1`이다.
- 공개 CMS 조회 API는 인증 없이 호출할 수 있다.
- 관리자 CMS API는 `Authorization: Bearer {accessToken}` 헤더가 필요하다.
- CMS 파일은 Supabase Storage URL로 직접 표시하지 않는다.
- CMS 파일은 반드시 `assetId`를 기준으로 `/api/v1/cms/assets/{assetId}/content`에서 조회한다.
- CMS 콘텐츠의 `data` 내부 필드는 DB 컬럼명 기준 `snake_case`를 사용한다.
- API 응답의 고정 DTO 필드는 `camelCase`를 사용한다.

예:

```json
{
  "resource": "members",
  "id": 1,
  "data": {
    "name": "홍길동",
    "image_asset_id": 1,
    "image_asset_ids": [1, 2, 3]
  },
  "createdAt": "2026-06-29T12:00:00+09:00"
}
```

위 예시에서 `createdAt`은 DTO 필드이므로 `camelCase`이고, `data.image_asset_ids`는 CMS 동적 컬럼이므로 `snake_case`다.

---

## 2. 프론트엔드 구현 대상 API

### 공개 조회 API

| Method | Path | 용도 |
|---|---|---|
| `GET` | `/api/v1/cms/pages` | 페이지 콘텐츠 목록 조회 |
| `GET` | `/api/v1/cms/pages/{pageKey}` | 특정 페이지 콘텐츠 조회 |
| `GET` | `/api/v1/cms/assets/{assetId}` | 파일 자산 메타데이터 조회 |
| `GET` | `/api/v1/cms/assets/{assetId}/content` | 파일 바이너리 조회 |
| `GET` | `/api/v1/cms/{resourceName}` | 게시물성 CMS 리소스 목록 조회 |
| `GET` | `/api/v1/cms/{resourceName}/{contentId}` | 게시물성 CMS 리소스 단건 조회 |

### 관리자 API

| Method | Path | 용도 |
|---|---|---|
| `PATCH` | `/api/v1/admin/cms/pages/{pageKey}` | 페이지 JSON 콘텐츠 수정 |
| `POST` | `/api/v1/admin/cms/assets/uploads` | multipart 파일을 CMS 자산으로 업로드 |
| `POST` | `/api/v1/admin/cms/assets` | 참조 스토리지 파일 1개를 CMS 자산으로 가져오기 |
| `POST` | `/api/v1/admin/cms/assets/batch` | 참조 스토리지 파일 여러 개를 CMS 자산으로 가져오기 |
| `DELETE` | `/api/v1/admin/cms/assets/{assetId}` | 참조 중이 아닌 CMS 자산 삭제 |
| `POST` | `/api/v1/admin/cms/{resourceName}` | CMS 리소스 생성 |
| `PATCH` | `/api/v1/admin/cms/{resourceName}/{contentId}` | CMS 리소스 수정 |
| `DELETE` | `/api/v1/admin/cms/{resourceName}/{contentId}` | CMS 리소스 삭제 |

---

## 3. 인증 처리 기준

관리자 CMS 화면은 로그인 후 받은 `accessToken`을 모든 관리자 요청에 포함해야 한다.

```http
Authorization: Bearer {accessToken}
```

권장 처리:

- `401 UNAUTHORIZED`: access token 만료 또는 인증 실패로 보고 refresh 후 1회 재시도한다.
- refresh도 실패하면 로그인 화면으로 이동한다.
- `403 FORBIDDEN`: 로그인은 되었지만 관리자 권한이 없으므로 접근 차단 화면을 표시한다.
- 공개 조회 API에는 Authorization 헤더를 붙이지 않아도 된다.

---

## 4. CMS 리소스와 필드

`GET /api/v1/cms/{resourceName}`와 관리자 CRUD에서 사용할 수 있는 `resourceName`은 다음 값만 허용한다.

| resourceName | 용도 | 주요 이미지 필드 |
|---|---|---|
| `notices` | 공지사항 | `attachment_asset_ids`, `image_asset_ids` |
| `gallery` | 갤러리 | `thumbnail_asset_id`, `image_asset_ids` |
| `publications` | 논문/출판물 | `image_asset_id`, `image_asset_ids` |
| `projects` | 연구 프로젝트 | `thumbnail_asset_id`, `image_asset_ids` |
| `members` | 구성원 | `image_asset_id`, `image_asset_ids` |
| `alumni` | 졸업생 | `image_asset_ids` |
| `popups` | 팝업 | `image_asset_id`, `image_asset_ids` |

생성 시 필수 필드:

| resourceName | 필수 필드 |
|---|---|
| `publications` | `year`, `title`, `authors` |
| `projects` | `title` |
| `members` | `name` |
| `alumni` | `name` |
| `popups` | `title` |
| `notices` | 별도 필수 사용자 입력 필드 없음. 단, `data`는 비어 있으면 안 된다. |
| `gallery` | 별도 필수 사용자 입력 필드 없음. 단, `data`는 비어 있으면 안 된다. |

---

## 5. 파일 자산 처리 방식

관리자 화면은 브라우저 multipart 업로드로 이미지와 첨부 파일을 MySQL CMS 자산으로 저장할 수 있다.

기존 마이그레이션 용도는 서버의 참조 스토리지 루트에 존재하는 파일을 `sourceRelativePath`로 지정해 MySQL CMS 자산으로 가져온다.

multipart 업로드:

```http
POST /api/v1/admin/cms/assets/uploads
Authorization: Bearer {accessToken}
Content-Type: multipart/form-data
```

Form fields:
- `file` (`binary`, required): 업로드할 파일
- `sourceRelativePath` (`string`, optional): 논리적 상대 경로. 생략하면 `uploads/{assetUuid}/{fileName}` 형식으로 자동 생성된다.
- `contentType` (`string`, optional): MIME 타입 override

업로드 응답 예:

```json
{
  "assetId": 1,
  "assetUuid": "550e8400-e29b-41d4-a716-446655440000",
  "sourceRelativePath": "uploads/550e8400-e29b-41d4-a716-446655440000/profile.png",
  "fileName": "profile.png",
  "contentType": "image/png",
  "sizeBytes": 12345,
  "checksumSha256": "sha256hex",
  "contentPath": "/api/v1/cms/assets/1/content",
  "createdAt": "2026-06-29T12:00:00+09:00",
  "updatedAt": "2026-06-29T12:00:00+09:00"
}
```

단건 가져오기:

```http
POST /api/v1/admin/cms/assets
Authorization: Bearer {accessToken}
Content-Type: application/json
```

```json
{
  "sourceRelativePath": "member-photos/public/member-photos/profile.jpg"
}
```

여러 파일 가져오기:

```http
POST /api/v1/admin/cms/assets/batch
Authorization: Bearer {accessToken}
Content-Type: application/json
```

```json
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

배치 가져오기 응답 예:

```json
{
  "items": [
    {
      "assetId": 1,
      "assetUuid": "550e8400-e29b-41d4-a716-446655440000",
      "sourceRelativePath": "member-photos/public/member-photos/profile-a.png",
      "fileName": "profile-a.png",
      "contentType": "image/png",
      "sizeBytes": 12345,
      "checksumSha256": "sha256hex",
      "contentPath": "/api/v1/cms/assets/1/content",
      "createdAt": "2026-06-29T12:00:00+09:00",
      "updatedAt": "2026-06-29T12:00:00+09:00"
    }
  ]
}
```

프론트엔드는 업로드 응답의 `assetId` 또는 배치 가져오기 응답의 `items[].assetId`를 CMS 콘텐츠의 파일 참조 필드에 저장한다.

파일 자산 삭제:

```http
DELETE /api/v1/admin/cms/assets/{assetId}
Authorization: Bearer {accessToken}
```

삭제 전에 해당 `assetId`를 사용하는 CMS 콘텐츠 필드를 먼저 제거해야 한다. 참조 중인 자산 삭제 요청은 `409 CONFLICT`로 실패한다.

---

## 6. 이미지 표시 방식

이미지는 문자열로 디코딩하지 않는다. 브라우저에는 이미지 URL만 전달한다.

HTML/React 이미지 표시:

```tsx
function CmsImage({ assetId, alt }: { assetId: number; alt: string }) {
  return (
    <img
      src={`${API_BASE_URL}/api/v1/cms/assets/${assetId}/content`}
      alt={alt}
    />
  );
}
```

자산 메타데이터의 `checksumSha256`을 이미 알고 있다면 캐시 무효화를 위해 query string을 붙일 수 있다.

```tsx
const imageUrl = `${API_BASE_URL}/api/v1/cms/assets/${assetId}/content?v=${checksumSha256}`;
```

파일 다운로드나 미리보기처럼 직접 fetch가 필요한 경우에는 `text()`가 아니라 `blob()`을 사용한다.

```ts
const response = await fetch(`${API_BASE_URL}/api/v1/cms/assets/${assetId}/content`);
const blob = await response.blob();
const objectUrl = URL.createObjectURL(blob);
```

금지:

```ts
await response.text();
```

PNG/JPEG 파일을 `text()`로 읽으면 바이너리 파일이 문자열로 해석되어 화면 오류나 데이터 손상이 발생할 수 있다.

---

## 7. 다중 이미지 저장 규칙

여러 사진을 지원하는 필드는 `*_asset_ids` 형식의 배열이다.

허용:

```json
{
  "data": {
    "name": "홍길동",
    "image_asset_ids": [1, 2, 3]
  }
}
```

허용하지 않음:

```json
{
  "data": {
    "image_asset_ids": ["1", 0, -1, null]
  }
}
```

검증 규칙:

- `*_asset_id`: `null` 또는 양의 정수
- `*_asset_ids`: `null` 또는 양의 정수 배열
- 배열 내부 값은 모두 양의 정수여야 한다.
- 문자열 숫자, `0`, 음수, `null` 항목은 `400 VALIDATION_ERROR`다.

대표 이미지와 상세 이미지를 함께 쓰는 경우:

```json
{
  "data": {
    "title": "Gallery title",
    "thumbnail_asset_id": 1,
    "image_asset_ids": [1, 2, 3]
  }
}
```

---

## 8. 관리자 콘텐츠 생성/수정 흐름

### 8.1 이미지가 없는 콘텐츠 생성

```http
POST /api/v1/admin/cms/members
Authorization: Bearer {accessToken}
Content-Type: application/json
```

```json
{
  "data": {
    "name": "홍길동",
    "position": "M.S. Student",
    "email": "member@example.com",
    "display_order": 1
  }
}
```

### 8.2 여러 이미지를 포함한 콘텐츠 생성

1. 관리자가 사용할 파일들을 선택한다.
2. 각 파일에 대해 `/api/v1/admin/cms/assets/uploads`를 호출한다. 서버 참조 스토리지 파일을 이전하는 경우에는 `/api/v1/admin/cms/assets/batch`를 사용할 수 있다.
3. 업로드 응답의 `assetId` 또는 배치 가져오기 응답의 `items[].assetId`를 모아 CMS 콘텐츠의 `image_asset_ids`에 넣는다.
4. `/api/v1/admin/cms/{resourceName}`로 콘텐츠를 생성한다.

```json
{
  "data": {
    "name": "홍길동",
    "position": "M.S. Student",
    "image_asset_id": 1,
    "image_asset_ids": [1, 2, 3]
  }
}
```

### 8.3 콘텐츠 수정

수정은 부분 수정이다. 바꾸려는 필드만 `data`에 넣는다.

```http
PATCH /api/v1/admin/cms/members/1
Authorization: Bearer {accessToken}
Content-Type: application/json
```

```json
{
  "data": {
    "position": "Ph.D. Student",
    "image_asset_ids": [2, 3, 4]
  }
}
```

### 8.4 콘텐츠 삭제

```http
DELETE /api/v1/admin/cms/gallery/1
Authorization: Bearer {accessToken}
```

콘텐츠 삭제는 CMS 게시물 데이터를 삭제한다. 연결된 파일 자산까지 정리해야 하면 콘텐츠에서 asset ID 참조를 제거한 뒤 `/api/v1/admin/cms/assets/{assetId}` 삭제 API를 별도로 호출한다.

---

## 9. 공개 화면 조회 흐름

### 9.1 페이지 콘텐츠

홈, 소개, 교수, 연구 페이지처럼 페이지 단위 JSON이 필요한 화면은 페이지 API를 사용한다.

```http
GET /api/v1/cms/pages/home
```

응답:

```json
{
  "pageKey": "home",
  "content": {
    "title": "PFM Lab",
    "heroImageAssetId": 1
  },
  "updatedAt": "2026-06-29T12:00:00+09:00"
}
```

페이지 `content`는 자유 JSON이다. 화면별 타입은 프론트엔드에서 pageKey 단위로 정의한다.

### 9.2 게시물 목록

```http
GET /api/v1/cms/notices?page=1&size=20
```

응답:

```json
{
  "items": [
    {
      "resource": "notices",
      "id": 1,
      "data": {
        "title": "Notice",
        "content": "<p>body</p>",
        "image_asset_ids": [2, 3]
      },
      "createdAt": "2026-06-29T12:00:00+09:00"
    }
  ],
  "page": 1,
  "size": 20,
  "total": 1
}
```

### 9.3 팝업 목록

활성 팝업만 조회하려면 `active=true`를 사용한다.

```http
GET /api/v1/cms/popups?active=true&page=1&size=20
```

다른 리소스에서 `active`는 의미가 없다.

---

## 10. 권장 TypeScript 타입

```ts
export type CmsResourceName =
  | 'notices'
  | 'gallery'
  | 'publications'
  | 'projects'
  | 'members'
  | 'alumni'
  | 'popups';

export interface CmsPage {
  pageKey: string;
  content: Record<string, unknown> | null;
  updatedAt: string | null;
}

export interface CmsAsset {
  assetId: number;
  assetUuid: string;
  sourceRelativePath: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  checksumSha256: string;
  contentPath: string;
  createdAt: string;
  updatedAt: string;
}

export interface CmsContentItem<TData extends Record<string, unknown> = Record<string, unknown>> {
  resource: CmsResourceName;
  id: number;
  data: TData;
  createdAt: string | null;
}

export interface CmsContentList<TData extends Record<string, unknown> = Record<string, unknown>> {
  items: Array<CmsContentItem<TData>>;
  page: number;
  size: number;
  total: number;
}

export interface CmsMutationRequest<TData extends Record<string, unknown>> {
  data: TData;
}
```

리소스별 타입 예:

```ts
export interface CmsMemberData {
  name?: string;
  position?: string;
  year?: string;
  research_focus?: string;
  email?: string;
  image_asset_id?: number | null;
  image_asset_ids?: number[] | null;
  education?: unknown[] | null;
  awards?: unknown[] | null;
  display_order?: number | null;
}

export interface CmsGalleryData {
  title?: string;
  content?: string;
  author?: string;
  thumbnail_asset_id?: number | null;
  image_asset_ids?: number[] | null;
  title_ko?: string;
  content_ko?: string;
}
```

주의: `CmsMemberData` 같은 `data` 내부 타입은 반드시 `snake_case` 필드명을 사용한다.

---

## 11. 권장 API 클라이언트 구조

```ts
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new ApiError(response.status, errorBody);
  }

  return response.json() as Promise<T>;
}
```

관리자 요청:

```ts
async function adminRequestJson<T>(
  accessToken: string,
  path: string,
  options: RequestInit = {},
): Promise<T> {
  return requestJson<T>(path, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(options.headers ?? {}),
    },
  });
}
```

CMS 목록 조회:

```ts
function getCmsContentList<TData>(
  resourceName: CmsResourceName,
  page = 1,
  size = 20,
) {
  return requestJson<CmsContentList<TData>>(
    `/api/v1/cms/${resourceName}?page=${page}&size=${size}`,
  );
}
```

CMS 생성:

```ts
function createCmsContent<TData extends Record<string, unknown>>(
  accessToken: string,
  resourceName: CmsResourceName,
  data: TData,
) {
  return adminRequestJson<CmsContentItem<TData>>(
    accessToken,
    `/api/v1/admin/cms/${resourceName}`,
    {
      method: 'POST',
      body: JSON.stringify({ data }),
    },
  );
}
```

---

## 12. 에러 처리 기준

대표 에러 코드는 다음 기준으로 처리한다.

| HTTP Status | Error Code | 프론트엔드 처리 |
|---|---|---|
| `400` | `VALIDATION_ERROR` | 입력값 오류 메시지 표시 |
| `400` | `SUPABASE_STORAGE_URL_FORBIDDEN` | 파일 URL 직접 입력 금지 안내 |
| `401` | `UNAUTHORIZED` | refresh 후 재시도 또는 로그인 이동 |
| `403` | `FORBIDDEN` | 관리자 권한 없음 화면 표시 |
| `404` | `NOT_FOUND` | 리소스 없음 또는 삭제된 콘텐츠 안내 |
| `422` | FastAPI validation error | 요청 형식 오류. 프론트엔드 DTO/폼 매핑 확인 |

폼에서 우선 검증해야 하는 항목:

- 필수 필드 누락
- `image_asset_id`, `thumbnail_asset_id`가 양의 정수인지 여부
- `image_asset_ids`, `attachment_asset_ids`가 양의 정수 배열인지 여부
- Supabase Storage URL을 직접 넣지 않았는지 여부
- `data` 객체가 비어 있지 않은지 여부

---

## 13. 화면별 권장 상태 분리

CMS 프론트엔드는 다음 상태를 분리해서 관리한다.

- 공개 조회 상태: 페이지 콘텐츠, 게시물 목록, 게시물 단건
- 관리자 폼 상태: 입력 중인 `data`
- 자산 선택 상태: 선택한 `assetId`, 다중 선택된 `assetIds`
- 요청 상태: loading, submitting, error
- 페이지네이션 상태: page, size, total

권장 구조:

```ts
interface CmsListState<TData> {
  items: Array<CmsContentItem<TData>>;
  page: number;
  size: number;
  total: number;
  loading: boolean;
  error: unknown | null;
}

interface CmsEditState<TData> {
  formData: TData;
  selectedAssetIds: number[];
  submitting: boolean;
  error: unknown | null;
}
```

---

## 14. HTML 콘텐츠 렌더링 주의사항

`notices.content`, `gallery.content`, `popups.content` 등은 HTML 문자열을 포함할 수 있다.

React에서 렌더링할 때는 다음 중 하나를 선택한다.

- 백엔드/관리자 입력 단계에서 허용 태그 정책을 제한한다.
- 프론트엔드에서 sanitize 후 `dangerouslySetInnerHTML`을 사용한다.
- HTML 입력이 필요 없는 화면은 plain text로 렌더링한다.

관리자 입력값이라고 해도 그대로 렌더링하면 XSS 위험이 있으므로, HTML 렌더링 컴포넌트는 공통 컴포넌트로 분리한다.

---

## 15. 프론트엔드 개발 체크리스트

- [ ] 관리자 API 요청에 `Authorization` 헤더를 포함한다.
- [ ] 공개 API는 비로그인 상태에서도 동작하도록 만든다.
- [ ] CMS `data` 내부 필드는 `snake_case`로 전송한다.
- [ ] 응답 DTO의 고정 필드는 `camelCase`로 읽는다.
- [ ] 이미지는 `/api/v1/cms/assets/{assetId}/content` URL로 표시한다.
- [ ] 이미지 바이너리를 `text()`로 읽지 않는다.
- [ ] 여러 이미지는 `image_asset_ids: number[]`로 저장한다.
- [ ] 공지 첨부는 `attachment_asset_ids: number[]`로 저장한다.
- [ ] Supabase Storage URL을 CMS 콘텐츠에 직접 저장하지 않는다.
- [ ] `400`, `401`, `403`, `404`, `422`를 구분해서 처리한다.
- [ ] HTML 콘텐츠는 sanitize 또는 제한된 렌더링 정책을 적용한다.

---

## 16. 참고 문서

- 전체 API 계약: `docs/api/specification.md`
- 엔드포인트 색인: `docs/api/endpoints.md`
- DB 스키마: `docs/database/schema.md`
- Supabase 마이그레이션 기준: `docs/database/supabase_migration_guide.md`
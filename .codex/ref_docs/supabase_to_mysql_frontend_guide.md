# Supabase to MySQL Frontend Migration Guide

## 목적

이 문서는 기존 프론트엔드가 Supabase public schema와 Supabase Auth를 직접 호출하던 CMS 영역을 현재 API 서버의 자체 MySQL 기반 CMS API로 전환하기 위한 개발 가이드다.

프론트엔드는 더 이상 CMS 데이터 조회/수정 목적으로 Supabase DB에 직접 접근하지 않는다. 공개 화면은 API 서버의 public CMS API를 사용하고, 관리자 화면은 API 서버 로그인 후 발급받은 JWT access token으로 admin CMS API를 호출한다.

## 전환 범위

전환 대상 Supabase 테이블은 다음 8개다.

- `pages`
- `notices`
- `gallery`
- `publications`
- `projects`
- `members`
- `alumni`
- `popups`

전환 제외 대상은 다음과 같다.

- Supabase `auth` schema
- Supabase session 기반 관리자 권한 판단
- Supabase Storage 파일 자체 이전

기존 Storage public URL은 DB 문자열로 유지된다. 파일 자체를 자체 저장소로 옮기는 작업은 별도 기능이며, 현재 CMS API는 이미지/첨부 URL 문자열을 저장하는 역할만 담당한다.

## 핵심 변경 사항

### Before

```ts
import { supabase } from "@/lib/supabaseClient";

const { data } = await supabase
  .from("notices")
  .select("*")
  .order("created_at", { ascending: false });
```

### After

```ts
const response = await fetch(`${API_BASE_URL}/api/v1/cms/notices?page=1&size=20`);
const data = await response.json();
```

Supabase Auth session으로 관리자 여부를 판단하던 흐름도 API 서버 인증으로 교체한다.

```ts
const response = await fetch(`${API_BASE_URL}/api/v1/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    userId: "pfmadmin",
    password: "password"
  })
});

const loginResult = await response.json();
localStorage.setItem("accessToken", loginResult.accessToken);
localStorage.setItem("refreshToken", loginResult.refreshToken);
```

## 환경 변수 권장

프론트엔드는 API 서버 주소를 별도 환경 변수로 관리한다.

```text
NEXT_PUBLIC_PFM_API_BASE_URL=http://localhost:1557
```

운영에서는 배포된 API 서버 URL로 교체한다.

```text
NEXT_PUBLIC_PFM_API_BASE_URL=https://api.example.com
```

## 공통 응답 규칙

API 서버 DTO의 top-level 필드는 camelCase로 내려온다.

예:

- `pageKey`
- `updatedAt`
- `createdAt`

단, CMS 본문 객체 내부의 필드명은 기존 Supabase 컬럼명을 유지한다.

예:

- `title_ko`
- `content_ko`
- `thumbnail_url`
- `image_url`
- `is_pinned`
- `doi_link`

프론트엔드에서는 `item.data.title_ko`처럼 접근해야 한다.

## 공개 조회 API

공개 조회 API는 인증 없이 호출할 수 있다.

### 페이지 목록 조회

```http
GET /api/v1/cms/pages
```

Response:

```json
{
  "items": [
    {
      "pageKey": "home",
      "content": {},
      "updatedAt": "2025-09-24T00:00:00"
    }
  ]
}
```

### 페이지 단건 조회

```http
GET /api/v1/cms/pages/{pageKey}
```

예:

```http
GET /api/v1/cms/pages/home
GET /api/v1/cms/pages/introduction
GET /api/v1/cms/pages/professor
GET /api/v1/cms/pages/research-casting
GET /api/v1/cms/pages/research-films
GET /api/v1/cms/pages/research-biodegradable
```

Response:

```json
{
  "pageKey": "home",
  "content": {},
  "updatedAt": "2025-09-24T00:00:00"
}
```

### CMS 리소스 목록 조회

```http
GET /api/v1/cms/{resourceName}?page=1&size=20
```

사용 가능한 `resourceName`:

- `notices`
- `gallery`
- `publications`
- `projects`
- `members`
- `alumni`
- `popups`

Query:

- `page`: 기본값 `1`
- `size`: 기본값 `20`, 최대 `100`
- `active`: 기본값 `false`, 현재 `popups`의 활성 팝업 조회에 사용

Response:

```json
{
  "items": [
    {
      "resource": "notices",
      "id": 10,
      "data": {
        "title": "Notice title",
        "title_ko": "공지 제목",
        "content": "<p>HTML</p>",
        "content_ko": "<p>HTML</p>",
        "author": "Administrator",
        "views": 0,
        "attachments": [],
        "is_pinned": false
      },
      "createdAt": "2025-09-24T00:00:00"
    }
  ],
  "page": 1,
  "size": 20,
  "total": 2
}
```

### CMS 리소스 단건 조회

```http
GET /api/v1/cms/{resourceName}/{contentId}
```

Response:

```json
{
  "resource": "gallery",
  "id": 10,
  "data": {
    "title": "Gallery title",
    "title_ko": "갤러리 제목",
    "content": "<p>HTML</p>",
    "content_ko": "<p>HTML</p>",
    "author": "Administrator",
    "thumbnail_url": "https://..."
  },
  "createdAt": "2025-09-24T00:00:00"
}
```

## 관리자 인증 API

CMS 생성, 수정, 삭제는 API 서버의 `admin` 역할 계정만 가능하다.

### 로그인

```http
POST /api/v1/auth/login
```

Request:

```json
{
  "userId": "pfmadmin",
  "password": "password"
}
```

Response:

```json
{
  "accessToken": "jwt-access-token",
  "refreshToken": "opaque-refresh-token",
  "tokenType": "bearer",
  "expiresIn": 3600,
  "user": {
    "userId": "user-uuid",
    "loginId": "pfmadmin",
    "email": null,
    "emailVerified": false,
    "emailVerifiedAt": null,
    "name": "PFM Admin",
    "organization": "PFM Lab",
    "role": "admin",
    "status": "active"
  }
}
```

### access token 재발급

```http
POST /api/v1/auth/refresh
```

Request:

```json
{
  "refreshToken": "opaque-refresh-token"
}
```

Response:

```json
{
  "accessToken": "new-jwt-access-token",
  "refreshToken": "new-opaque-refresh-token",
  "tokenType": "bearer",
  "expiresIn": 3600
}
```

### 내 계정 확인

```http
GET /api/v1/auth/me
Authorization: Bearer {accessToken}
```

프론트엔드는 응답의 `role`이 `admin`인지 확인해 관리자 UI 노출 여부를 판단한다. 단, 최종 권한 검증은 백엔드가 수행하므로 UI 체크만으로 권한을 보장하지 않는다.

## 관리자 CMS API

모든 관리자 CMS API에는 access token이 필요하다.

```http
Authorization: Bearer {accessToken}
Content-Type: application/json
```

### 페이지 콘텐츠 수정

```http
PATCH /api/v1/admin/cms/pages/{pageKey}
```

Request:

```json
{
  "content": {
    "title": "New title"
  }
}
```

Response:

```json
{
  "pageKey": "home",
  "content": {
    "title": "New title"
  },
  "updatedAt": "2026-06-29T12:00:00"
}
```

### 게시물성 콘텐츠 생성

```http
POST /api/v1/admin/cms/{resourceName}
```

Request:

```json
{
  "data": {
    "title": "Notice title",
    "title_ko": "공지 제목",
    "content": "<p>HTML</p>",
    "content_ko": "<p>HTML</p>",
    "author": "Administrator",
    "views": 0,
    "attachments": [],
    "is_pinned": false
  }
}
```

Response:

```json
{
  "resource": "notices",
  "id": 13,
  "data": {
    "title": "Notice title",
    "title_ko": "공지 제목",
    "content": "<p>HTML</p>",
    "content_ko": "<p>HTML</p>",
    "author": "Administrator",
    "views": 0,
    "attachments": [],
    "is_pinned": false
  },
  "createdAt": "2026-06-29T12:00:00"
}
```

### 게시물성 콘텐츠 수정

```http
PATCH /api/v1/admin/cms/{resourceName}/{contentId}
```

Request:

```json
{
  "data": {
    "title": "Updated title",
    "is_pinned": true
  }
}
```

부분 수정 방식으로 사용할 수 있다. `data`에 포함된 필드만 수정한다.

### 게시물성 콘텐츠 삭제

```http
DELETE /api/v1/admin/cms/{resourceName}/{contentId}
```

Response:

```json
{
  "resource": "notices",
  "id": 13,
  "deleted": true
}
```

## 리소스별 필드

### `notices`

수정 가능 필드:

- `title`
- `content`
- `author`
- `views`
- `attachments`
- `is_pinned`
- `title_ko`
- `content_ko`

JSON 필드:

- `attachments`

목록 정렬:

- `is_pinned DESC`
- `created_at DESC`
- `id DESC`

### `gallery`

수정 가능 필드:

- `title`
- `content`
- `author`
- `thumbnail_url`
- `title_ko`
- `content_ko`

목록 정렬:

- `created_at DESC`
- `id DESC`

### `publications`

생성 필수 필드:

- `year`
- `title`
- `authors`

수정 가능 필드:

- `image_url`
- `year`
- `title`
- `authors`
- `journal`
- `abstract`
- `doi_link`
- `is_featured`

목록 정렬:

- `year DESC`
- `id DESC`

### `projects`

생성 필수 필드:

- `title`

수정 가능 필드:

- `title`
- `thumbnail_url`
- `description`
- `status`
- `pi`
- `funding_agency`
- `duration`
- `objectives`
- `collaborators`
- `page_key`

JSON 필드:

- `objectives`
- `collaborators`

### `members`

생성 필수 필드:

- `name`

수정 가능 필드:

- `name`
- `position`
- `year`
- `research_focus`
- `email`
- `image_url`
- `education`
- `awards`
- `display_order`

JSON 필드:

- `education`
- `awards`

목록 정렬:

- `display_order IS NULL`
- `display_order ASC`
- `id ASC`

### `alumni`

생성 필수 필드:

- `name`

수정 가능 필드:

- `name`
- `degree`
- `thesis`
- `current_position`
- `achievements`
- `graduation_year`

JSON 필드:

- `achievements`

### `popups`

생성 필수 필드:

- `title`

수정 가능 필드:

- `title`
- `content`
- `image_url`
- `link_url`
- `is_active`
- `styles`

JSON 필드:

- `styles`

활성 팝업 조회:

```http
GET /api/v1/cms/popups?active=true
```

## 프론트엔드 API 클라이언트 예시

```ts
const API_BASE_URL = process.env.NEXT_PUBLIC_PFM_API_BASE_URL;

async function requestApi<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {})
    }
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(errorBody?.message ?? `API request failed: ${response.status}`);
  }

  return response.json();
}

async function requestAdminApi<T>(
  path: string,
  accessToken: string,
  options: RequestInit = {}
): Promise<T> {
  return requestApi<T>(path, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(options.headers ?? {})
    }
  });
}
```

## Supabase 호출 교체 표

| 기존 Supabase 사용 | 신규 API |
| --- | --- |
| `supabase.from("pages").select(...)` | `GET /api/v1/cms/pages` |
| `supabase.from("pages").select(...).eq("page_key", key)` | `GET /api/v1/cms/pages/{pageKey}` |
| `supabase.from("notices").select(...)` | `GET /api/v1/cms/notices?page=1&size=20` |
| `supabase.from("gallery").select(...)` | `GET /api/v1/cms/gallery?page=1&size=20` |
| `supabase.from("publications").select(...)` | `GET /api/v1/cms/publications?page=1&size=20` |
| `supabase.from("projects").select(...)` | `GET /api/v1/cms/projects?page=1&size=20` |
| `supabase.from("members").select(...)` | `GET /api/v1/cms/members?page=1&size=100` |
| `supabase.from("alumni").select(...)` | `GET /api/v1/cms/alumni?page=1&size=100` |
| `supabase.from("popups").select(...).eq("is_active", true)` | `GET /api/v1/cms/popups?active=true` |
| `supabase.from(resource).insert(payload)` | `POST /api/v1/admin/cms/{resourceName}` with `{ "data": payload }` |
| `supabase.from(resource).update(payload).eq("id", id)` | `PATCH /api/v1/admin/cms/{resourceName}/{id}` with `{ "data": payload }` |
| `supabase.from(resource).delete().eq("id", id)` | `DELETE /api/v1/admin/cms/{resourceName}/{id}` |
| `supabase.auth.signInWithPassword(...)` | `POST /api/v1/auth/login` |
| `supabase.auth.getSession()` | `GET /api/v1/auth/me` with `Authorization` header |
| `supabase.auth.signOut()` | `POST /api/v1/auth/logout` |

## 구현 체크리스트

1. Supabase CMS 조회 코드를 API 서버 CMS public API 호출로 교체한다.
2. Supabase Auth 기반 관리자 로그인 화면을 API 서버 `/api/v1/auth/login` 호출로 교체한다.
3. access token과 refresh token 저장 위치를 정한다.
4. 관리자 mutation 요청에 `Authorization: Bearer {accessToken}` 헤더를 붙인다.
5. `data` 내부 필드는 기존 Supabase 컬럼명인 snake_case를 유지한다.
6. `pages` 수정은 `{ content }` wrapper를 사용한다.
7. 게시물성 리소스 생성/수정은 `{ data }` wrapper를 사용한다.
8. Storage 업로드를 계속 Supabase에 의존할지, 별도 업로드 API를 만들지 결정한다.
9. 기존 DB URL 컬럼 값은 문자열 그대로 렌더링한다.
10. 공개 페이지에서 `items`, `page`, `size`, `total` 기반 pagination 처리를 적용한다.

## 주의 사항

- Supabase `auth.users`는 API 서버 사용자로 자동 병합되지 않는다.
- CMS 관리자 권한은 API 서버 `users.role = "admin"` 계정 기준이다.
- Supabase Storage public URL은 현재 DB에 그대로 남아 있으므로 이미지가 즉시 깨지지는 않는다.
- 자체 파일 저장소로 이전하는 경우 `image_url`, `thumbnail_url`, `attachments`, `content` 내부 URL을 별도 갱신해야 한다.
- `GET /api/v1/cms/publications`는 기본 `size=20`이므로 전체 135개가 필요하면 pagination을 반복 호출하거나 `size=100`으로 조회한다.
- `GET /api/v1/cms/popups?active=true`는 활성 팝업만 반환한다. 현재 이관 데이터 기준 활성 팝업은 없다.

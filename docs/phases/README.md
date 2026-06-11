# H1 — 세션·시뮬레이션 리스트 UI 개발 Phase 문서

이 폴더는 [api-audit-2026-04-25.md](../api-audit-2026-04-25.md) 의 **H1 (시뮬레이션·세션 리스트 페이지 부재)** 문제를 해결하기 위한 단계별 개발 계획이다.

## 목표

- `GET /api/v1/chat-sessions`, `GET /api/v1/simulations` 등 명세에 정의됐지만 프론트가 호출하지 않던 엔드포인트를 활용한다.
- 사용자가 새로고침/재방문 시 과거 채팅 세션과 시뮬레이션을 이어볼 수 있게 한다.
- 기존 단일 페이지(`/simulation2`) SPA 흐름을 유지하면서 사이드바 카드 + URL 쿼리 (`?session=...`) 기반 복원 구조로 확장한다.

## Phase 구성

| Phase | 내용 | 산출물 | 예상 시간 |
|---|---|---|---|
| [Phase 1](phase-1-api-modules.md) | API 래퍼 모듈 분리 (`lib/api/chatSessions.ts`, `lib/api/simulations.ts`) + 타입 정의 | 2개 파일 | 1시간 |
| [Phase 2](phase-2-session-list-card.md) | `SessionListCard` 컴포넌트 작성 + Simulation2Page 사이드바 삽입 | 1개 파일 + 사이드바 패치 | 2시간 |
| [Phase 3](phase-3-url-restoration.md) | URL 쿼리(`?session=...`) → 메시지 복원 흐름 | `app/simulation2/page.tsx`, `Simulation2Page.tsx` 수정 | 2시간 |
| [Phase 4](phase-4-simulation-restoration.md) | 시뮬레이션 상태 복원 + polling 재개 + 결과 availability 확인 | `Simulation2Page.tsx` 수정 | 2시간 |
| [Phase 5](phase-5-session-switching.md) | 세션 전환 cleanup, "새 채팅" 버튼, 활성 세션 하이라이트 | `Simulation2Page.tsx`, `SessionListCard.tsx` 수정 | 1.5시간 |
| [Phase 6](phase-6-list-pages.md) (선택) | `/simulation2/sessions`, `/simulation2/simulations` 전체 리스트 페이지 | 2개 라우트 | 4시간 |
| [Phase 7](phase-7-e2e-validation.md) | Playwright MCP E2E 검증 (Vercel preview) | 검증 보고 | 1시간 |

> Phase 1-5 + 7 만으로도 H1 의 핵심 요구(세션 복원)가 충족된다. Phase 6 은 사용자가 사이드바의 최근 N개를 넘어 전체를 탐색하고 싶을 때 가치 있음.

## 작업 원칙

1. **CSS 스타일은 기존 컨벤션을 그대로 따른다** — 다음 §"공통 스타일 컨벤션" 참조. 새 색상값·새 폰트 사이즈를 도입하지 않는다.
2. **API 호출은 신규 모듈(`lib/api/*`)을 거친다** — Simulation2Page 안의 인라인 `apiRequest` 는 H1 범위 밖이라 건드리지 않는다 (별도 리팩토링 사이클).
3. **각 Phase 끝에서 commit** — 부분 머지 가능하도록.
4. **Playwright 검증은 마지막 Phase 에 모아서** 진행 (CLAUDE.md 의 웹 변경 워크플로우 준수).
5. **언어는 한국어 단일** — H1 의 모든 신규 UI 텍스트(`'내 세션'`, `'아직 세션이 없습니다'` 등)는 한국어 하드코딩. 시뮬레이션 앱은 cmsl 게시판 앱과 별도라 게시판의 `useLanguage()` i18n 시스템을 도입하지 않는다. 다국어 적용은 별도 사이클에서 결정.

## 공통 스타일 컨벤션

H1 에서 추가하는 모든 컴포넌트는 아래 규칙을 따른다. (출처: [Simulation2Page.tsx](../../components/pages/Simulation2Page.tsx) 사이드바 카드들)

### 1. 카드 구조

```tsx
<Card>
  <CardHeader>
    <CardTitle className="text-sm flex items-center gap-2">
      <Cpu className="h-4 w-4" />
      카드 제목
    </CardTitle>
    <CardDescription className="text-xs">
      보조 설명
    </CardDescription>
  </CardHeader>
  <CardContent className="space-y-2">
    {/* 본문 */}
  </CardContent>
</Card>
```

- `CardTitle`: `text-sm flex items-center gap-2` 고정. 아이콘은 `h-4 w-4`.
- `CardDescription`: `text-xs`.
- `CardContent`: `space-y-2` 가 기본. 폼 카드는 `pt-0` 추가 가능.

### 2. 사이드바 컨테이너

```tsx
<div className="relative z-20 lg:col-span-1 space-y-3 md:space-y-4">
  {/* Card 들 */}
</div>
```

신규 카드는 이 컨테이너 안에 추가한다. 카드 간 간격은 컨테이너의 `space-y-3 md:space-y-4` 가 자동 처리.

### 3. 리스트 항목 버튼 (사이드바)

```tsx
<Button
  variant="outline"
  size="sm"
  className="w-full text-left h-auto py-2 px-3 text-xs whitespace-normal justify-start"
  onClick={...}
  disabled={...}
>
  텍스트
</Button>
```

- `variant="outline"` + `size="sm"` 가 기본.
- `text-left` + `justify-start` 로 좌측 정렬.
- `h-auto py-2 px-3` 로 텍스트 길이에 자동 적응.
- `whitespace-normal` 로 줄바꿈 허용.

### 4. 아이콘 전용 버튼

```tsx
<Button
  variant="ghost"
  size="icon"
  className="h-6 w-6"
  title="툴팁"
>
  <Pencil className="h-3 w-3" />
</Button>
```

- 사이드바 헤더 액션은 `h-6 w-6` (작은 ghost).
- 메인 영역 액션은 `h-8 w-8 md:h-7 md:w-7` (반응형).

### 5. 상태 인디케이터 (점)

```tsx
<div className={`h-2 w-2 rounded-full ${
  isOnline ? 'bg-green-500 animate-pulse'
  : isError ? 'bg-red-500'
  : 'bg-yellow-500 animate-pulse'
}`} />
```

세션 상태 표시도 동일 패턴 사용.

### 6. 색상 토큰

shadcn 기본 토큰만 사용한다. 커스텀 hex 금지.

| 용도 | 토큰 |
|---|---|
| 강조 | `text-primary` / `bg-primary/10` |
| 일반 텍스트 | `text-foreground` |
| 보조 텍스트 | `text-muted-foreground` |
| 더 흐린 텍스트 | `text-muted-foreground/50` `text-muted-foreground/40` |
| 보더/배경 | `bg-muted` `bg-muted/20` `border` |
| 성공 | `bg-green-500` `text-green-500` |
| 경고 | `text-amber-500` |
| 오류 | `bg-red-500` `text-red-500` (또는 `<Alert variant="destructive">`) |

> 로그인 페이지 `LoginPage.tsx` 는 별도 디자인 시스템(커스텀 `#1c2340`)을 쓰지만, 그 파일에 격리되어 있다. **H1 작업물은 Simulation2Page 컨벤션(shadcn 토큰)을 따른다.**

### 7. 텍스트 사이즈

| 위치 | 클래스 |
|---|---|
| 카드 제목 | `text-sm` |
| 카드 설명, 본문 | `text-xs` |
| 메타데이터 (시간 등) | `text-[10px]` |
| 본문 액센트 | `text-sm` `font-medium` |

### 8. 반응형

- 메인 브레이크포인트: `md:` (768px). 두 번째: `lg:` (1024px) — 사이드바 그리드 분기.
- 모바일에서 사이드바는 자동으로 위쪽에 쌓인다 (`lg:grid-cols-4` 가 lg 미만에서는 적용 안 됨).
- 작은 텍스트는 `text-[10px] md:text-xs` 같은 패턴으로 본문은 더 키움.

### 9. 로딩/에러 상태

- 로딩: `<Loader2 className="h-4 w-4 animate-spin" />` (또는 본문 큰 스피너 `h-8 w-8`).
- 에러 카드 표시:
  ```tsx
  <Alert variant="destructive" className="mt-2">
    <AlertCircle className="h-4 w-4" />
    <AlertTitle>오류</AlertTitle>
    <AlertDescription className="text-xs">{message}</AlertDescription>
  </Alert>
  ```
- 인라인 경고는 `text-[10px] text-amber-500`.

### 10. 라이브러리 사용

- 아이콘: `lucide-react` 만. `Plus`, `Trash2`, `RotateCcw`, `MessageSquare`, `Clock`, `History` 등.
- 시간 표시는 자체 함수 `formatRelativeTime(iso: string)` 를 `lib/utils.ts` 에 추가한다 (외부 라이브러리 도입 금지). 5분 미만 → "방금", 1시간 미만 → "N분 전", 24시간 미만 → "N시간 전", 그 외 → "M월 D일".
- 데이터 fetching: shadcn 컨벤션상 TanStack Query 가 설치돼 있지만 Simulation2Page 는 raw `useState/useEffect/apiRequest` 를 쓴다. **H1 도 동일 패턴**을 따라간다 (TanStack Query 도입은 별도 리팩토링).

## 검증 흐름

각 Phase 완료 후:
1. `npm run lint` 통과
2. `npm run build` 통과
3. (Phase 7) `npm run dev` 로컬 + Playwright MCP 으로 E2E

[CLAUDE.md](../../CLAUDE.md) §"웹 변경사항 테스트 워크플로우" 의 트리거 조건 (UI 컴포넌트 추가, API 연동, 페이지 라우팅 변경) 모두 해당하므로 Phase 7 의 Playwright 검증은 필수.

# 채팅 이미지 세션 캐시

Desktop과 Mobile에 동일하게 적용한다. `images` asset 원본 PNG의 미사용 2분 만료를 제거한다. Markdown inline 이미지는 대상이 아니다.

## 저장과 복원

- `lib/chatImageCache.ts`: 다운로드 중인 예약을 포함하여 메모리 최대 64 MiB/16개. 용량이 필요하면 미사용 원본부터 해제하며, 시간에 따른 만료는 없다. 소비자 없는 미완료 요청은 취소한다.
- `useChatImage`는 처음 화면에 들어온 이미지의 다운로드를 완료할 때까지 lease를 유지한다. 새 답변의 자동 스크롤이나 확대 상태 변경으로 잠깐 화면 밖으로 이동해도 같은 다운로드를 이어간다. 완료 후 화면 밖에 있으면 lease를 반납해 기존 LRU 예산을 유지한다. 컴포넌트 해제·로그아웃·채팅 삭제 시에는 미완료 요청도 즉시 취소한다.
- `lib/chatImageStorage.ts`: 검증된 원본 Blob을 IndexedDB에 저장한다. 별도 시간·개수·바이트 상한을 두지 않고 브라우저 origin quota를 따른다. Cache Storage와 IndexedDB는 origin 저장 예산을 공유하므로 중복 저장하지 않는다. VTK 등 다른 origin 데이터의 공간도 공유한다.
- 같은 로그인 세션의 새로고침 후 IndexedDB 원본을 읽고 크기·MIME 및 인증 HEAD 검증에 성공하면 재사용한다. 캐시가 없으면 기존 인증 GET을 사용한다. HTTP GET/HEAD의 `no-store` 계약은 유지한다.
- 표시 중 60초마다, 유휴 원본 재사용 및 탭 복귀 시 기존 HEAD 권한 재검증을 유지한다. 검증 실패 시 해당 영속 원본과 메모리 참조를 제거하고 오류 UI를 표시한다.
- IndexedDB 차단·quota 초과·브라우저 데이터 삭제 시 메모리/네트워크로 동작한다. 오프라인 표시나 저장 성공을 보장하지 않는다.

## 로그인 세션과 삭제

`sessionStorage`의 `pfm-chat-image-storage-session-v1`에 credential과 무관한 random UUID를 보관한다. 새로고침은 UUID를 유지하고 정상 토큰 refresh도 유지한다. 로그아웃·인증 상실·로그인 교체는 auth epoch 변경 시 UUID를 동기적으로 제거하고 기존 DB 삭제를 요청한다. 채팅 삭제 성공 시 해당 chat session의 레코드를 삭제한다. 늦은 다운로드/저장은 abort signal과 저장 세션 확인으로 차단한다.

탭 종료만으로 IndexedDB의 물리 삭제는 보장하지 않는다. sessionStorage가 사라지면 이전 namespace를 다시 사용하지 않으며, 브라우저 세션 복원으로 sessionStorage가 복원되는 경우에도 서버 HEAD 인증이 필요하다. 갑작스러운 종료나 저장소 삭제 실패로 남은 데이터는 브라우저 사이트 데이터 삭제로 제거할 수 있다. 다른 탭의 독립 로그인 세션 DB는 삭제하지 않는다.

## 저장 스키마

DB 이름은 `pfm-chat-images-v1-<random UUID>`, version은 `1`, object store는 `images`다. owner는 `lib/chatImageStorage.ts`이며 soft delete 없이 물리 삭제한다. 신규 DB이므로 이전 버전 migration은 없다.

| 필드 | 타입 | 필수/null | 의미 |
| --- | --- | --- | --- |
| `key` | string, primary key | 필수/non-null | chat session ID + asset ID + byteSize + MIME 조합; unique |
| `sessionId` | string, non-unique index | 필수/non-null | 채팅 삭제 시 원본 일괄 삭제용 |
| `blob` | Blob (`image/png`) | 필수/non-null | 크기·MIME가 검증된 원본 |

기본값·enum·FK는 없다. 논리적으로 로그인 세션 DB 하나에 여러 채팅/이미지가 속한다. 토큰, 사용자 정보, 인증 URL, object URL은 DB에 저장하지 않는다. `sessionStorage`에는 이미지 본문을 저장하지 않는다.

## 검증

`tests/ChatImageCache.test.tsx`는 2분 초과 재사용, 모듈 재로딩 후 저장소 복원 경로, HEAD 실패, 로그아웃, 채팅 삭제를 검사한다. 저장소 adapter를 mock하는 단위 테스트이며 실제 브라우저 quota/디스크 검증을 대신하지 않는다.

`tests/ChatImageLifecycle.test.tsx`는 실제 hook/cache를 연결해 미완료 다운로드 중 viewport 이탈·재진입, 완료 후 비표시 이미지 재사용, 확대 상태 전환, unmount·로그아웃·삭제 및 명시적 재시도를 검증한다. `tests/fixtures/ChatImageLifecycleBrowserSurface.tsx`는 실제 ChatPanel과 이미지 컴포넌트로 PC·모바일 스크롤 시나리오를 재현한다.

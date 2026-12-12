# 사이트 공통 정적 이미지 최적화

## 범위와 경계

PC·모바일의 홈, 소개, 교수·명예교수·구성원·졸업생, 연구 3개 페이지, 논문, 갤러리,
공지, 연락처, 로그인과 공통 header/footer에 적용한다. CMS 자산·편집 화면의 `CmsImage`
미리보기에도 같은 선택 규칙이 적용된다. 이미지 내용·종횡비·페이지 배치·원본 다운로드는 유지한다.

공개 CMS 이미지와 소스에서 참조하는 로컬 이미지만 `public/images/thumbnails/`로 생성한다.
로그인 토큰을 사용하지 않으며 비공개 피드백·채팅 첨부, blob/data URL, VTK 렌더 결과를
공개 파일로 내보내지 않는다. SVG·애니메이션·동영상은 원본 표현을 유지한다. 변환 파일이 더 크면
원본을 유지하며, 새 CMS asset은 다음 생성·배포까지 기존 경로로 표시한다.

## 책임

- `scripts/generate-public-image-thumbnails.mjs`: 공개 CMS pages 및 notices/gallery/publications/projects/
  members/alumni/popups의 모든 페이지와 components/app의 로컬 참조에서 asset을 수집한다.
  비이미지 응답 본문은 읽지 않고 종료한다. EXIF 방향을 적용하고 원본을 자르거나 확대하지 않으며
  160/320/640/1280/1920px 후보를 생성한다. 같은 출력 bytes는 동일 해시 파일을 공유한다.
- `lib/publicImageThumbnails.json`: 원본 URL·SHA-256·크기·용량과 각 파생 파일의 경로·크기·용량 기록.
- `lib/publicImageThumbnails.ts`: 원본 URL 전체를 키로 사용한다. 개발/운영 CMS의 같은 숫자 asset ID를
  혼용하지 않는다. query가 다른 URL, 미등록 URL은 대체하지 않는다. 홈 단독 manifest는 호환 fallback이다.
- `usePublicImageThumbnail`: srcset, 작은 배경 이미지와 이미지별 오류 복귀 상태를 소유한다.
  파생 이미지 실패 시 srcset을 제거하고 원본을 표시한다. 원본도 실패하면 재시도 루프를 만들지 않는다.
- `CmsImage`: 고정 width 또는 명시적인 sizes, fill 배치, alt, lazy/priority를 표현한다.
  `MotionCmsImage`는 동일 선택 규칙에 기존 motion/layout props를 유지한다.
- `CmsHtml` / `publicCmsHtmlImages.ts`: 공지·갤러리·연구 본문 읽기 화면의 img만 변환한다.
  href·본문·편집기 HTML은 보존하고, 로딩 실패는 캡처 이벤트로 원본에 복귀한다.
- `InfiniteMenu`: 512px texture cell에 맞는 후보를 선택한다. 파생 파일 실패 시 원본을 시도하고,
  원본도 실패하면 해당 cell을 건너뛰어 나머지 연구 메뉴 이미지를 계속 렌더한다.
  캔버스 원본이 현재 API의 CMS asset content 경로이면 사이트의 same-origin `/api/v1` 프록시로
  읽는다. 이는 새로 등록된 자산이나 정적 후보 실패 시에도 WebGL 텍스처의 CORS 실패를 막으며,
  다른 URL과 CMS 다운로드 링크의 해석은 바꾸지 않는다.

## 생성과 운영

```sh
node scripts/generate-public-image-thumbnails.mjs https://pfm.cmsl-kookmin.com https://dev-pfm.cmsl-kookmin.com
```

3개 원본씩 처리하며 HTTP timeout은 60초다. 실패 목록을 출력하고 실패가 있으면 exit code 1을 반환한다.
완료 목록과 원본 바이너리는 OS 임시 폴더 `pfm-public-image-sources/`에만 저장한다.
중단된 동일 작업은 `--resume`으로 완료 목록을 재사용할 수 있다. CMS 변경 후 갱신할 때는
`--resume` 없이 실행하여 최신 원본을 읽는다. 생성 결과와 manifest를 함께 검토·배포한다.
실패하거나 새로 등록된 원본은 기존 CMS 경로로 표시된다.

파생 경로를 CMS 필드나 editor HTML에 저장하지 않는다. 관리자 업로드·메타데이터 수정·
다운로드 endpoint와 접근 권한은 기존 계약을 사용한다. 같은 ID에서 원본 bytes를 교체하는 경우
재생성·재배포해야 하며, 새 출력 해시의 파일명이 이전 CDN 캐시와 구분된다.

## 검증

2026-11-16 생성 결과: 227개 참조 중 공개 이미지 191개(원본 SHA 기준 95개)를 최적화했다.
비이미지 32개는 그대로 유지했다. 소스의 사용하지 않는 기본 협력사 로고 경로 4개는 원본 파일이 없어
생성하지 않았다(`Section5_Impact`는 logos 배열을 렌더하지 않는다). 생성 실패는 0건이다.
중복 제거한 WebP는 431개, 전체 후보 합계는 34,746,110 B다. 중복 제거 원본 합계 238,725,918 B와
각 원본의 640px급 후보 합계 4,120,749 B를 비교하면 약 98.27% 감소한다. 이 합계는 사이트의 모든
이미지 자료를 비교한 값이며 한 페이지가 이 전체를 다운로드한다는 뜻이 아니다.

관련 테스트 41개, TypeScript와 변경 코드 ESLint를 통과했다. 개발 CMS를 연결한 실제 Next 서버에서
390px·1440px/DPR 2의 16개 공개 경로(갤러리·공지 상세 포함)를 총 32회 검사했다. 알려진 이미지의
정적 후보 선택·디코딩과 브라우저 오류 부재를 확인했다. 명예교수·졸업생·논문 페이지처럼 개발 CMS에
표시 이미지가 없는 경우 공통 로고 경로를 확인한 것이며, 모든 운영 콘텐츠를 재현한 검사는 아니다.
소개 페이지는 reduced-motion을 해제한 별도 검사에서도 두 폭 모두 canvas와 정적 texture 요청이
정상 동작했다. 모바일 구성원 사진과 PC 연구/소개 화면 screenshot을 시각 검토했다.

관련 단위 검증은 `PublicImageThumbnails`, `HomePaperThumbnails`, `HomePublicationPopup`,
`CmsUtils`, `CmsPageAssetReferences`, `PublicResearchLinks`, `PublicSiteMotion`, `HomeCapabilities`를
사용한다. 타입·변경 코드 ESLint와 함께 확인한다.

실제 Next 개발 서버를 사용하는 읽기 전용 브라우저 검사:

```sh
node node_modules/next/dist/bin/next dev --port 3108
node tests/browser/public-image-thumbnails.mjs http://127.0.0.1:3108
```

390px·1440px/DPR 2에서 공개 페이지와 공개 갤러리·공지 상세를 확인한다. 정적 파일 선택·디코딩,
알려진 이미지의 원본 직접 로딩 잔존 여부와 브라우저 오류를 검사한다. screenshot/report는 임시 폴더에
기록한다. 이 검증은 실제 운영 배포나 운영 네트워크의 로딩 시간 측정을 의미하지 않는다.

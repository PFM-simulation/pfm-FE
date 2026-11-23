# NAS 파일 업로더 응답 계약

NAS 직접 PDF 업로드를 사이트에서 열람하는 API의 `uploaderAccountId`는 사이트 계정을 알 수 없어 null일 수 있다. 전용 API adapter의 DTO 타입만 `string | null`로 수정했다. LabMeetingPage와 useLabMeetingWorkspace는 해당 필드를 참조하지 않으며 미리보기·원본 다운로드는 fileId와 fileName을 사용한다. 화면·레이아웃·터치/마우스 동작은 변경하지 않는다. 같은 DTO가 데스크톱과 모바일에 적용된다.

검증은 전체 TypeScript 검사와 영향 adapter lint로 수행한다. 실제 서버의 NAS 직접 업로드→목록→PDF 미리보기 검증은 API 저장소에서 별도로 기록한다.

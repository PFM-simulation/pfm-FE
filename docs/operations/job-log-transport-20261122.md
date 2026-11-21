# Job monitor 전송 오류 처리 (2026-11-22)

실행 중 Job의 일시 중지 모달은 `GET /api/v1/jobs/{jobId}/checkpoints`로 제어 가능 여부를 확인한다. 이 요청의 404가 모달의 최종 버튼 비활성화 원인이다. Job log WebSocket의 전송 오류는 별도 경로이며, 이 오류만으로 Job 실행이나 일시 중지가 실패했다고 판단하지 않는다. 운영 checkpoint route 확인 내용은 [일시 중지 계약](checkpoint-pause-20261121.md)에 기록한다.

`lib/api/websocket.ts`는 수신 메시지 파싱·계약 실패 시 원래 오류를 소비자에게 전달하고 연결을 종료한다. 브라우저에서 보낼 수 없는 protocol close code `1002` 대신 application close code `4002`를 사용한다. 닫기 자체가 실패하더라도 원래 오류와 `failed` 상태를 전달한다. 서버가 보낸 close code는 별도로 connection snapshot에 보존한다.

`useJobLog`는 REST snapshot을 유지한 채 WebSocket의 retryable 전송 오류 동안 재연결을 기다린다. 재연결이 끝내 실패하거나 메시지 계약이 깨지면 오류를 표시한다. 구독 성공 이벤트는 아직 로그 데이터가 없는 경우에도 이전 monitor 오류를 지운다. 이 처리는 로그 표시 상태만 바꾸며 checkpoint 조회와 Job 실행 상태를 변경하지 않는다.

검증: 잘못된 WebSocket frame에서 브라우저 유효 close code 전송·원래 오류 전달, 일시적 전송 오류와 최종 오류 표시, checkpoint GET 404에서 POST 미전송을 회귀 테스트로 확인한다. 운영 서버의 인증된 WebSocket frame 원문은 확인되지 않았으므로 최초 연결 실패의 서버 원인은 이 변경만으로 특정할 수 없다.

`log` 이벤트의 `is_initial`은 Lab monitor 명세에서 선택 항목이다. Job monitor adapter는 생략된 값을 그대로 생략하고, 값이 있으면 boolean만 허용한다. 다른 이벤트의 필수 `is_initial` 검사는 유지한다. 운영에서 오류를 낸 실제 WebSocket frame은 확보되지 않았으므로 이 계약 수정이 보고된 모든 `is_initial` 오류를 해결하는지는 배포 후 확인해야 한다.

---
paths:
  - "src/components/MailHandoff.tsx"
  - "src/components/MailStatus.tsx"
  - "src/components/DownloadLink.tsx"
  - "src/components/FeedbackLink.tsx"
  - "src/components/FestivalHeader.tsx"
  - "src/components/Result.tsx"
  - "src/lib/mail*.ts"
  - "src/lib/feedback.ts"
  - "src/lib/installer.ts"
  - "src/lib/upload.ts"
  - "src/config.ts"
  - "src/styles/mail.css"
  - "src/styles/feedback.css"
  - "functions/mail.js"
  - "functions/feedback.js"
  - "functions/kakao.js"
  - "functions/index.js"
  - "firestore.rules"
  - "firebase.json"
  - "privacy.html"
  - "tools/feedback-export.mjs"
  - "e2e/web-mail.spec.js"
  - "e2e/feedback.spec.js"
  - "e2e/download-link.spec.js"
---
# 메일 전달 · 의견 보내기 · 설치 파일 아이콘

app.md에서 문장 그대로 옮긴 규칙이다(2026-11-29 최적화 2단계). «위» · «아래» · «… 절»이 가리키는 곳이 이 파일에 없으면 app.md의 «파일별 규칙 목차»에서 찾는다.

## 첫 화면 설치 파일 아이콘 · 설치 파일 공개 (2026-11-07 Bumm님, 팀장 전달 — Poster Studio와 같은 방식)
- **설치판 안에서는 같은 자리에 노란 «설치판 · 녹음하고 로컬에 저장» 표시 하나**(11/8 Bumm님 — Poster Studio 설치판의 표시와 같은 값, InKY 노랑 `#FFE700`. 처음 문구 «인터넷 없이 쓰는 설치판»을 같은 날 밤 Bumm님이 바꿨다). 첫 화면에만 보이고 녹음 · 미리보기 · 저장 화면에는 없다
- **단추**: `src/components/DownloadLink.tsx`. 첫 화면(`step === 1`)에만, 개인정보처리방침 링크 바로 왼쪽(같은 줄 · 같은 색 · 간격 8px). 글자 없이 Lucide `download` 하나, 1.15em, 밑줄 없음, 마우스를 올리면 커서만 손가락이고 `title`을 넣지 않는다. 화면 읽기 프로그램용 이름은 `aria-label`
  - 🟠 **휴대폰(폭 760 이하 · 가로로 눕힌 터치 휴대폰)과 설치판 안에서는 보이지 않는다** — 휴대폰에서는 Windows 설치 파일을 쓸 수 없고, 설치판은 이미 설치했다. 설치판은 브라우저 이름의 `Electron/`으로 가른다. 태블릿은 누르는 칸만 넓힌다(방침 링크를 덮지 않는다)
  - 🔴 **누르기 전에는 설치 파일 요청이 0건이어야 한다.** prefetch · preload · 서비스워커 미리 받기에 넣지 않는다(`e2e/download-link.spec.js`)
- **연결**: `firebase.json` `redirects` 302 → `https://storage.googleapis.com/inky-voice-cinema-download/VoiceCinema-Setup.exe`. 주소를 바꾸면 `src/config.ts`의 `SETUP_DOWNLOAD`와 리디렉션을 같이 고친다(`test/contract.test.js`가 맞춰 본다). 파일(11/8 2.0 약 240MB → 11/14 2.0.x 약 350MB)은 `public/`에 두지 않는다 — 배포가 그만큼 늘고 저장소에 넣을 수 없다
- 🔴 **공개 범위는 그 객체 하나다.** 버킷은 객체별 권한(균일 접근 끔)이고 버킷 권한에 공개 항목이 없다. 버킷에 `allUsers`를 주지 않는다(안의 파일이 전부 공개된다). 버킷을 «균일 접근»으로 바꾸지 않는다(객체 권한이 무시돼 403이 된다)
- **파일을 바꿀 때**(같은 이름으로 덮는다): `gcloud storage cp <exe> gs://inky-voice-cinema-download/VoiceCinema-Setup.exe --content-type=application/vnd.microsoft.portable-executable --content-disposition='attachment; filename="Voice Cinema Setup.exe"' --cache-control=no-cache --predefined-acl=publicRead --account=edutogether2015@gmail.com`
  - `--predefined-acl=publicRead`를 빼면 비공개로 덮여 403이 난다. 받는 이름은 이 `Content-Disposition`이 정한다(다른 주소로 넘어가면 `<a download>`의 이름이 듣지 않는다)
  - 🔴 **파일을 먼저 올리고 그 뒤에 아이콘을 배포한다** — 거꾸로 하면 그 사이 아이콘이 403이다
- **비용**: 한 번 받을 때 약 0.35GB(인터넷 송신 GB당 약 $0.12 → 한 번에 약 $0.04, 11/14 2.0.x 기준). 저장은 월 1센트 남짓
- 🟢 **2026-11-08 공개**(팀장 확인): 버킷 `inky-voice-cinema-download`(inky-voice-cinema · asia-northeast3 · 객체별 권한, Poster Studio `inky-poster-studio-download`와 같은 모양)에 `feat/vc-desktop` `fabfecd` 빌드(239,560,087바이트, SHA-256 `f2064049…54a9337`)를 올렸다. 라이브 링크 302 → 200(attachment) · 받은 파일 해시 같음 · 버킷 목록 익명 403을 확인했다. 아이콘은 그 뒤 `fece3fe` 배포로 나갔다
- 🟢 **지금 공개 파일은 2.0.4다 — 2026-11-16 00:47:22 공개**(353,928,923바이트 · SHA-256 `4062966e…c881`, 가지 `d8b54c9` — 메일 30편 나누기 포함, 그 전은 2.0.2 `df94aec7…`).
  원격이 끊긴 세션에서는 창 캡처가 옛 그림이라 9번(«이전 주소가 제안되지 않으며 …»)을 확인할 수 없어(11/14 팀장 결정 (나) · Bumm님 «2.0.3이 아니라 2.0.4»), Bumm님이 이 PC 앞에 계실 때 9번 다섯 번 · 13개 전부를 통과시킨 뒤 올렸다.
  2.0.3 `ca2f77df…`은 공개하지 않고 `desktop/release-2.0.3/`에 보관. 🟠 **이 2.0.4의 녹음실 미리보기는 11/14 판이다**(11/16 웹 정정판 «미리보기 끝»이 없다 — 다시 만들지는 따로 정한다).
  절차 기록은 `_docs/ops/HANDOFF_CURRENT.md` §0 «설치판 2.0.4 공개». 🟠 **시험은 출력 폴더를 `C:/…` 모양 · 세션 작업 폴더 안으로 준다** — Git Bash의 `/c/…`를 넘기면 Node가 `C:\c\…`를, 짧게 줄인다고 `C:/vc-out`을 주면 드라이브 맨 위에 폴더가 생긴다(11/14 둘 다 겪음)

## 메일 전달 서버 `/mail` (2026-11-08, 지시 팀장 — Bumm님 답 전달)
인터넷이 끊겨 QR을 못 만든 영화를, 인터넷이 돌아오면 담임 선생님께 메일로 보낸다(11/9 Bumm님 «담임교사 메일주소» — 전에는 «인솔 선생님»). 처음에는 설치판만 불렀고(근거는 설치판 가지의 `_docs/intents/2026-11-08-mail-delivery/intent.md`),
같은 날 웹(크롬)도 부르게 됐다 — 웹 화면 · 대기열은 아래 «웹 메일 전달» 절.
- 경로: `POST /mail` `{ to, items: [{ name, url }] }` → 서버가 메일 틀(`functions/mail.js`의 `buildMailMessage`)을 정해 Resend로 보낸다.
  보내는 사람 `Voice Cinema <voice-cinema@edutogether.kr>`(도메인 `edutogether.kr` 인증, 11/8 팀장). 받는 사람은 한 통에 한 명, 영화는 한 통에 30편까지
  🟠 **화면은 한 선생님 몫이 30편을 넘으면 30편씩 나눠 여러 통으로 보낸다**(11/14 감사, `src/lib/mailQueue.ts`의 `MAIL_BATCH` · `dueGroups`) — 전에는 한 통에 다 담아, 끊긴 동안 같은 주소를 31명 넘게 적으면
  서버가 400으로 거절하고 8번 뒤 «보내지 못함»이 됐다. `MAIL_BATCH`는 서버 `MAX_ITEMS`와 같아야 한다(`test/contract.test.js`). `src/lib/mailQueue.test.ts`가 61편 → 30 · 30 · 1을 본다(나누기를 빼면 빨간불 확인).
  설치판도 같은 코드라 master를 합쳐 다시 빌드해야 들어간다(2.0.3에는 없고 2.0.4에 든다)
- 🟠 **답장 주소(`reply_to`)는 행사 공용 메일 `edutogether2015@gmail.com`이다**(11/8 Bumm님) — edutogether.kr에는 받는 메일함(MX)이 없어 답장이 되돌아온다.
  본문 끝줄도 «궁금한 점은 이 메일에 답장해 주세요»다. 둘을 함께 바꾼다(`mail.test.js`가 본다)
- 🔴 **`/upload`와 같은 문 검사(`boothGuard`)를 거친다** — 인증 전 상한(분당 600) → `BOOTH_TOKEN` → App Check → 경로별 한도(업로드 분당 60, 메일 분당 20).
  메일 한도를 업로드 한도와 나누어 쓰지 말 것 — `functions/test/mail-rate-limit.test.js`가 따로 센다
- 🔴 **영화 주소는 이 버킷의 `dubs/` 공개 주소만 받고, 그 파일이 실제로 있어야 한다**(`validateMailRequest` · `exists()`) — 아니면 아무 링크나 우리 도메인 이름으로 보내는 통로가 된다
- 🔴 **업로드가 돌려주는 주소는 `…/dubs%2Fdub_….mp4`다**(`file.publicUrl()`이 저장 이름을 `encodeURIComponent`로 감싼다) — 검사는 풀어서 `dubs/` 바로 아래인지 본다(`dubObject`).
  11/8 실제 발송에서 «/» 그대로인 주소만 받던 검사가 진짜 주소를 400으로 거절했다. 가짜 링크로만 시험해 몰랐다 — 🔴 **시험의 가짜 주소는 진짜 모양(`%2F`)으로 쓴다**.
  `mail.test.js`가 진짜 `publicUrl()`로 만든 주소를 받고, `%2F`로 경로 넘기 · 두 번 감싼 주소 · 풀 수 없는 주소 · 같은 영화 두 모양을 거절하는지 본다(옛 검사로 빨간불 확인)
  - 🔴 **풀고 나면 `dubs/`로 시작하는 경로 넘기(`dubs%2F%2E%2E%2F…` · `dubs%2Fx%2F…` · 이름 뒤 `%2F..%2F…`)는 저장 이름 모양(`OBJECT_NAME`)의 `^` · `$`만이 막는다** — 둘 중 하나를 풀면
    `mail.test.js`가 빨간불이다(11/8 팀장 확인 요청으로 `^`를 빼 5개 · `$`를 빼 2개 실패 확인). 이름 모양을 느슨하게 하지 말 것
- 🔴 **메일 주소 · 이름 · 키를 로그에 남기지 말 것** — 로그는 «보냄: 영화 N편 (Resend 번호)»와 «발송 실패: 상태 오류 이름»뿐이다. Resend가 돌려준 오류 글도 읽지 않는다(받는 주소가 들어 있을 수 있다).
  검사 실패 글에도 입력값을 넣지 않는다. `mail-handler.test.js`가 로그 전체에서 주소 · 이름 · 키를 찾는다
- 🔴 **키는 `secrets: ['RESEND_API_KEY']`로만 읽는다** — Secret Manager(`RESEND_API_KEY` 버전 1, 11/8 팀장)에 있다. `functions/.env`에 넣지 않고, 출력 · 커밋 어디에도 남기지 않는다.
  배포 계정은 그 비밀 하나에만 권한이 있다. 키가 없으면 503(설치판은 대기에 남기고 나중에 다시 보낸다)
- 이름 40자 · 주소 254자. 주소 모양 규칙 · 길이(`MAIL_PATTERN` · `MAIL_MAX` · `NAME_MAX`)는 설치판 화면(`src/lib/mailAddress.ts`)과 같아야 한다 — 설치판 가지의 계약 시험이 대조한다.
  메일에 적는 장르 이름표는 `src/genres.ts`와 같아야 한다(`test/contract.test.js`)
- Resend 응답 해석(`sendViaResend`): 성공 → 200 `{ ok: true }`. 429 · 5xx · 연결 실패 · 15초 넘김 → 503(다시 보낼 것). 그 밖(키 · 도메인 · 주소 거절) → 502.
  무료 요금제는 하루 100통 · 달 3,000통이고 넘으면 429(그날은 503으로 대기에 남는다). 요청마다 `User-Agent`가 있어야 한다(없으면 Resend가 거절한다)
- 같은 메일을 두 번 보내지 않게 `Idempotency-Key`(받는 주소 · 제목 · 본문의 해시)를 붙인다 — Resend는 24시간 동안 같은 키를 한 번만 보낸다.
  🟡 실패한 응답도 그 키로 기억되는지는 Resend 문서에 없다(확인 못 함). 본문이 같으면 키가 같으므로, 같은 선생님께 같은 영화를 하루에 두 번 보낼 일은 없다
- 12/1 00:00 뒤에는 410 — 링크가 그때 사라진다(자동 삭제와 같은 기준 `isAfterCutoff`)
- 시험: `functions/test/mail.test.js`(검사 · 메일 틀 · 응답 해석) · `mail-handler.test.js`(진짜 핸들러, Storage · App Check · Resend를 가짜로) · `mail-rate-limit.test.js`.
  실제 Resend로 보내는 시험은 자동 시험에 넣지 않는다 — 키를 시험 환경에 두지 않는다
- 개인정보처리방침에 «네트워크 장애로 QR을 만들지 못한 경우에만 이름과 담임교사 메일주소를 입력받는다»(11/9 «인솔 선생님»에서 바꿈)(처음 «이름 또는 별명»을 11/8 Bumm님 «이름이라고만 해»로 고침) · 보관 자리(설치판은 암호화, 브라우저는 사이트 저장소) · Resend(미국 처리 · 보관, 발송 기록 30일)가 있다(11/8).
  Resend의 30일은 무료 요금제 기준이다 — 요금제를 바꾸면 방침도 고친다

## 웹 메일 전달 — 크롬에서도 끊기면 메일 칸을 띄운다 (2026-11-08 Bumm님 ⭐ «웹도 끊기면 메일 칸을 띄움», 팀장 전달)
웹에서 QR을 만들지 못하면(끊김 · 업로드 실패) 설치판과 같은 메일 칸(`MailHandoff`)을 띄운다. 영상 · 이름 · 주소는 그 사이트의 IndexedDB에 맡기고, 인터넷이 돌아오면
- 🟠 **2026-12-01 00:00(KST) 뒤에는 메일 칸을 띄우지 않고 «이 기기에 저장»이다**(R-74 — `Result.tsx`의 `afterPurge`). 위 설명은 그 전까지다.
올리기 → `/mail` → 지우기. 서버 · 화면은 설치판의 것을 그대로 쓴다(새 서버 · 새 비용 없음). 근거는 `_docs/intents/2026-11-08-web-offline-mail/intent.md`.
- 갈림: `src/lib/installer.ts`의 `IN_INSTALLER`(설치판 다리 `window.vcDesktop.mail`이 있는가). 설치판은 다리의 암호화 대기열, 웹은 `mailStoreWeb.ts`(DB `voice-cinema-mail` 1판, 저장소 `items` · `videos`)
- 🟠 **웹 보관은 암호화하지 않는다** — 열쇠를 둘 곳이 같은 브라우저뿐이라 암호화해도 지키는 것이 없다. 다른 사이트는 읽지 못하고, 부스 노트북의 크롬 프로필 안에 남는다(방침에 적었다)
- 🔴 **화면 문구의 조건 두 줄을 지우지 말 것**(팀장 지시) — «인터넷이 돌아올 때 이 창이 열려 있어야 보내져요.» · «크롬 기록(사이트 데이터)을 지우면 보내기 전 영화도 지워져요.»(`#mailConditions`, 웹에만).
  웹에는 창을 닫은 뒤 보내 줄 것이 없다(서비스워커 백그라운드 동기화는 크롬 전용이고 App Check · reCAPTCHA가 페이지에 묶여 있다)
- 🟠 **창이 여럿 열려도 한 번만 보낸다** — 전달은 Web Locks `voice-cinema-mail`(`ifAvailable`)을 잡은 창만 돈다. 잠금을 빼면 두 창이 같은 영화를 두 번 올리고 메일을 두 통 보낸다(`web-mail.spec.js` «창이 둘…», 빨간불 확인)
  - 🟠 **잠금을 잡은 창은 읽은 목록을 먼저 화면에 알린다**(`mailDelivery.ts`의 `deliver`, 11/9) — 빼면 다른 창이 이미 보내고 지운 뒤 잠금을 잡은 창이 빈 목록을 알리지 않아 «메일 대기 1건»이 끝까지 남는다.
    «같은 때 돌아옴»으로 두면 어느 창이 먼저 잡느냐에 따라 갈려 11/9 Q1 CI에서만 떨어졌다 — 지금 시험은 올리기를 붙잡아 둘째 창이 먼저 잡게 정한다(옛 코드 · 잠금 뺀 코드 모두 빨간불 확인)
- 🔴 **보내지 못한 것은 2026-12-01 00:00(한국 시간) 뒤 처음 열 때 지운다**(`MAIL_PURGE_AT`) — 자동 삭제 · 서버 410과 같은 경계다. `test/contract.test.js`가 `isAfterCutoff`와 대조하고, `web-mail.spec.js`가 1초 전 · 그 시각을 본다
- 🟠 **«이 기기에 저장»은 휴대폰에서만**(2026-11-09 Bumm님 직접 지시, 팀장 전달 — `Result.tsx`의 `onPhone`, `public/fit.js`의 `data-fit` `phone` · `none`) — PC · 패드 · 설치판은 QR을 못 만들면 늘 메일 칸이다.
  장애 화면은 기기와 상관없이 제목 «네트워크 장애로 QR코드를 만들지 못했어요»와 «다시 제작하기»(QR 만들기를 다시 해 봄 — 되면 QR 화면, 안 되면 그 화면 그대로)를 둔다.
  메일 칸은 안내 «네트워크가 복구되면 담임 선생님 메일 주소로 영화 링크를 보내드려요.» · 이름표 «담임교사 메일주소», 휴대폰은 «아래 단추를 눌러 이 기기에 저장해 주세요.».
  연결이 없다고 기기가 알리면 «다시 제작하기»는 올리지 않고 «다시 만드는 중…»만 0.8초 보인다(`RETRY_MIN_MS`). `e2e/dubbing-flow.spec.js`(휴대폰 · PC) · `web-mail.spec.js`(다시 제작하기)가 고정한다
- 저장소가 막혀 맡기지 못하면(설명서 점검 «크롬 설정»을 안 한 PC) 적던 칸으로 돌아와 «이 기기에 맡기지 못했어요…»를 알리고 «다시 제작하기»를 기다린다 — «이 기기에 저장»으로 가지 않는다(11/9, `web-mail.spec.js`).
  IndexedDB가 아예 없는 PC 브라우저도 메일 칸을 띄운다(맡기려 하면 같은 알림, `dubbing-flow.spec.js`)
- 🟠 **자동 다시 보내기는 서버가 4xx로 거절한 것만 8번에서 멈춘다**(11/8 팀장 결정, `src/lib/mailQueue.ts`의 `afterFailure`) — 연결 실패 · 시간 초과 · 5xx는 창이 열려 있는 동안
  30초부터 두 배씩 늘어 5분마다 계속 다시 보낸다. KT EGG처럼 와이파이는 살아 있고 LTE만 끊기면 `navigator.onLine`이 참이라 online 이벤트가 오지 않는다 — 전에는 그때 22분 뒤 «보내지 못함»에 남아
  운영자가 대기 단추에서 다시 보내야 했다. 상태는 업로드 · 메일 응답의 `HttpError`(`src/lib/upload.ts`)로 가른다. 설치판도 같은 코드다(설치판은 켤 때 «보내지 못함»까지 다시 보낸다)
- 🔴 **`upload.ts`의 `loadRecaptcha`와 실패 정리(스크립트 · `grecaptcha` · `___grecaptcha_cfg` 지우기)를 빼지 말 것**(11/8 실제 발송에서 찾음) — 끊긴 채 연 창은 App Check SDK가
  넣은 reCAPTCHA 스크립트가 실패해도 그대로 남아, 인터넷이 돌아온 뒤에도 토큰 교환을 한 번도 하지 않고 업로드가 401(«App Check 토큰 없음»)로 네 번 떨어졌다(설치판도 같다).
  지금은 App Check를 켜기 전에 스크립트를 직접 받고, 실패하면 흔적을 지워 다음 요청 때 처음부터 다시 받는다. 로더가 넣는 gstatic 스크립트의 실패도 document의 잡기 단계에서 본다.
  `upload-appcheck-wait.spec.js`의 «reCAPTCHA를 처음에 받지 못해도…»가 고정한다(로더 없음 · 정리 없음 · gstatic 실패 무시, 셋 다 빨간불 확인)
- 시험: `e2e/web-mail.spec.js`(끊김 → 메일 칸 → 맡김 → 돌아오면 올리고 보내고 지움 · 새로고침 뒤 이어서 · 두 창 · 12/1 지우기 · 저장소 막힘). 끊김은 `navigator.onLine`을 시험이 쥐어 흉내 낸다.
  `/upload` · `/mail`은 가로챈다(주소는 가짜). 조사 도구(`tools/verify/viewport-survey.mjs`)도 `/mail`을 가로채 늘 503으로 답한다 — 메일 확인 · 대기 화면(`16b` · `16c`)을 찍은 뒤 전달이 돌아도 밖으로 나가지 않는다
- 🟠 **실제 발송 확인은 세 걸음이다**(Playwright로 띄운 창은 App Check가 403이고 그 프로필은 24시간 묶인다) — ① Playwright로 늘 끊긴 창을 띄워 더빙 · 메일 칸 · 맡김까지(캡처)
  ② 같은 프로필을 자동화 없이 띄워 바깥 연결을 열면 저절로 올리고 보낸다(Chromium 넷로그로 요청 · 상태만 본다) ③ 다시 Playwright로 열어 IndexedDB가 비었는지 본다.
  창은 정본 주소를 설치판과 같은 가로채기(`desktop/bundle.js`)로 띄운다(정본 주소여야 reCAPTCHA 허용 도메인 · 업로드 허용 출처를 지난다). 받는 주소는 기록 · 캡처에 남기지 않는다
- 미리보기 채널 주소에서는 메일 칸을 띄우지 않고 이 기기에 저장으로 간다 — 서버가 그 출처를 받지 않아 맡겨 두면 영영 보내지지 않는다(`Result.tsx`의 `PREVIEW`). 그 화면에는 «다시 제작하기»도 두지 않는다(늘 막힌다).
  `e2e/web-mail.spec.js`의 «미리보기 채널 주소»가 그 주소를 로컬 서버로 이어 흉내 내 고정한다(판정을 빼면 메일 칸이 떠 빨간불)

## 첫 화면 «의견 보내기» — Poster Studio와 똑같이, 2026-11-14 00:00(KST)에 배포 없이 빠진다 (2026-11-08 Bumm님, 팀장 전달)
웹 첫 화면 링크 줄 맨 왼쪽(방침 링크와 같은 글자 · 색)에 «의견 보내기». 창에는 이름(1~40자)과 의견(1~500자) 두 칸이고, 창 문구 · 단추 · «함께 보내는 것 / 보내지 않는 것» 줄은 Poster Studio(422f9b8)와 같다.
설계는 Poster Studio의 Firestore + 카카오톡 «나에게 보내기»를 그대로 옮겼다(읽기만 했다). 근거는 `_docs/intents/2026-11-08-field-feedback/intent.md`.
- **설치판에는 없다**(11/8 Bumm님 — 설치판은 인터넷이 안 되는 것이 기준). `FestivalHeader.tsx`가 `IN_INSTALLER`로 가른다
- 함께 보내는 것(서버가 받는 여섯 칸): 이름 · 의견 · 판 번호(화면 번들 이름) · 화면 크기 · 기기(`data-fit`) · 단계. 녹음 · 영화는 보내지 않는다.
  이름은 그 기기에 기억해 다음에 열면 의견 칸에서 시작한다(`localStorage` `voiceCinema.feedbackName`). 휴대폰(`phone` · `none`)은 설명글 없이 칸만 작게
- 🔴 **닫힘 시각은 `src/config.ts`와 `functions/feedback.js`의 `FEEDBACK_CLOSE_AT` 둘을 함께 바꾸고, 방침 문구도 고친다** — `test/contract.test.js`가 셋을 대조한다.
  화면은 남은 시간만큼(1분마다 · 화면이 다시 보일 때 다시 재어) 타이머를 걸어 그 순간 링크와 열린 창을 함께 내린다. 서버는 그 시각부터 410이다
- 🟠 **서버의 닫힘 검사를 `boothGuard` 뒤로 옮기지 말 것** — 토큰 없는 요청이 403을 받아 «닫혔다»를 알 수 없다(`feedback-handler.test.js`, 옮기면 빨간불)
- 서버 `POST /feedback`: 닫힘(410) → `boothGuard`(인증 전 상한 → 부스 토큰 → App Check → 의견 한도 분당 10, 메모리) → JSON만(415) · 본문 8kb · 여섯 칸 검사(400) →
  Firestore `feedback`에 저장(실패하면 503) → 카카오톡 알림(머리말 `[Voice Cinema 의견]`, 200자). 알림이 실패해도 저장됐으면 200이다
  - Poster Studio의 Firestore 한도 계수(IP 10분 10건 · 하루 300건)는 옮기지 않았다 — Voice Cinema는 App Check와 문 검사의 메모리 한도로 막는다
  - 🟠 **서버가 답하는 시간(`FEEDBACK_REPLY_BUDGET_MS` 10초)에 5초를 더한 값이 화면의 기다림(`src/lib/feedback.ts` 15초) 이하여야 한다** — 넘으면 저장됐는데 화면은 실패로 보고, 다시 누르면 두 번 저장 · 알림된다(계약 검사)
- 🔴 **Firestore 규칙은 브라우저의 모든 읽기 · 쓰기를 막는다**(`firestore.rules`) — 이름 · 의견 · 카카오 토큰이 있다. 서버(Admin SDK)만 쓴다.
  배포는 `deploy.yml`의 `--only firestore:rules,storage,functions`로 함께 나간다 — 빼면 콘솔의 처음 규칙이 그대로 남는다(계약 검사)
- **카카오 연결**: `GET /kakao/start` → 카카오 로그인 → `/kakao/callback`이 토큰을 Firestore `kakaoAuth/owner`에 둔다. 한 번 쓰는 `state`(10분 · 해시로 저장 · 거래로 지움)로 연결을 위조하지 못하고,
  🔴 **이미 연결된 카카오 계정과 다른 계정으로 다시 연결하면 403이고 덮어쓰지 않는다**(Poster Studio와 같다) — 그래서 배포 직후 Bumm님 계정으로 먼저 연결한다(먼저 연결한 계정이 받는다)
- 키는 Secret Manager `KAKAO_REST_API_KEY` · `KAKAO_CLIENT_SECRET`(**«Voice Cinema 카카오 앱»**의 값 — 11/8 Bumm님 결정, Poster Studio 앱이 아니다)만 쓴다 — 출력 · 커밋 · `.env` 어디에도 두지 않는다.
  그 앱의 리다이렉트 URI(`…/voiceCinema/kakao/callback`) · 웹 도메인(`https://voice.edutogether.kr`) · 카카오 로그인 · 동의항목 «카카오톡 메시지 전송»은 Bumm님이 콘솔에서 직접 넣는다.
  🟠 **함수는 배포할 때 비밀의 판 번호를 고정한다**(라이브 `RESEND_API_KEY`가 판 1로 고정된 것을 확인) — 키에 새 판을 넣으면 배포가 한 번 나가야 읽는다(문서만 바뀐 커밋은 배포를 건너뛰므로 빈 커밋).
  판 번호는 `gcloud run services describe voicecinema --region asia-northeast3`의 `secretKeyRef.key`로 본다(값은 보이지 않는다)
  배포 계정은 그 두 비밀에 `secretmanager.viewer`만 있다(Poster Studio 11/5 결정 — admin을 주지 않는다), 실행 계정은 `secretAccessor`
- **예약 함수 `feedbackMaintenance`**(매일 04:00 KST): 받은 지 90일 지난 의견을 지우고(500건씩) 카카오 토큰을 갱신한다. 둘은 따로 돌고 하나라도 실패하면 실행이 실패로 끝난다
- **내보내기 · 지우기**: `node tools/feedback-export.mjs export <폴더>`(CSV · JSON) → `delete <json> --confirm`(그 json에 적힌 문서만). 결과 폴더를 저장소 안에 두지 않는다
- 🔴 **로그에 이름 · 의견 · 키 · 토큰을 남기지 않는다** — 문서 번호 · 알림 결과 · 카카오 오류 상태와 코드만(`feedback-handler.test.js`가 로그 전체에서 찾는다)
- 🟠 **손가락 기기의 누르는 칸은 투명한 덧칸(`feedback.css`의 `::after`)으로 넓힌다 — 링크 상자를 키우지 말 것.** 첫 판은 상자를 44px로 키워 아래 설명 글을 덮었고,
  폭 320 휴대폰(비율 0.82)에서는 화면 36px뿐이었다. 덧칸은 화면 44px 이상(`max(44px, 44px × --fit-undo)`), 위로 7px(InKY 단추 칸이 끝나는 곳) · 옆으로 4px(설치 아이콘 칸과 맞닿음).
  `z-index:1`을 빼지 말 것 — 낮은 휴대폰(375×553)에서 아래 제목 칸이 덧칸을 덮어 31px였다. `e2e/feedback.spec.js`가 320×568 · 375×553 · 1024×768에서 `elementFromPoint`로 잰다
- 조사 도구(`tools/verify/viewport-survey.mjs`)의 터치 판정은 상자 높이가 아니라 `elementFromPoint`로 실제로 눌리는 높이를 잰다(덧칸은 넣고 덮인 곳은 뺀다)
- 키보드 탭 순서 시험(`home-keyboard` · `gallery-reveal`)은 닫힘 시각 전에만 «의견 보내기» 칸을 지난다 — 11/14 뒤에는 링크가 없어 그 칸을 건너뛴다

---
paths:
  - "functions/**"
  - "src/lib/upload.ts"
  - "src/config.ts"
  - "src/logic.ts"
  - "storage.rules"
  - "firestore.rules"
  - "firebase.json"
  - "test/contract.test.js"
---
# 서버(Functions) · 업로드 · 보안

app.md에서 문장 그대로 옮긴 규칙이다(2026-11-29 최적화 2단계). «위» · «아래» · «… 절»이 가리키는 곳이 이 파일에 없으면 app.md의 «파일별 규칙 목차»에서 찾는다.

### 서버 — 업로드 타임아웃
- **업로드 타임아웃을 한쪽만 고치지 말 것** — `src/config.ts`의 `UPLOAD_TIMEOUT_MS`와 `functions/index.js`의
  `timeoutSeconds`를 항상 같은 값으로(현재 110초). 서버가 먼저 끊으므로 클라이언트만 늘리면 효과가 없다.
  어긋나면 `test/contract.test.js`가 실패한다 — 그 테스트를 고쳐 통과시키지 말고 값을 맞출 것
### 서버 — 메모리 · 동시성 · 카카오 연결 · CORS · 업로드 검사
- **`voiceCinema`의 `concurrency: 1`을 올리지 말 것** — 요청 하나가 큰 본문을 붙들어, 겹치면 OOM으로 다른 학생 요청까지
  연쇄로 죽는다. 처리량은 `maxInstances`가 담당한다
- 🟠 **`voiceCinema`의 `memory: '512MiB'`를 256MiB로 되돌리지 말 것**(2026-11-14 감사, 행사 당일) — 완성본(21~30초)이 들어와 업로드 본문이
  최대 22.8MB가 되자 256MiB 인스턴스가 «Memory limit of 256 MiB exceeded»를 50번(09:31~15:59, 최대 338MiB) 내고 업로드 500이 10번 났다(모두 화면의
  재시도로 200, 잃은 영화 0). 9/7에 잡은 256MiB는 10초 장면 기준(실측 ≈ 180MB)이었다. 확인은
  `gcloud logging read 'resource.labels.service_name="voicecinema" AND textPayload:"Memory limit"' --project inky-voice-cinema --account=edutogether2015@gmail.com --freshness=1d`
  - 🟠 **512MiB 실사용 확인 대기**(11/14 Bumm님 결정 (가), 팀장 전달) — 512MiB 배포(11/14 오후) 뒤에는 부스가 닫혀(16:00) 큰 업로드가 아직 없다. 시험 업로드는 하지 않고,
    **다음에 실제로 쓸 때 첫 큰 업로드(본문 15MB 이상)의 기록으로** 200 · «Memory limit» 0번을 확인한 뒤 이 줄을 🟢로 바꾼다(위 명령 · 크기는 업로드 성공 줄 `[upload:…] 성공: … (N바이트)`의 바이트 — 저장 이름은 공개 주소라 보고에 옮기지 않는다).
    🟠 **같은 첫 업로드가 `@google-cloud/storage` 8.4.0(11/14 판 올림)의 실제 `save` · `makePublic`을 처음 확인한다**(11/16 재감사) — 함수 시험은 Storage를 가짜로 바꿔 끼우고 진짜 Storage 객체는 `publicUrl()`만 쓴다.
    타입 · 구현 · 릴리스 노트로는 같다고 봤다. 11/16 00:36 기준 배포(11/14 18:55) 뒤 업로드 0번 · «Memory limit» 0번
- 🟢 **`/kakao/start` · `/kakao/callback`은 의견이 닫힌 뒤(`FEEDBACK_CLOSE_AT`) 410이다**(11/14 감사) — 연결은 의견 알림에만 쓴다. 열어 두면 문 검사 없이
  부를 때마다 연결 대기 칸에 Firestore 쓰기가 일어났다. 저장된 토큰의 매일 갱신은 그대로 돈다(`feedback-handler.test.js`)
- **CORS 허용 출처 정규식의 앵커(`^`/`$`)를 풀지 말 것** — 부모 도메인 항목이 서브도메인을 매치하지
  않는 게 불편하다고 앵커를 느슨하게 하면, 공격자가 가진 도메인의 서브도메인이나 접미사 위조
  (`https://edutogether.kr.attacker.com`)까지 통째로 열린다. 서브도메인을 허용해야 하면 앵커를 푸는 대신
  **항목을 하나 더 추가한다**
- **CORS 허용 출처 정규식에서 점(`.`)의 이스케이프를 빠뜨리지 말 것** — 정규식에서 맨 점은 "아무 문자
  하나"라, `edutogether.kr`이 `edutogetherXkr`에도 매치된다. **앵커가 멀쩡해도 이건 안 막힌다**
- 위 두 규칙은 `functions/test/allowed-origins.test.js`가 고정한다 — 지금 있는 주소를 나열하는 것에 더해
  **목록에 들어오는 모든 규칙이 앵커를 갖추고 점을 이스케이프했는지**를 검사하므로, 앞으로 추가되는
  항목까지 덮는다
- **`app.set('trust proxy', 1)`을 `true`로 바꾸지 말 것** — 클라이언트가 `X-Forwarded-For`를 위조해 레이트리밋을
  무력화할 수 있다(실제 스푸핑으로 재현·검증됨)
- **`/upload`의 검사 순서를 바꾸지 말 것** — 헤더만 보는 검사(인증 전 상한 → `BOOTH_TOKEN` → App Check →
  업로드 한도)를 통과한 요청에만 본문을 파싱한다(2026-10-05부터 한도가 둘이다). 순서가 뒤집히면 인증 안 된 요청에 28MB 파싱 비용을 물릴 수 있다
## 레이트리밋은 "있다"가 아니라 "그 자리에서 불린다"를 검사한다 (2026-09-10)
`functions/test/validate.test.js`는 `createRateLimiter`라는 **순수 함수만** 검사한다. 그래서
`/upload` 핸들러가 그 함수를 **부르지 않게** 만들어도 유닛 57개가 전부 통과했다 — 실제로
확인했다(무력화 후 요청 70개가 전부 403, 429가 한 번도 안 나옴). **한도를 강제하는 함수가
있는 것과, 그 함수가 실제로 그 자리에서 불리는 것은 다른 문제다.**

`functions/test/upload-rate-limit.test.js`가 **진짜 핸들러를 띄워** 고정한다(2026-10-05부터 두 가지):
인증 전 요청은 분당 600을 넘으면 429, 그리고 **인증 전 요청이 아무리 와도 인증된 업로드는 60번까지
통과하고 61번째부터 429**. 인증은 App Check 검증만 가짜로 바꿔 만들고, 본문이 비어 400에서 멈추므로
Storage에 닿지 않는다. 저장 이름과 덮어쓰기 방지는 `upload-naming.test.js`, 자동삭제 실패 보고는
`cleanup-report.test.js`가 같은 방식(진짜 핸들러·예약 함수)으로 고정한다 — 넷 다 일부러 되돌려 빨간불을 확인했다.

- **이 테스트를 "느리다"고 지우지 말 것** — 부스 와이파이는 NAT로 공인 IP 하나를 같이 쓴다.
  이 방어가 조용히 빠지면 스크립트 하나가 업로드를 무제한으로 때려도 아무도 모른다
- **CodeQL이 `js/missing-rate-limiting`(high)으로 이 자리를 지적하는데 오탐이다** —
  `express-rate-limit` 같은 미들웨어 모양만 찾아서 핸들러 안에서 직접 검사하는 구현을 못 본다.
  지적을 지우려고 구현을 미들웨어로 바꾸지 말 것 — 지금 것이 실측으로 도는 것이 확인돼 있다.
  🟢 2026-11-14 열려 있던 #7~#9(`functions/index.js`의 `/upload` · `/mail` · `/feedback`)를 이 근거로 «오탐»으로 닫았다(지시 Bumm 11/14, 팀장 전달 — 닫을 때 남긴 근거: `boothGuard`가 `createRateLimiter`로
  IP별 분당 한도를 직접 셈 · 업로드 60 · 메일 20 · 의견 10 · 인증 전 600 · 진짜 핸들러 시험 셋이 429를 확인)
- 🟢 **`tools/verify/layout-compare.mjs`의 `js/regex-injection`(#6)도 오탐이다** — 배포되지 않는 로컬 비교 도구의 `--ignore` 정규식이고, 돌리는 사람이 자기 명령줄에 직접 넣는 값이다.
  서버 · 화면 어디에도 실리지 않는다. 같은 날 같은 근거로 닫았다
- **`public/vendor/ffmpeg/worker.js`의 CodeQL 지적도 오탐이다** — `importScripts(_coreURL)`의
  `_coreURL`은 `src/lib/ffmpeg.ts`가 넘기는 **소스에 박힌 절대경로**(`/vendor/ffmpeg-core/ffmpeg-core.js`)를
  blob으로 바꾼 것이라 사용자 값이 닿지 않는다. **벤더 파일을 직접 고치지 말 것** — 업그레이드에서 날아간다

## Firebase 웹 API 키의 제한 — 이 세션에서 직접 확인된다 (2026-09-11 확인)
`src/config.ts`의 `FIREBASE_CONFIG.apiKey`는 **설계상 공개되는 식별자**다. 다만 "공개돼도 되는
키"는 **그 키에 제한이 걸려 있을 때만** 참이므로, 감사 때마다 값이 아니라 **제한**을 본다.

**콘솔에 들어갈 필요 없다. 이 세션에서 한 줄로 확인된다:**

```bash
gcloud services api-keys list --project=inky-voice-cinema --format=json
```

🟢 **2026-09-11 확인 결과** — `Browser key (auto created by Firebase)` 한 개뿐이고, **API 제한이
걸려 있다**(Firebase가 자동 생성하는 27개 목록: `firebase`, `firebaseappcheck`, `firebasestorage`,
`firestore`, `identitytoolkit`, `securetoken` 등). **리퍼러·IP 제한은 없다.**

- 실제 방어선은 **App Check 토큰 검증**이고, `storage.rules`가 클라이언트 직접 접근을 전부
  막으며, 업로드는 `BOOTH_TOKEN`과 레이트리밋을 추가로 통과해야 한다. 그래서 리퍼러 제한이
  없는 것이 이 구조에서는 결함이 아니다
- ⚠️ **"Firebase 계열로만 한정"이라고 뭉뚱그리지 말 것** — 자동 생성 목록에는 `sqladmin`,
  `logging`, `datastore` 처럼 Firebase 밖의 항목도 섞여 있다. API 키만으로는 그 API들을
  호출할 수 없어(OAuth가 따로 필요하다) 실질 위험이 없을 뿐이다
- 🟠 **다음 감사에서 이 항목을 "콘솔이라 못 본다"로 대표에게 올리지 말 것** — 위 명령으로 직접
  본다. **못 한다고 올리면 그건 대표의 시간이 된다.** 이 저장소에서 실제로 그렇게 올렸다가
  팀장이 지적했다(2026-09-11)

## 행사 주간 서버 예열 `keepWarm` — 11/14까지 9~18시 5분마다 GET / (2026-11-09 Bumm님, 팀장 전달 — Poster Studio와 같은 방식)
오래 쉬고 처음 오는 요청은 인스턴스를 새로 띄우느라 늦다(라이브 실측: 새로 뜬 뒤 GET / 1.74초 · 첫 업로드 1.86초, 깨어 있을 때 0.003초 · 1.17초). 근거는 `_docs/intents/2026-11-09-keep-warm/intent.md`.
- 예약 함수 `keepWarm`(`functions/keepWarm.js`): `*/5 9-18 9-14 11 *`(서울) — 11/9~11/14 9:00~18:55에 `voiceCinema` GET /을 부른다.
  업로드 · 메일 · 의견 · 카카오가 모두 같은 `voiceCinema` 함수라 이 한 번으로 다 데워진다. 실패해도 실행을 실패로 끝내지 않는다(다음 5분에 다시 부른다)
- 🟠 **예약식에는 연도가 없다** — 내년 11월 9~14일에도 깨어난다. 그래서 `KEEP_WARM_UNTIL`(2026-11-15 00:00 KST)부터는 아무것도 부르지 않는다. 이 검사를 빼지 말 것
- 🔴 **최소 인스턴스(`minInstances`)로 바꾸지 말 것** — 쉬는 동안에도 돈이 든다. 예약 작업은 이것으로 셋(자동 삭제 · 의견 정리 · 예열)이고, Cloud Scheduler 무료 몫(결제 계정당 3개) 안이다 —
  이 결제 계정에는 이 프로젝트 하나뿐이다(11/9 확인). 넷째 작업을 만들면 한 달 약 0.10달러가 붙는다
- 확인: `gcloud scheduler jobs list --location asia-northeast3 --project inky-voice-cinema --account=edutogether2015@gmail.com`(ENABLED), 기록은 `[keepWarm] ping 200`.
  `functions/test/keep-warm.test.js`가 부를 때 · 멈출 때(11/15 00:00과 1초 전) · 실패 · 배포되는 예약을 고정한다

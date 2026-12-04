/* global location, URLSearchParams, Navigator, Response, HTMLMediaElement, AudioContext, CSSMediaRule, CSSContainerRule, CSSSupportsRule, DOMException, sessionStorage */
/* Voice Cinema 화면 편집판 — 앱(iframe) 안에서 앱보다 먼저 도는 준비(2026-10-23, 팀장 전달).
   밖으로 나가는 요청은 없다: 업로드는 페이지 안에서 답하고(서버도 바깥 주소를 막는다), 마이크는 진짜 마이크가 아니라 소리굽쇠 같은 가짜 소리다.
   태블릿 · 휴대폰 갈래는 터치 기기처럼 보이게 한다 — 브라우저 이름표(UA) · 터치 수 · «마우스가 있나» 질문(matchMedia)과 CSS의 hover · pointer 조건까지.
   소리는 끈다. 앱 코드는 바꾸지 않는다. */
(() => {
  const q = new URLSearchParams(location.search);
  const cls = q.get('__class') || 'pc';
  const touch = cls !== 'pc';

  // ───── 터치 기기 흉내 ─────
  if (touch) {
    const ua = cls === 'phone'
      ? 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
      : 'Mozilla/5.0 (Linux; Android 14; SM-X710N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
    Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua, configurable: true });
    Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5, configurable: true });
  }
  // 카카오톡 안에서 열었을 때: 이름표에 KAKAOTALK을 붙이고, «바깥 브라우저로 이미 한 번 넘겼다» 표시를 미리 남겨 둔다 —
  // 앱이 kakaotalk:// 주소로 넘어가려 하지 않고 곧바로 «바깥 브라우저에서 열어 주세요» 안내를 보인다(카카오톡이 설치된 PC에서 앱이 열리지 않게)
  if (q.get('__screen') === 'kakao') {
    const base = navigator.userAgent;
    Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => `${base} KAKAOTALK 25.8.2`, configurable: true });
    try { sessionStorage.setItem('vc-kakao-external-tried', '1'); } catch { /* 저장소가 막혀도 iframe 격리가 바깥 주소 열기를 막는다 */ }
  }
  // hover · pointer 조건을 터치 기기 값으로 바꾼다 — 참은 (min-width:0px), 거짓은 (max-width:-1px)으로 갈아 끼워 다른 조건과 «and»로 묶여도 문법이 맞다
  const YES = '(min-width: 0px)', NO = '(max-width: -1px)';
  const asTouch = (m) => m
    .replace(/\(\s*hover\s*:\s*hover\s*\)/g, NO).replace(/\(\s*hover\s*:\s*none\s*\)/g, YES)
    .replace(/\(\s*pointer\s*:\s*fine\s*\)/g, NO).replace(/\(\s*pointer\s*:\s*coarse\s*\)/g, YES)
    .replace(/\(\s*any-hover\s*:\s*hover\s*\)/g, NO).replace(/\(\s*any-pointer\s*:\s*fine\s*\)/g, NO);
  if (touch) {
    const mm = window.matchMedia.bind(window);
    window.matchMedia = (query) => mm(asTouch(String(query)));
    const fix = (rules) => {
      for (const r of rules) {
        if (r instanceof CSSMediaRule) { const t = asTouch(r.media.mediaText); if (t !== r.media.mediaText) r.media.mediaText = t; }
        if (r.cssRules && (r instanceof CSSMediaRule || (window.CSSContainerRule && r instanceof CSSContainerRule) || r instanceof CSSSupportsRule)) fix(r.cssRules);
      }
    };
    const fixAll = () => { for (const s of document.styleSheets) { try { fix(s.cssRules); } catch { /* 다른 출처 시트는 없다 */ } } };
    document.addEventListener('DOMContentLoaded', fixAll);
    window.addEventListener('load', fixAll);
    new MutationObserver(fixAll).observe(document.documentElement, { childList: true, subtree: true });
  }
  // 스크롤 막대는 폭을 차지하지 않게 감춘다(스크롤은 그대로) — 데스크톱 막대(15px)가 390 폭을 375로 줄이지 않게
  { const sb = document.createElement('style'); sb.textContent = '*{scrollbar-width:none!important}'; document.head.append(sb); }

  // ───── 시작 화면(로고) ─────
  // 시작 화면을 고칠 때만 사라지는 애니메이션(splashOut)을 처음에서 멈춰 붙잡아 둔다(로고 · 막대는 그대로 움직인다).
  // 애니메이션을 아예 빼면 앱이 «이미 끝났다»고 보고 바로 걷어 낸다(src/lib/splash.ts). 다른 화면에서는 기다리지 않고 바로 걷어 낸다
  if (q.get('__screen') === 'splash') { const st = document.createElement('style'); st.textContent = '#splash{animation-play-state:paused!important}'; document.head.append(st); }
  else document.addEventListener('DOMContentLoaded', () => { document.getElementById('splash')?.remove(); document.body.classList.add('app-ready'); });

  // ───── 서비스워커는 띄우지 않는다(앱 사본을 바꿔도 옛것이 남지 않게) ─────
  if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});

  // ───── 업로드: 페이지 안에서 답한다(밖으로 안 나간다) ─────
  // __vcHoldUpload면 «저장 중»에 머물고, __vcFailUpload면 실패(인터넷이 안 될 때 화면)
  const net = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const u = String((input && input.url) || input);
    if (/cloudfunctions\.net|\/voiceCinema\b/.test(u)) {
      if (window.__vcHoldUpload) return new Promise(() => {});
      await new Promise((r) => setTimeout(r, 200));
      if (window.__vcFailUpload) return new Response('{"ok":false,"error":"editor"}', { status: 503, headers: { 'content-type': 'application/json' } });
      return new Response(JSON.stringify({ ok: true, url: 'https://storage.googleapis.com/inky-voice-cinema.firebasestorage.app/dubs/editor-sample.mp4' }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (/^https?:/i.test(u) && !u.startsWith(location.origin)) throw new TypeError('편집판은 바깥 주소를 부르지 않습니다: ' + u);
    return net(input, init);
  };

  // ───── 가짜 마이크: 낮은 소리굽쇠 소리(진짜 마이크는 열지 않는다) ─────
  const md = navigator.mediaDevices || {};
  if (!navigator.mediaDevices) Object.defineProperty(navigator, 'mediaDevices', { value: md, configurable: true });
  md.getUserMedia = async () => {
    if (q.get('__screen') === 'micdenied') throw new DOMException('편집판: 마이크 허용을 거부한 경우', 'NotAllowedError');
    const ac = new AudioContext();
    const osc = ac.createOscillator(), gain = ac.createGain(), out = ac.createMediaStreamDestination();
    osc.frequency.value = 220; gain.gain.value = 0.2;
    osc.connect(gain).connect(out); osc.start();
    ac.resume().catch(() => {});
    return out.stream;
  };
  md.enumerateDevices = async () => [{ kind: 'audioinput', deviceId: 'vc-editor', label: '편집판 가짜 마이크', groupId: 'vc' }];
  if (navigator.permissions) { const pq = navigator.permissions.query.bind(navigator.permissions); navigator.permissions.query = (d) => (d && d.name === 'microphone' ? Promise.resolve({ state: 'granted', onchange: null, addEventListener() {}, removeEventListener() {} }) : pq(d)); }

  // ───── 소리 끄기 ─────
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) { this.muted = true; return play.apply(this, a); };

  // ───── 멈춰 두기(3·2·1 · 녹음 중처럼 저절로 지나가는 화면을 편집하는 동안) ─────
  // 편집판이 __vcFreeze()를 부르면 앱의 시계(setTimeout · setInterval · requestAnimationFrame) · 영상 · 애니메이션이 멈추고,
  // __vcThaw()(«앱 조작»)를 부르면 멈춘 동안 미뤄 둔 것까지 이어서 흐른다. 덧그림은 멈추지 않는 시계(__vcRAF)로 따라간다.
  let frozen = false, held = [], pausedMedia = [], freezeStyle = null;
  const st = window.setTimeout.bind(window), si = window.setInterval.bind(window), raf = window.requestAnimationFrame.bind(window);
  window.__vcRAF = raf;
  window.setTimeout = (fn, ms, ...a) => st(typeof fn === 'function' ? (...x) => { if (frozen) held.push(() => fn(...x)); else fn(...x); } : fn, ms, ...a);
  window.setInterval = (fn, ms, ...a) => si(typeof fn === 'function' ? (...x) => { if (!frozen) fn(...x); } : fn, ms, ...a);
  window.requestAnimationFrame = (fn) => raf((t) => { if (frozen) held.push(() => window.requestAnimationFrame(fn)); else fn(t); });
  const playing = HTMLMediaElement.prototype.play;
  window.__vcFreeze = () => {
    if (frozen) return;
    frozen = true;
    pausedMedia = [...document.querySelectorAll('video, audio')].filter((m) => !m.paused);
    for (const m of pausedMedia) m.pause();
    freezeStyle = document.createElement('style'); freezeStyle.textContent = '*,*::before,*::after{animation-play-state:paused!important;transition:none!important}'; document.head.append(freezeStyle);
    // 멈춘 동안 누가 다시 틀어도(카드 재생 감시 등) 틀지 않는다
    HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
  };
  window.__vcThaw = () => {
    if (!frozen) return;
    frozen = false;
    HTMLMediaElement.prototype.play = playing;
    freezeStyle?.remove();
    for (const m of pausedMedia) m.play().catch(() => {});
    const run = held; held = [];
    for (const f of run) f();
  };
})();

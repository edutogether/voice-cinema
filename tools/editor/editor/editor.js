/* global CSS, Option, localStorage, confirm */
/* Voice Cinema 화면 편집판(2026-10-23, 팀장 전달) — 실제 앱 화면을 갈래별 크기로 띄우고, 화면 위에서만 고쳐 «바꾼 목록»을 JSON으로 내보낸다.
   Poster Studio 편집판(ps-editor)과 같은 방식이다. 앱 코드는 바꾸지 않는다. 바꾼 것은 이 브라우저에 저장되고(localStorage),
   «내보내기» 파일을 세션에 주면 세션이 코드에 옮긴다.
   Voice Cinema는 화면을 통째로 비율 조정한다(public/fit.js — PC 1366 · 태블릿 1024/768 · 휴대폰 390 기준). 그래서 편집은
   «기준 화면» 단위로 한다: 마우스로 옮긴 거리 · 크기는 그 비율로 나눠 앱의 CSS px로 넣고, 목록에도 기준 화면 px로 남긴다. */
(() => {
  const CLASSES = {
    pc: { label: 'PC', w: 2560, h: 1440 },
    'tablet-l': { label: '태블릿 가로', w: 1366, h: 1024 },
    'tablet-p': { label: '태블릿 세로', w: 1024, h: 1366 },
    phone: { label: '휴대폰', w: 390, h: 844 },
  };
  const SCREENS = [
    ['splash', '시작 화면(로고)'], ['home', '첫 페이지'], ['studio', '녹음실 — 준비'], ['preview', '녹음실 — 미리보기'],
    ['caption', '녹음실 — 장면이 흐르며 상대 대사'], ['cue', '녹음실 — 내 차례'], ['count', '녹음실 — 3·2·1'], ['recording', '녹음실 — 녹음 중'],
    ['after', '녹음실 — 녹음 뒤'], ['micdenied', '녹음실 — 마이크가 막혔을 때'], ['saving', '영화 저장 중'], ['result', '완성 — QR'],
    ['fallback', '완성 — 인터넷이 안 될 때(기기에 저장)'], ['kakao', '카카오톡 안에서 열었을 때'], ['privacy', '개인정보처리방침'],
  ];
  // 저절로 지나가는 화면은 그 순간에 멈춰 둔다(앱 조작으로 바꾸면 다시 흐른다). 첫 페이지는 장면이 6초마다 넘어가 멈춰 둔다.
  const FREEZE = new Set(['home', 'preview', 'caption', 'cue', 'count', 'recording']);
  const KEY = 'vc-editor-ops-v1';
  const $ = (id) => document.getElementById(id);
  const app = $('app'), stage = $('stage'), sizer = $('sizer'), wrap = $('wrap'), statusEl = $('status');
  let cls = 'pc', screen = 'home', zoom = 0.5, mode = 'edit', sels = [], busy = false, editingText = null, textBefore = null;
  let ops = [];
  try { ops = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { ops = []; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ops)); } catch { /* 저장 못 해도 화면 편집은 된다 */ } renderList(); };
  const status = (t, bad) => { statusEl.textContent = t; statusEl.title = t; statusEl.classList.toggle('bad', !!bad); };
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));
  const screenName = (k) => SCREENS.find((s) => s[0] === k)[1];

  // ───── 갈래 · 화면 고르기 ─────
  for (const [k, c] of Object.entries(CLASSES)) $('cls').add(new Option(`${c.label} ${c.w}×${c.h}`, k));
  for (const [k, t] of SCREENS) $('screen').add(new Option(t, k));
  $('cls').value = cls; $('screen').value = screen;
  $('cls').onchange = () => { cls = $('cls').value; if (fitting) fit(); load(); };
  $('screen').onchange = () => { screen = $('screen').value; load(); };
  $('reload').onclick = () => load();

  // ───── 보기 크기 ─────
  const applyZoom = () => {
    const c = CLASSES[cls];
    app.style.width = c.w + 'px'; app.style.height = c.h + 'px';
    stage.style.transform = `scale(${zoom})`;
    sizer.style.width = c.w * zoom + 'px'; sizer.style.height = c.h * zoom + 'px';
    $('zLabel').textContent = Math.round(zoom * 100) + '%';
    try { doc()?.documentElement.style.setProperty('--vc-k', String(1 / zoom)); } catch { /* 앱이 아직 안 떴다 */ }
  };
  // «맞춤»은 창 크기가 바뀌어도 계속 맞춘다. 창이 아직 안 그려져 폭이 0이면 그려진 뒤(resize)에 맞춘다
  let fitting = true;
  const fit = () => {
    fitting = true;
    const c = CLASSES[cls], w = wrap.clientWidth - 32, h = wrap.clientHeight - 32;
    if (w > 40 && h > 40) zoom = Math.min(1, w / c.w, h / c.h);
    applyZoom();
  };
  const setZoom = (z) => { fitting = false; zoom = z; applyZoom(); };
  $('zFit').onclick = fit;
  $('z100').onclick = () => setZoom(1);
  $('zIn').onclick = () => setZoom(Math.min(2, +(zoom * 1.25).toFixed(3)));
  $('zOut').onclick = () => setZoom(Math.max(0.05, +(zoom / 1.25).toFixed(3)));

  // ───── 편집 / 앱 조작 ─────
  const setMode = (m) => {
    mode = m; $('modeEdit').classList.toggle('on', m === 'edit'); $('modeApp').classList.toggle('on', m === 'app');
    if (m === 'app') { select(null); win()?.__vcThaw?.(); } else if (FREEZE.has(screen)) win()?.__vcFreeze?.();
    hover(null);
  };
  $('modeEdit').onclick = () => setMode('edit');
  $('modeApp').onclick = () => setMode('app');

  // ───── 앱을 그 화면까지 데려가기 ─────
  const doc = () => app.contentDocument, win = () => app.contentWindow;
  // 앱이 화면을 통째로 줄이고 키운 비율 — 화면 px ÷ 이것 = 앱의 CSS px(기준 화면 px)
  const fitK = () => { try { return parseFloat(win().getComputedStyle(doc().documentElement).getPropertyValue('--fit')) || 1; } catch { return 1; } };
  const layoutSize = () => { const k = fitK(), c = CLASSES[cls]; return { w: Math.round(c.w / k), h: Math.round(c.h / k), k: +k.toFixed(4) }; };
  // 창이 가려진 동안은 앱의 카운트다운 · 애니메이션이 멈추므로 그 시간은 세지 않는다
  const waitFor = async (fn, what, ms = 15000) => { for (let i = 0; i < ms / 100;) { try { if (fn()) return; } catch { /* 아직 */ } await delay(100); if (!document.hidden) i++; } throw new Error(what); };
  const q = (s) => doc().querySelector(s);
  const click = (s) => { const el = q(s); if (!el) throw new Error('단추를 못 찾음: ' + s); el.click(); };
  async function drive() {
    if (screen === 'splash') { await waitFor(() => q('#splash'), '시작 화면'); await doc().fonts.ready; await delay(1000); return; }
    if (screen === 'privacy') { await waitFor(() => q('h1'), '개인정보처리방침'); await doc().fonts.ready; await delay(500); return; }
    if (screen === 'kakao') { await waitFor(() => q('.kakao-escape-help') && !q('.kakao-escape-help').hidden, '카카오톡 안내'); await doc().fonts.ready; await delay(400); return; }
    await waitFor(() => q('.scene-shell.is-current .tile') && !q('#splash'), '첫 화면', 25000);
    await doc().fonts.ready; await delay(800);
    if (screen === 'home') return;
    q('.scene-shell.is-current .tile').click();
    await waitFor(() => q('#studio.active'), '녹음실');
    // 들어가는 확대 효과(0.36초)는 창이 가려져 그림이 멈추면 끝나지 않는다 — 2초 안에 안 끝나면 끝으로 보낸다
    for (let i = 0; i < 20 && q('.studio-video-frame.is-entering'); i++) await delay(100);
    for (const a of q('.studio-video-frame')?.getAnimations() || []) a.finish();
    await delay(1200);
    if (screen === 'studio') return;
    if (screen === 'preview') { click('#previewBtn'); await delay(2500); return; }
    click('#recBtn');
    if (screen === 'micdenied') { await waitFor(() => q('#hint[data-mic-error]'), '마이크 오류 안내'); await delay(300); return; }
    if (screen === 'caption') { await waitFor(() => q('[data-testid="scene-caption"]'), '상대 대사', 8000); await delay(300); return; }
    if (screen === 'cue') { await waitFor(() => q('#cue'), '내 차례', 12000); await delay(150); return; }
    if (screen === 'count') { await waitFor(() => q('#count'), '3·2·1', 12000); await delay(250); return; }
    if (screen === 'recording') { await waitFor(() => q('#recpill'), '녹음 중', 16000); await delay(900); return; }
    await waitFor(() => q('#afterRow'), '녹음 뒤', 40000); await delay(600);
    if (screen === 'after') return;
    if (screen === 'saving') win().__vcHoldUpload = true;
    if (screen === 'fallback') win().__vcFailUpload = true;
    click('#saveBtn');
    if (screen === 'saving') { await waitFor(() => q('#loadingTitle')?.textContent.includes('저장하고'), '저장 중', 120000); await delay(800); return; }
    if (screen === 'fallback') { await waitFor(() => q('.result-fallback'), '기기에 저장 화면', 180000); await delay(800); return; }
    await waitFor(() => q('#qrbox'), '완성 QR', 180000); await delay(800);
  }

  // 여는 동안에는 갈래 · 화면 · 다시 열기를 잠근다 — 앱을 단추로 몰고 가는 중에 다른 화면을 열면 두 흐름이 한 앱을 같이 누른다
  const lock = (on) => { for (const id of ['cls', 'screen', 'reload']) $(id).disabled = on; };
  async function load() {
    if (busy) return;
    busy = true; lock(true); select(null);
    const c = CLASSES[cls];
    applyZoom();
    status(`${c.label} ${c.w}×${c.h} · ${screenName(screen)} 여는 중…${screen === 'saving' || screen === 'result' || screen === 'fallback' ? ' (영화 합성까지 30초쯤)' : ''}`);
    app.onload = null;
    const page = screen === 'privacy' ? '/privacy.html' : '/';
    await new Promise((r) => { app.onload = r; app.src = `${page}?__class=${encodeURIComponent(cls)}&__screen=${encodeURIComponent(screen)}&t=${Date.now()}`; });
    try {
      const note = (await drive()) || '';
      if (FREEZE.has(screen) && mode === 'edit') win().__vcFreeze?.();
      installOverlay();
      const missing = applyOps();
      const L = layoutSize();
      status(`${c.label} ${c.w}×${c.h}(기준 화면 ${L.w}×${L.h} · 비율 ${L.k}) · ${screenName(screen)} — 누르면 고르기(Shift · Ctrl+누르기 더하기) · 고르지 않은 곳에서 끌면 상자로 여러 개 · 고른 것을 끌면 함께 옮기기 · 모서리 크기 · Del 숨기기 · Ctrl+Z 되돌리기 · 방향키 1px(Shift 10px) · Esc 풀기.${missing ? ` ⚠ 앞서 바꾼 것 ${missing}개는 이 화면에서 요소를 못 찾았습니다.` : ''}${note}`);
    } catch (e) {
      status(`이 화면까지 가지 못했습니다: ${e.message}에서 멈춤. «다시 열기»를 눌러 보세요.`, true);
      try { installOverlay(); } catch { /* 앱이 아직 안 떴다 */ }
    }
    busy = false; lock(false);
  }

  // ───── 요소 이름 · 주소 ─────
  const OWN = '__vc';
  const own = (el) => el && (el.id === OWN + '-ov' || el.closest?.('#' + OWN + '-ov'));
  function selectorOf(el) {
    const parts = [];
    for (let e = el; e && e.nodeType === 1 && e !== doc().body && e !== doc().documentElement; e = e.parentElement) {
      if (e.id) { parts.unshift('#' + CSS.escape(e.id)); break; }
      const tag = e.tagName.toLowerCase();
      const sibs = [...e.parentElement.children].filter((x) => x.tagName === e.tagName);
      parts.unshift(sibs.length > 1 ? `${tag}:nth-of-type(${sibs.indexOf(e) + 1})` : tag);
    }
    return parts.join(' > ');
  }
  function describe(el) {
    const cl = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    const t = (el.getAttribute('aria-label') || (el.children.length < 3 ? el.innerText || el.textContent : '') || el.getAttribute('alt') || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : cl}${t ? ` «${t}»` : ''}`;
  }

  // ───── 앱 위 덧그림(고른 테두리 · 모서리 손잡이 · 끌어 그리는 고르기 상자) ─────
  // 덧그림은 html 바로 아래에 둔다 — 앱은 body를 통째로 비율 조정하므로(zoom), body 안에 두면 화면 좌표가 그 비율만큼 어긋난다.
  // 여러 개 고르기는 Poster Studio 편집판과 같다:
  //  · 고르지 않은 곳에서 끌면 고르기 상자 — 상자 안에 다 든 요소 가운데 가장 바깥 것들을 고른다(Shift · Ctrl이면 더한다).
  //    고르지 않은 요소는 끌어도 옮겨지지 않는다 — 고르려다 큰 상자를 통째로 옮겨 배치가 깨지지 않게.
  //  · 누르면 하나 고르기, Shift · Ctrl+누르기는 더하기 · 빼기. 고른 것을 끌면 모두 같이 옮긴다(translate라 흐름은 그대로).
  //  · 여럿을 고른 묶음의 모서리는 묶음 전체를 같은 비율로 줄이고 키운다(scale + translate).
  //  · 묶음으로 한 일은 같은 묶음 번호(batch)를 달아 되돌리기 한 번에 함께 되돌린다.
  let ov, hv, box, tag, marq;
  const outlines = [];
  function installOverlay() {
    const d = doc();
    if (d.getElementById(OWN + '-ov')) return;
    const st = d.createElement('style');
    // 손잡이 · 이름표는 보기 배율을 거꾸로 곱해(--vc-k = 1/배율) 화면에서 늘 같은 크기로 보이게 한다
    st.textContent = `#${OWN}-ov{position:fixed;inset:0;pointer-events:none;z-index:2147483647}
      .${OWN}-hv{position:fixed;outline:calc(2px*var(--vc-k,1)) dashed #0ea5e9;pointer-events:none}
      .${OWN}-box{position:fixed;outline:calc(2px*var(--vc-k,1)) solid #6366f1;pointer-events:none}
      .${OWN}-one{position:fixed;outline:calc(1.5px*var(--vc-k,1)) solid #818cf8;pointer-events:none}
      .${OWN}-marq{position:fixed;border:calc(1.5px*var(--vc-k,1)) dashed #4f46e5;background:rgba(99,102,241,.10);pointer-events:none}
      .${OWN}-h{position:absolute;box-sizing:border-box;width:calc(14px*var(--vc-k,1));height:calc(14px*var(--vc-k,1));background:#fff;border:calc(2px*var(--vc-k,1)) solid #6366f1;border-radius:calc(3px*var(--vc-k,1));pointer-events:auto}
      .${OWN}-tag{position:fixed;font:calc(12px*var(--vc-k,1))/1.4 system-ui,sans-serif;background:#4f46e5;color:#fff;padding:calc(2px*var(--vc-k,1)) calc(6px*var(--vc-k,1));border-radius:calc(4px*var(--vc-k,1));white-space:nowrap;pointer-events:none}
      [contenteditable="true"]{outline:calc(2px*var(--vc-k,1)) solid #f59e0b!important}`;
    d.head.append(st);
    d.documentElement.style.setProperty('--vc-k', String(1 / zoom));
    ov = d.createElement('div'); ov.id = OWN + '-ov';
    hv = d.createElement('div'); hv.className = OWN + '-hv'; hv.hidden = true;
    box = d.createElement('div'); box.className = OWN + '-box'; box.hidden = true;
    for (const h of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) { const k = d.createElement('div'); k.className = OWN + '-h'; k.dataset.h = h; k.style.cursor = h + '-resize'; box.append(k); }
    tag = d.createElement('div'); tag.className = OWN + '-tag'; tag.hidden = true;
    marq = d.createElement('div'); marq.className = OWN + '-marq'; marq.hidden = true;
    outlines.length = 0;
    ov.append(hv, box, tag, marq);
    d.documentElement.append(ov);
    for (const t of ['click', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'dblclick', 'contextmenu', 'submit']) d.addEventListener(t, block, true);
    d.addEventListener('pointerdown', onDown, true);
    d.addEventListener('pointermove', onMove, true);
    d.addEventListener('pointerup', onUp, true);
    d.addEventListener('keydown', onKey, true);
    raf()(follow);
  }
  // 덧그림은 앱을 멈춰 둔 동안에도 따라가야 하므로 앱 시계가 아닌 원래 시계(__vcRAF)를 쓴다
  const raf = () => win().__vcRAF || win().requestAnimationFrame.bind(win());
  function block(e) {
    if (mode !== 'edit' || own(e.target)) return;
    if (editingText && editingText.contains(e.target)) return;   // 글자를 고치는 동안에는 그 안의 누름을 막지 않는다
    e.preventDefault(); e.stopPropagation();
  }
  const place = (el, r) => { el.style.left = r.left + 'px'; el.style.top = r.top + 'px'; el.style.width = r.width + 'px'; el.style.height = r.height + 'px'; };
  const union = (rs) => { const l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top)), rr = Math.max(...rs.map((r) => r.right)), b = Math.max(...rs.map((r) => r.bottom)); return { left: l, top: t, right: rr, bottom: b, width: rr - l, height: b - t }; };
  const between = (x0, y0, x1, y1) => { const l = Math.min(x0, x1), t = Math.min(y0, y1), r = Math.max(x0, x1), b = Math.max(y0, y1); return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t }; };
  function follow() {
    if (!ov || !ov.isConnected) return;
    const list = sels.filter((e) => e.isConnected);
    if (list.length) {
      const rs = list.map((e) => e.getBoundingClientRect()), r = union(rs), half = 7 / zoom, k = fitK();
      box.hidden = false; place(box, r);
      for (const hd of box.children) {
        const h = hd.dataset.h;
        hd.style.left = (h.includes('w') ? -half : h.includes('e') ? r.width - half : r.width / 2 - half) + 'px';
        hd.style.top = (h.includes('n') ? -half : h.includes('s') ? r.height - half : r.height / 2 - half) + 'px';
      }
      // 여럿이면 하나하나의 테두리도 옅게
      while (outlines.length < (list.length > 1 ? list.length : 0)) { const o = doc().createElement('div'); o.className = OWN + '-one'; ov.append(o); outlines.push(o); }
      outlines.forEach((o, i) => { const on = list.length > 1 && i < list.length; o.hidden = !on; if (on) place(o, rs[i]); });
      tag.hidden = false;
      // 크기는 기준 화면 px로 보여 준다(화면 px ÷ 비율)
      tag.textContent = `${list.length === 1 ? describe(list[0]) : `${list.length}개 고름`} · ${Math.round(r.width / k)}×${Math.round(r.height / k)}`;
      tag.style.left = Math.max(0, r.left) + 'px'; tag.style.top = Math.max(0, r.top - 24 / zoom) + 'px';
    } else { box.hidden = true; tag.hidden = true; for (const o of outlines) o.hidden = true; }
    raf()(follow);
  }
  function hover(el) { if (!hv) return; if (!el || sels.includes(el) || mode !== 'edit') { hv.hidden = true; return; } hv.hidden = false; place(hv, el.getBoundingClientRect()); }
  // 고른 것 목록: 겹치는 것(다른 고른 것 안에 든 것)은 빼고 바깥 것만 — 안팎을 같이 옮기면 안쪽이 두 번 움직인다
  const norm = (list) => list.filter((e, i) => e && e.isConnected && list.indexOf(e) === i && !list.some((o) => o !== e && o && o.contains(e)));
  function setSel(list) {
    if (editingText) finishText();
    sels = norm(list);
    const t = !sels.length ? '고른 요소 없음' : sels.length === 1 ? describe(sels[0]) : `${sels.length}개 고름 — 끌어 함께 옮기기 · Del 숨기기 · 글자 −/+ · 모서리 비율 크기`;
    $('selName').textContent = t; $('selName').title = t;
  }
  function select(el) { setSel(el ? [el] : []); }
  const one = () => (sels.length === 1 ? sels[0] : null);
  // 고르기 상자 안에 다 든 요소 가운데 가장 바깥 것들
  function within(r) {
    const hits = [...doc().body.querySelectorAll('*')].filter((el) => {
      if (own(el) || /^(SCRIPT|STYLE|LINK|META|NOSCRIPT|TEMPLATE|BR)$/.test(el.tagName)) return false;
      if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      const b = el.getBoundingClientRect();
      return b.width >= 4 && b.height >= 4 && b.left >= r.left - 1 && b.top >= r.top - 1 && b.right <= r.right + 1 && b.bottom <= r.bottom + 1;
    });
    return hits.filter((el) => !hits.some((o) => o !== el && o.contains(el)));
  }
  // 묶음 번호 — 여럿을 한 번에 바꿀 때만 단다
  const batchId = (n) => (n > 1 ? Date.now().toString(36) + Math.random().toString(36).slice(2, 6) : null);

  // ───── 끌기(옮기기 · 고르기 상자) · 손잡이(크기) ─────
  // 마우스 좌표 · getBoundingClientRect는 화면 px, 앱에 넣는 translate · width · height는 앱의 CSS px — 그 사이를 비율(k)로 바꾼다
  let drag = null;
  const cs = (el) => win().getComputedStyle(el);
  const px = (v) => parseFloat(v) || 0;
  const translateOf = (el) => { const t = cs(el).translate; if (!t || t === 'none') return [0, 0]; const [x, y] = t.split(' '); return [px(x), px(y || '0')]; };
  const scaleOf = (el) => { const s = cs(el).scale; return !s || s === 'none' ? 1 : px(s.split(' ')[0]) || 1; };
  function startResize(h, e) {
    const el = one(), k = fitK();
    if (el) {   // 하나: 폭 · 높이
      const r = el.getBoundingClientRect(), s = cs(el);
      const extraW = s.boxSizing === 'border-box' ? 0 : px(s.paddingLeft) + px(s.paddingRight) + px(s.borderLeftWidth) + px(s.borderRightWidth);
      const extraH = s.boxSizing === 'border-box' ? 0 : px(s.paddingTop) + px(s.paddingBottom) + px(s.borderTopWidth) + px(s.borderBottomWidth);
      drag = { kind: 'size', el, h, k, x: e.clientX, y: e.clientY, w: r.width, hgt: r.height, r, extraW, extraH, tr: translateOf(el), before: { width: el.style.width, height: el.style.height, translate: el.style.translate }, keep: /^(IMG|VIDEO|CANVAS)$/.test(el.tagName) !== e.shiftKey };
      return;
    }
    // 여럿: 묶음 전체를 같은 비율로 — 잡은 손잡이의 반대쪽을 제자리에 두고, 요소마다 scale을 곱하고 가운데를 그 비율로 옮긴다
    const items = sels.map((it) => ({ el: it, r: it.getBoundingClientRect(), tr: translateOf(it), sc: scaleOf(it), before: { scale: it.style.scale, translate: it.style.translate } }));
    drag = { kind: 'scale', h, k, x: e.clientX, y: e.clientY, g: union(items.map((i) => i.r)), items, moved: false };
  }
  function onDown(e) {
    if (mode !== 'edit') return;
    const t = e.target;
    if (editingText && editingText.contains(t)) return;
    if (t.classList?.contains(OWN + '-h') && sels.length) { e.preventDefault(); e.stopPropagation(); startResize(t.dataset.h, e); return; }
    if (own(t)) return;
    e.preventDefault(); e.stopPropagation();
    const add = e.shiftKey || e.ctrlKey || e.metaKey;
    const bare = t === doc().body || t === doc().documentElement;
    const hit = bare ? null : sels.find((s) => s === t || s.contains(t));
    // 묶음 테두리 안이면(고른 것 사이 빈틈 · 그 위의 다른 요소라도) 함께 옮기기 — 상자 그리기는 묶음 밖에서 시작할 때만
    const u = sels.length ? union(sels.map((s) => s.getBoundingClientRect())) : null;
    const inside = u && e.clientX >= u.left && e.clientX <= u.right && e.clientY >= u.top && e.clientY <= u.bottom;
    if ((hit || inside) && !add) {
      drag = { kind: 'move', k: fitK(), x: e.clientX, y: e.clientY, hit, click: hit || (bare ? null : t), moved: false, items: sels.map((el) => ({ el, tr: translateOf(el), before: el.style.translate })) };
      return;
    }
    drag = { kind: 'marq', x: e.clientX, y: e.clientY, t: bare ? null : t, add, moved: false };
  }
  function onMove(e) {
    if (mode !== 'edit') return;
    if (!drag) { if (!own(e.target) && !(editingText && editingText.contains(e.target))) hover(e.target); return; }
    e.preventDefault();
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (drag.kind === 'move') {
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      drag.moved = true;
      for (const it of drag.items) it.el.style.translate = `${Math.round(it.tr[0] + dx / drag.k)}px ${Math.round(it.tr[1] + dy / drag.k)}px`;
    } else if (drag.kind === 'marq') {
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      drag.moved = true; hover(null); marq.hidden = false; place(marq, between(drag.x, drag.y, e.clientX, e.clientY));
    } else if (drag.kind === 'scale') {
      const h = drag.h, g = drag.g;
      const w = g.width + (h.includes('e') ? dx : h.includes('w') ? -dx : 0), hh = g.height + (h.includes('s') ? dy : h.includes('n') ? -dy : 0);
      const f = Math.max(0.1, h.length === 2 ? Math.max(w / g.width, hh / g.height) : h === 'e' || h === 'w' ? w / g.width : hh / g.height);
      const ax = h.includes('w') ? g.right : h.includes('e') ? g.left : g.left + g.width / 2;
      const ay = h.includes('n') ? g.bottom : h.includes('s') ? g.top : g.top + g.height / 2;
      drag.moved = true;
      for (const it of drag.items) {
        const cx = it.r.left + it.r.width / 2, cy = it.r.top + it.r.height / 2;
        it.el.style.scale = String(+(it.sc * f).toFixed(4));
        it.el.style.translate = `${Math.round(it.tr[0] + ((ax + (cx - ax) * f) - cx) / drag.k)}px ${Math.round(it.tr[1] + ((ay + (cy - ay) * f) - cy) / drag.k)}px`;
      }
    } else {
      const h = drag.h, el = drag.el, k = drag.k;
      let w = drag.w + (h.includes('e') ? dx : h.includes('w') ? -dx : 0);
      let hh = drag.hgt + (h.includes('s') ? dy : h.includes('n') ? -dy : 0);
      if (drag.keep && (h.length === 2)) { const f = Math.max(w / drag.w, hh / drag.hgt); w = drag.w * f; hh = drag.hgt * f; }
      w = Math.max(8, w); hh = Math.max(8, hh);
      if (h.includes('e') || h.includes('w') || drag.keep) el.style.width = Math.round(w / k - drag.extraW) + 'px';
      if (h.includes('n') || h.includes('s') || drag.keep) el.style.height = Math.round(hh / k - drag.extraH) + 'px';
      // 잡은 손잡이의 반대쪽 변을 제자리에 둔다 — 아래 · 가운데 정렬된 상자는 키우면 위 · 양옆으로 자라 모서리가 마우스를 안 따라온다
      el.style.translate = `${drag.tr[0]}px ${drag.tr[1]}px`;
      const now = el.getBoundingClientRect(), a = drag.r;
      const sx = h.includes('w') ? a.right - now.right : a.left - now.left;
      const sy = h.includes('n') ? a.bottom - now.bottom : a.top - now.top;
      el.style.translate = `${Math.round(drag.tr[0] + sx / k)}px ${Math.round(drag.tr[1] + sy / k)}px`;
    }
  }
  function onUp(e) {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.kind === 'move') {
      if (d.moved) { const b = batchId(d.items.length); for (const it of d.items) recordOn(it.el, 'move', { translate: [it.before, it.el.style.translate] }, { batch: b }); }
      else if (d.hit ? sels.length > 1 : d.click) select(d.click);   // 누르기만 하면: 고른 것 가운데 그것 하나만 · 묶음 안 다른 요소면 그것을 고른다
    } else if (d.kind === 'marq') {
      marq.hidden = true;
      if (!d.moved) {   // 그냥 누름: 고르기(Shift · Ctrl이면 더하기 · 빼기)
        if (!d.t) { if (!d.add) select(null); return; }
        setSel(d.add ? (sels.includes(d.t) ? sels.filter((s) => s !== d.t) : [...sels, d.t]) : [d.t]);
        return;
      }
      const inside = within(between(d.x, d.y, e.clientX, e.clientY));
      setSel(d.add ? [...sels, ...inside] : inside);
      if (!inside.length) status('상자 안에 다 들어온 요소가 없습니다 — 고를 것을 상자 안에 통째로 넣어 끌어 보세요.');
    } else if (d.kind === 'scale') {
      if (!d.moved) return;
      const b = batchId(d.items.length);
      for (const it of d.items) recordOn(it.el, 'scale', { scale: [it.before.scale, it.el.style.scale], translate: [it.before.translate, it.el.style.translate] }, { batch: b });
    } else {
      const props = {}, el = d.el;
      for (const p of ['width', 'height', 'translate']) if (d.before[p] !== el.style[p]) props[p] = [d.before[p], el.style[p]];
      if (Object.keys(props).length) recordOn(el, 'size', props, { w: d.w, h: d.hgt });
    }
  }
  function onKey(e) {
    if (mode !== 'edit') return;
    if (editingText) { if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) { e.preventDefault(); finishText(); } return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (!sels.length) return;
    if (e.key === 'Escape') { e.preventDefault(); select(null); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); hide(); return; }
    const step = e.shiftKey ? 10 : 1, dir = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (dir) {
      e.preventDefault();
      const b = batchId(sels.length);
      for (const el of sels) { const before = el.style.translate, [x, y] = translateOf(el); el.style.translate = `${x + dir[0]}px ${y + dir[1]}px`; recordOn(el, 'move', { translate: [before, el.style.translate] }, { batch: b }); }
    }
  }
  document.addEventListener('keydown', (e) => { if (doc() && document.activeElement !== app) onKey.call(null, e); });

  // ───── 도구 단추 ─────
  $('tParent').onclick = () => { const el = one(); if (!el) { status('«↑ 감싼 상자»는 하나만 고른 채로 씁니다.', true); return; } if (el.parentElement && el.parentElement !== doc().body) select(el.parentElement); };
  const font = (k) => {
    if (!sels.length) return;
    const b = batchId(sels.length);
    for (const el of sels) { const before = el.style.fontSize, now = px(cs(el).fontSize); el.style.fontSize = Math.max(6, now + k) + 'px'; recordOn(el, 'font', { 'font-size': [before, el.style.fontSize] }, { from: now, batch: b }); }
  };
  $('tFontDown').onclick = () => font(-1);
  $('tFontUp').onclick = () => font(1);
  function hide() {
    if (!sels.length) return;
    // 크기는 숨기기 전에 다 재 둔다 — 하나를 숨기면 흐름이 바뀌어 다른 것의 크기가 달라진다
    const list = sels.map((el) => ({ el, r: el.getBoundingClientRect(), before: el.style.display })), b = batchId(list.length);
    select(null);
    for (const it of list) { it.el.style.display = 'none'; recordOn(it.el, 'hide', { display: [it.before, 'none'] }, { rect: it.r, batch: b }); }
  }
  $('tHide').onclick = hide;
  $('tText').onclick = () => {
    if (editingText) { finishText(); return; }
    const el = one();
    if (!el || !el.textContent.trim()) { status(sels.length > 1 ? '글자 고치기는 하나만 고른 채로 합니다.' : '글자가 든 요소를 먼저 고르세요.', true); return; }
    // 안의 구조(굵은 글씨 · 줄바꿈 · 단추 이름표)를 지키려고 글자가 아니라 HTML 통째로 전/후를 남긴다
    editingText = el; textBefore = { text: el.innerText, html: el.innerHTML }; el.contentEditable = 'true'; el.focus();
    $('tText').classList.add('on'); $('tText').textContent = '글자 고치기 끝';
  };
  function finishText() {
    const el = editingText; if (!el) return; editingText = null;
    el.contentEditable = 'false'; el.removeAttribute('contenteditable');
    $('tText').classList.remove('on'); $('tText').textContent = '글자 고치기';
    const b = textBefore; textBefore = null;
    if (b.html !== el.innerHTML) recordOn(el, 'text', {}, { text: [b.text, el.innerText], html: [b.html, el.innerHTML] });
  }
  $('tUndo').onclick = undo;

  // ───── 기록 ─────
  // 크기는 기준 화면 px(앱의 CSS px)로 남긴다 — 화면 px ÷ 비율. 비율은 그 기준 화면 폭 · 높이에 대한 %다.
  function recordOn(el, kind, props, extra = {}) {
    const c = CLASSES[cls], r = extra.rect || el.getBoundingClientRect(), L = layoutSize();
    ops.push({ id: Date.now() + Math.random(), cls, screen, size: `${c.w}x${c.h}`, layout: { w: L.w, h: L.h, k: L.k }, selector: selectorOf(el), desc: describe(el), kind, props, text: extra.text || null, html: extra.html || null, rect: { w: Math.round(r.width / L.k), h: Math.round(r.height / L.k) }, from: extra.from ?? null, start: extra.w ? { w: Math.round(extra.w / L.k), h: Math.round(extra.h / L.k) } : null, at: new Date().toISOString(), ...(extra.batch ? { batch: extra.batch } : {}) });
    save();
  }
  function setProps(el, props, which) { for (const [p, v] of Object.entries(props)) el.style.setProperty(p, v[which] || ''); }
  function undo() {
    const i = ops.map((o) => o.cls === cls && o.screen === screen).lastIndexOf(true);
    if (i < 0) { status('이 화면에서 되돌릴 것이 없습니다.'); return; }
    const o = ops[i], group = o.batch ? ops.filter((x) => x.batch === o.batch) : [o];
    for (const g of [...group].reverse()) { const el = doc().querySelector(g.selector); if (el) { setProps(el, g.props, 0); if (g.html) el.innerHTML = g.html[0]; } }
    ops = ops.filter((x) => !group.includes(x)); save();
    if (group.length > 1) status(`묶음 ${group.length}개를 한 번에 되돌렸습니다.`);
  }
  function applyOps() {
    let missing = 0;
    for (const o of ops.filter((x) => x.cls === cls && x.screen === screen)) {
      const el = doc().querySelector(o.selector);
      if (!el) { missing++; continue; }
      setProps(el, o.props, 1); if (o.html) el.innerHTML = o.html[1];
    }
    return missing;
  }
  // 사람이 읽는 줄: 무엇을 · 전 → 후 · 비율(기준 화면 폭 · 높이 대비 %)
  function human(o) {
    const L = o.layout, pct = (v, base) => `${(v / base * 100).toFixed(2)}%`;
    const xy = (s) => { if (!s) return [0, 0]; const [x, y] = s.split(' '); return [px(x), px(y || '0')]; };
    if (o.kind === 'move') { const [a, b] = o.props.translate.map(xy); return { 무엇을: '옮김', 전: `${a[0]}px, ${a[1]}px`, 후: `${b[0]}px, ${b[1]}px`, 비율: `가로 ${pct(b[0] - a[0], L.w)} · 세로 ${pct(b[1] - a[1], L.h)}` }; }
    if (o.kind === 'size') return { 무엇을: '크기', 전: `${o.start?.w}×${o.start?.h}px`, 후: `${o.props.width?.[1] || '그대로'} × ${o.props.height?.[1] || '그대로'}`, 비율: `폭 ${pct(px(o.props.width?.[1] || o.start?.w), L.w)} · 높이 ${pct(px(o.props.height?.[1] || o.start?.h), L.h)}` };
    if (o.kind === 'scale') { const b = px(o.props.scale[0]) || 1, a = px(o.props.scale[1]) || 1; return { 무엇을: '크기(묶음 비율)', 전: `${Math.round(b * 100)}%`, 후: `${Math.round(a * 100)}%`, 비율: `${Math.round((a / b) * 100)}%로` }; }
    if (o.kind === 'font') return { 무엇을: '글자 크기', 전: `${o.from}px`, 후: o.props['font-size'][1], 비율: `기준 화면 폭의 ${pct(px(o.props['font-size'][1]), L.w)}` };
    if (o.kind === 'text') { const br = (s) => s.replace(/\n/g, ' ↵ '); return { 무엇을: '글자', 전: br(o.text[0]), 후: br(o.text[1]), 비율: '' }; }
    return { 무엇을: '숨김(지우기)', 전: '보임', 후: '안 보임', 비율: '' };
  }
  function renderList() {
    $('nOps').textContent = ops.length;
    const ol = $('ops'); ol.textContent = '';
    for (const o of ops) {
      const h = human(o), li = document.createElement('li');
      li.innerHTML = '<div class="where"></div><div class="what"></div><button type="button" title="이 줄 지우기">✕</button>';
      li.querySelector('.where').textContent = `${CLASSES[o.cls].label} · ${screenName(o.screen)} · ${o.desc}`;
      li.querySelector('.what').textContent = `${o.batch ? '묶음 · ' : ''}${h.무엇을}: ${h.전} → ${h.후}${h.비율 ? ` (${h.비율})` : ''}`;
      li.querySelector('button').onclick = () => {
        if (o.cls === cls && o.screen === screen) { const el = doc().querySelector(o.selector); if (el) { setProps(el, o.props, 0); if (o.html) el.innerHTML = o.html[0]; } }
        ops = ops.filter((x) => x !== o); save();
      };
      ol.append(li);
    }
  }
  $('tList').onclick = () => { $('list').hidden = !$('list').hidden; };
  $('tClear').onclick = () => { if (ops.length && confirm(`바꾼 것 ${ops.length}개를 모두 지울까요? (화면은 다시 엽니다)`)) { ops = []; save(); load(); } };
  $('tExport').onclick = () => {
    if (editingText) finishText();
    const build = [...(doc()?.scripts || [])].map((s) => s.src).find((s) => /assets\/main-/.test(s))?.split('/').pop() || '';
    const data = {
      앱: 'Voice Cinema', 빌드: build, 내보낸때: new Date().toISOString(),
      갈래: Object.fromEntries(Object.entries(CLASSES).map(([k, c]) => [k, `${c.label} ${c.w}×${c.h}`])),
      단위: 'px는 기준 화면 px(앱의 CSS px)다 — 화면 px ÷ 비율. 비율은 그 기준 화면 폭 · 높이에 대한 %다.',
      바꾼것: ops.map((o) => ({ 갈래: CLASSES[o.cls].label, 갈래키: o.cls, 화면크기: o.size, 기준화면: `${o.layout.w}×${o.layout.h}`, 비율: o.layout.k, 화면: screenName(o.screen), 화면키: o.screen,
        요소: { 설명: o.desc, 주소: o.selector, 크기: o.rect }, ...human(o), css: Object.fromEntries(Object.entries(o.props).map(([p, v]) => [p, v[1]])), ...(o.html ? { html: { 전: o.html[0], 후: o.html[1] } } : {}), ...(o.batch ? { 묶음: o.batch } : {}), 때: o.at })),
    };
    const a = document.createElement('a');
    const n = new Date(), p2 = (v) => String(v).padStart(2, '0'), stamp = `${n.getFullYear()}${p2(n.getMonth() + 1)}${p2(n.getDate())}-${p2(n.getHours())}${p2(n.getMinutes())}`;   // 이 컴퓨터 시각(한국 시간)
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `vc-editor-변경-${stamp}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    status(`내보냈습니다: ${a.download} (바꾼 것 ${ops.length}개) — 이 파일을 세션에 전해 주세요.`);
  };

  window.addEventListener('resize', () => (fitting ? fit() : applyZoom()));
  renderList();
  applyZoom();
  fit();
  load();
})();

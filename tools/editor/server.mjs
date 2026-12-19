#!/usr/bin/env node
/* Voice Cinema 화면 편집판 작은 서버(2026-10-23) — «편집판 열기.cmd»가 띄운다. 이 컴퓨터(127.0.0.1)에서만 열린다.
   /            = 앱 빌드 사본(app/) — index.html 맨 앞에 편집판 준비 스크립트(inject.js)를 끼운다(앱 파일은 바꾸지 않음)
   /__editor/   = 편집판(editor/)
   밖으로 나가는 요청은 없다:
     · 모든 응답에 «이 컴퓨터 것만» 허락하는 보안 머리글(CSP)을 붙인다 — 브라우저가 바깥 주소(업로드 서버 · reCAPTCHA · App Check)를 아예 부르지 않는다
     · App Check 모듈은 가짜로 바꿔 준다(토큰은 «editor») · 업로드 · 마이크는 inject.js가 페이지 안에서 흉내 낸다
   열리면 기본 브라우저로 편집판을 띄운다. 창을 닫으면 서버도 끝난다. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(here, '..', '..', 'dist'), ED = path.join(here, 'editor');   // 앱 = 저장소의 빌드 산출물(dist/) — npm run build로 만든다
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; img-src 'self' blob: data:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-src 'self'; frame-ancestors 'self'";
const APP_CHECK_STUB = `// 편집판용 가짜 App Check — 바깥(reCAPTCHA · App Check)을 부르지 않는다
export const initializeApp = () => ({});
export const initializeAppCheck = () => ({});
export class ReCaptchaEnterpriseProvider {}
export const getToken = async () => ({ token: 'editor' });
`;

function send(res, file, req) {
  const stat = fs.statSync(file);
  const type = TYPES[path.extname(file)] || 'application/octet-stream';
  const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  if (range && /^(video|audio)\//.test(type)) {   // 영상은 끊어 받기(Range)를 받아야 브라우저가 틀어 준다
    const start = range[1] ? Number(range[1]) : 0, end = range[2] ? Number(range[2]) : stat.size - 1;
    res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${start}-${end}/${stat.size}`, 'accept-ranges': 'bytes', 'content-length': end - start + 1, 'cache-control': 'no-cache', 'content-security-policy': CSP });
    fs.createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { 'content-type': type, 'content-length': stat.size, 'accept-ranges': 'bytes', 'cache-control': 'no-cache', 'content-security-policy': CSP });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer((req, res) => {
  let p;   // 깨진 주소(`/%` 등)는 400 — 예외로 서버가 꺼지지 않게(12/19)
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); res.end(); return; }
  if (p === '/' && req.headers['sec-fetch-dest'] === 'document') {   // 짧은 주소로 바로 들어오면 편집판으로 — 앱은 편집판 안(iframe)에서만 연다(2026-10-24 Bumm님이 앱 화면만 보고 헷갈리심)
    res.writeHead(302, { location: '/__editor/' });
    res.end();
    return;
  }
  if (p === '/vendor/firebase/firebase-app-check.js') {
    res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-cache', 'content-security-policy': CSP });
    res.end(APP_CHECK_STUB);
    return;
  }
  if (p === '/sw.js') { res.writeHead(404); res.end(); return; }   // 서비스워커는 띄우지 않는다 — 앱 사본을 바꿔도 옛것이 남지 않게
  const root = p.startsWith('/__editor/') ? ED : APP;
  const rel = p.startsWith('/__editor/') ? p.slice('/__editor'.length) : p;
  const file = path.resolve(root, '.' + (rel.endsWith('/') ? rel + 'index.html' : rel));
  if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403); res.end(); return; }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  if (root === APP && /\.html$/.test(file)) {   // 앱 문서마다 준비 스크립트를 맨 앞에 끼운다
    const html = fs.readFileSync(file, 'utf8').replace(/<head>/i, '<head><script src="/__editor/inject.js"></script>');
    res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-cache', 'content-security-policy': CSP });
    res.end(html);
    return;
  }
  send(res, file, req);
});

const ports = [5490, 5491, 5492, 5493, 5494, 6490, 7490];
// 포트마다 «열림 · 실패» 듣기를 한 쌍씩 걸고, 하나가 오면 다른 하나를 뗀다(Poster Studio 편집판에서 겪은 것 — 실패한 포트의 «열림»이 남아 브라우저를 여러 번 연다)
const listen = (i) => {
  const onError = (e) => {
    server.off('listening', onListening);
    if (i + 1 < ports.length) listen(i + 1); else { console.error('열 수 있는 포트가 없습니다: ' + e.message); process.exit(1); }
  };
  const onListening = () => {
    server.off('error', onError);
    const url = `http://127.0.0.1:${ports[i]}/__editor/`;
    console.log(`Voice Cinema 화면 편집판: ${url}`);
    console.log('이 창을 닫으면 편집판도 꺼집니다.');
    if (!process.argv.includes('--no-open')) spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  };
  server.once('error', onError);
  server.once('listening', onListening);
  server.listen(ports[i], '127.0.0.1');
};
listen(0);

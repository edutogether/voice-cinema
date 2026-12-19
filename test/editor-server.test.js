// 화면 편집판 서버(tools/editor/server.mjs) — 깨진 주소(`/%` 등)에 예외로 죽지 않고 400으로 답해야 한다(12/19 종합감사, Poster Studio 10/26과 같은 결함).
import { test, expect } from 'vitest';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import process from 'node:process';
import { setTimeout, clearTimeout } from 'node:timers';
import { fileURLToPath } from 'node:url';

const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'tools', 'editor', 'server.mjs');

// fetch는 주소를 다듬을 수 있어, 깨진 주소 그대로 보내려고 소켓으로 직접 쓴다
function rawGet(port, target) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1', () => socket.write(`GET ${target} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
    let data = '';
    socket.on('data', (c) => { data += c; });
    socket.on('close', () => resolve(Number(/^HTTP\/1\.1 (\d+)/.exec(data)?.[1] ?? 0)));
    socket.on('error', reject);
  });
}

test('깨진 주소는 400으로 답하고 서버는 계속 돈다', async () => {
  const child = spawn(process.execPath, [SERVER, '--no-open'], { stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const port = await new Promise((resolve, reject) => {
      let out = '';
      const timer = setTimeout(() => reject(new Error('서버가 뜨지 않았다: ' + out)), 15000);
      child.stdout.on('data', (c) => {
        out += c;
        const m = /127\.0\.0\.1:(\d+)/.exec(out);
        if (m) { clearTimeout(timer); resolve(Number(m[1])); }
      });
      child.on('exit', () => reject(new Error('서버가 먼저 끝났다: ' + out)));
    });
    expect(await rawGet(port, '/%')).toBe(400);
    expect(await rawGet(port, '/%E0%A4%A')).toBe(400);
    expect(child.exitCode).toBe(null);
    expect(await rawGet(port, '/sw.js')).toBe(404);   // 깨진 주소 뒤에도 보통 요청에 답한다
  } finally {
    child.kill();
  }
}, 30000);

// 임시 영상(LEGACY_5S, 11/2 대표님 — src/lib/videoSet.ts). 개발 주소는 `?videos=legacy5s`일 때만 켜진다(기존 E2E는 지금 원판 흐름 그대로).
// 영상만 장학사님 Kling 영상(장르마다 앞 5초 또는 10초 전체)으로 바꾸고, 짝 없는 SF · 스포츠 · 뮤지컬은 숨긴다(L1). 흐름은 «미리보기는 그대로 →
// 장면 시작 → 바로 3·2·1 → 멘트 → 영상이 처음부터 흐르는 동안 녹음»이다. 실제 Chromium · 시험용 마이크(e2e/synthetic-mic.js)로 다섯 장르를 끝까지 돌리고,
// 5초 · 10초 한 장르씩은 ffmpeg.wasm 합성 → (가로챈) 업로드까지 가서 완성본 길이와 목소리 자리(영상 0초 기준)를 잰다.
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import { test, expect } from '@playwright/test';
import { installSyntheticMic, previews, rawTake, takes } from './synthetic-mic.js';
import { stopAutoPreview } from './stop-auto-preview.js';

const HOME = '/?videos=legacy5s';
const UPLOAD_PATTERN = '**/voiceCinema/upload';
const NOTE = '곧 최종 영상으로 바뀌고, 장르도 더 늘어날 거예요 !';
// Kling 짝이 있는 다섯 장르 · 1.0 판 제목 · 멘트 · 영상 길이(앞 5초 또는 10초 전체) — src/genres.ts
const SCENES = [
  { id: 'fantasy', name: '판타지', title: '주문 한마디로 펼치는 마법', line: '빛이여, 나에게 힘을 줘 !', seconds: 5 },
  { id: 'animation', name: '애니메이션', title: '상상 속 친구와 나누는 이야기', line: '안녕 ! 나랑 같이 놀자 !', seconds: 5 },
  { id: 'hero', name: '히어로', title: '위기의 순간을 뒤집는 한마디', line: '포기하지 마 ! 우리가 막아 낸다 !', seconds: 5 },
  { id: 'thriller', name: '스릴러', title: '어둠 속에서 마주친 낯선 소리', line: '거기… 누구 있어요 ?', seconds: 10 },
  { id: 'drama', name: '드라마', title: '마음 깊이 전하고 싶은 진심', line: '고마워. 너는 내 진짜 친구야.', seconds: 10 },
];
// 임시 기간에 숨는 장르(짝이 되는 Kling 영상이 없다) — 새 영상이 오면 TEMP_VIDEOS = null로 돌아온다
const HIDDEN = ['SF', '스포츠', '뮤지컬'];
const scene = (id) => SCENES.find((s) => s.id === id);
// 3·2·1 0.9초 + 멘트 1초 + 영상(최대 10초) + 끝 0.15초 + 녹음 확인 + 이어 보기(최대 10초) ≈ 23초 — 느린 러너 여유를 둔다
const TAKE_MS = 60000;

/** mp4의 mvhd 상자에서 길이(초)를 읽는다 */
function mp4Duration(buffer) {
  const at = buffer.indexOf('mvhd');
  if (at < 0) throw new Error('mvhd 없음');
  const version = buffer[at + 4];
  if (version === 1) return Number(buffer.readBigUInt64BE(at + 28)) / buffer.readUInt32BE(at + 24);
  return buffer.readUInt32BE(at + 20) / buffer.readUInt32BE(at + 16);
}

/** 녹음 중 영상이 처음 움직인 때(녹음기 켜짐 기준, 초)를 페이지 안에서 기록한다 — 목소리 자리를 견줄 기준 */
async function watchVideoStart(page) {
  await page.addInitScript(() => {
    document.addEventListener('playing', (e) => {
      const take = window.__mic?.takes.at(-1);
      if (e.target.id === 'clip' && take?.startedAt && !take.stoppedAt && take.videoAt === undefined) take.videoAt = performance.now();
    }, true);
  });
}

async function openStudio(page, scene) {
  await page.goto(HOME);
  await page.locator('.tile', { hasText: scene.name }).first().click();
  await expect(page.locator('#chipName')).toHaveText(scene.name);
}

test.describe('임시 영상 — 첫 화면', () => {
  test('Kling 다섯 장르만(SF · 스포츠 · 뮤지컬 숨김) · 안내 한 줄 · 카드 길이는 장르마다 · 카드 영상과 그림은 legacy5s 폴더', async ({ page }) => {
    const clips = [];
    page.on('request', (r) => { if (r.url().includes('/clips/')) clips.push(new URL(r.url()).pathname); });
    await page.goto(HOME);
    await expect(page.locator('.chart-heading h1 span')).toHaveText('5');
    for (const { name, seconds } of SCENES) {
      const tile = page.locator('.tile', { hasText: name }).first();
      await expect(tile).toBeAttached();
      // 카드의 길이 표시는 장면 길이 그대로 — 10초로 박아 두면 5초 영상 옆에 «10초»가 붙는다
      await expect(tile.locator('.tile-length')).toHaveText(`${seconds}초`);
    }
    for (const name of HIDDEN) await expect(page.locator('.tile', { hasText: name })).toHaveCount(0);
    await expect(page.locator('#home .temp-video-note')).toHaveText(NOTE);
    // 아래 그림 띠: 한 묶음이 장면 수만큼의 칸이라 마지막 장면 뒤에 빈칸이 없다(칸 수를 8로 박아 두면 5장르에서 세 칸이 비었다 — 11/2 해상도 전수)
    const strip = await page.locator('.scene-choice-set').first().evaluate((set) => {
      const cards = [...set.querySelectorAll('.scene-choice-card')];
      const gap = parseFloat(getComputedStyle(set).columnGap);
      return { columns: getComputedStyle(set).gridTemplateColumns.split(' ').length, cards: cards.length, tail: set.getBoundingClientRect().right - cards.at(-1).getBoundingClientRect().right, gap };
    });
    expect(strip).toMatchObject({ columns: 5, cards: 5 });
    expect(strip.tail).toBeLessThanOrEqual(strip.gap + 1);
    await expect.poll(() => clips.filter((p) => p.startsWith('/clips/legacy5s/')).length).toBeGreaterThan(0);
    expect(clips.filter((p) => !p.startsWith('/clips/legacy5s/'))).toEqual([]);
  });

  test('정식 흐름(?videos 없음)에서는 안내가 없고 지금 원판 8장르(숨긴 장르 포함)를 쓴다', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.chart-heading h1 span')).toHaveText('8');
    for (const name of HIDDEN) await expect(page.locator('.tile', { hasText: name }).first()).toBeAttached();
    expect(await page.locator('.scene-choice-set').first().evaluate((set) => getComputedStyle(set).gridTemplateColumns.split(' ').length)).toBe(8);
    await expect(page.locator('.temp-video-note')).toHaveCount(0);
    for (const length of await page.locator('.tile-length').allTextContents()) expect(length).toBe('10초');
  });

  for (const size of [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 1440, height: 900 }]) {
    test(`${size.width}×${size.height} 녹음실: 안내는 머리줄 둘째 줄에 한 줄로, 제목 아래에 있고 화면 밖으로 나가지 않는다`, async ({ page }) => {
      await page.setViewportSize(size);
      await openStudio(page, scene('fantasy'));
      const note = page.locator('#studio .temp-video-note');
      await expect(note).toHaveText(NOTE);
      const box = await note.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const title = document.querySelector('.studio-scene-title').getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, lineHeight: parseFloat(getComputedStyle(el).lineHeight),
          titleBottom: title.bottom, width: document.documentElement.clientWidth };
      });
      expect(box.height).toBeLessThan(box.lineHeight * 1.5 + 10);
      expect(box.top).toBeGreaterThanOrEqual(box.titleBottom);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(box.width);
    });
  }
});

test.describe('임시 영상 — 녹음실: 3·2·1 → 멘트 → 영상 위에서 녹음', () => {
  for (const scene of SCENES) {
    test(`${scene.name}: 미리보기는 ${scene.seconds}초 그대로, 장면 시작은 바로 3·2·1 → 멘트 → 영상이 흐르는 동안 녹음 → 이어 보기`, async ({ page }) => {
      test.setTimeout(120000);
      // 녹음기가 켜진 뒤 0.6초부터 3초 말한다 — 영상이 흐르는 동안
      await installSyntheticMic(page, [{ delay: 0.6, dur: 3 }]);
      await watchVideoStart(page);
      await openStudio(page, scene);
      await expect(page.locator('#studio')).toHaveAttribute('data-phase', 'previewing');
      await stopAutoPreview(page);
      await expect(page.locator('.studio-scene-title h1')).toHaveText(scene.title);
      await expect(page.locator('#studio .temp-video-note')).toHaveText(NOTE);
      const clip = page.locator('#clip');
      await expect.poll(() => clip.evaluate((v) => new window.URL(v.currentSrc || v.src).pathname)).toBe(`/clips/legacy5s/${scene.id}.mp4`);
      await expect.poll(() => clip.evaluate((v) => v.duration)).toBeCloseTo(scene.seconds, 1);
      // 멈추는 자리 표시가 없고 진행 시계는 영상 길이 기준이다
      await expect(page.locator('[data-testid="pause-mark"]')).toHaveCount(0);
      await expect(page.locator('.clip-time')).toHaveText(`${String(scene.seconds).padStart(2, '0')}:00`);
      await expect(page.locator('.studio-steps')).toContainText('3·2·1 뒤에 멘트가 떠요');

      // 미리보기: 영상 전체를 끝까지 틀고 준비 화면으로 돌아온다(멈추지 않는다).
      // 끝나면 앱이 곧바로 0초로 되감으므로 끝난 자리는 페이지 안에서 남긴다 — 밖에서 currentTime을 물으면 끝 직전 창을 놓친다.
      // 재생이 끝날 때 브라우저는 pause → ended 순으로 알리고 앱은 pause에서 되감는다 — 그래서 앱보다 먼저 단 pause 듣기에서 읽는다
      await clip.evaluate((v) => {
        window.__previewEnd = null;
        v.addEventListener('pause', () => { window.__previewEnd = { at: v.currentTime, ended: v.ended }; }, { once: true });
      });
      await page.locator('#previewBtn').click();
      await expect(page.locator('#studio')).toHaveAttribute('data-phase', 'previewing');
      await page.waitForFunction(() => window.__previewEnd !== null, null, { timeout: 25000 });
      const end = await page.evaluate(() => window.__previewEnd);
      expect(end.ended).toBe(true);
      expect(end.at).toBeGreaterThan(scene.seconds - 0.1);
      await expect(page.locator('#studio')).toHaveAttribute('data-phase', 'idle', { timeout: 10000 });

      // 장면 시작 → 바로 3·2·1(영상은 첫 화면에 서 있다)
      await page.locator('#recBtn').click();
      await page.locator('#count').waitFor({ timeout: 10000 });
      expect(await clip.evaluate((v) => ({ paused: v.paused, time: v.currentTime }))).toEqual({ paused: true, time: 0 });
      await expect(page.locator('.studio-ready')).toContainText('곧 멘트가 떠요 !');
      // 그다음 멘트(1초) — 그동안도 영상은 첫 화면이다
      await page.locator('#cue').waitFor({ timeout: 5000 });
      expect(await page.locator('#cue #line').textContent()).toBe(scene.line);
      expect(await page.locator('#cue .studio-line-label').textContent()).toBe('멘트');
      // 녹음 — 영상이 처음부터 흐르고(소리 끔) 멘트는 그대로 보인다
      await expect(page.locator('#studio')).toHaveAttribute('data-phase', 'recording', { timeout: 5000 });
      await expect(page.locator('#shout #line')).toHaveText(scene.line);
      await expect(page.locator('#recpill')).toBeVisible();
      await expect.poll(() => clip.evaluate((v) => (v.paused ? -1 : v.currentTime))).toBeGreaterThan(0.5);
      expect(await clip.evaluate((v) => v.muted)).toBe(true);
      // 녹음 중에는 영상을 누르지 않는다(멘트를 보며 인물에 맞춰 말한다)
      expect(await page.locator('.studio-hold-shade').evaluate((el) => getComputedStyle(el).opacity)).toBe('0');

      // 영상이 끝나면 녹음도 끝나고 이어 보기 → 녹음 뒤 화면
      await expect(page.locator('#afterRow')).toBeVisible({ timeout: TAKE_MS });
      const [take] = await takes(page);
      // 녹음기는 영상 길이 + 영상이 움직이기까지 + 끝 0.15초만큼 켜져 있었다 — 말끝으로 일찍 멈추지 않는다
      expect(take.seconds).toBeGreaterThan(scene.seconds + 0.1);
      expect(take.seconds).toBeLessThan(scene.seconds + 1.5);
      // 이어 보기는 영상 0초부터 목소리를 함께 튼다(목소리 자리 = 영상 0초)
      const played = await previews(page);
      expect(played.length).toBeGreaterThan(0);
      expect(played.at(-1).videoTime).toBeLessThan(0.15);
    });
  }

  for (const merge of [scene('fantasy'), scene('drama')]) test(`${merge.name}: 합성 → 업로드 — 완성본은 정확히 ${merge.seconds}.000초이고 목소리는 아이가 영상을 보며 말한 자리에 놓인다`, async ({ page }) => {
    test.setTimeout(150000);
    let uploaded = null;
    await page.route(UPLOAD_PATTERN, (route) => {
      uploaded = JSON.parse(route.request().postData());
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, url: 'https://storage.googleapis.com/fake/dub_test.mp4' }) });
    });
    const merged = [];
    page.on('request', (r) => { if (r.url().includes('/clips/') && r.url().includes('/final/')) merged.push(new URL(r.url()).pathname); });
    await installSyntheticMic(page, [{ delay: 0.6, dur: 3 }]);
    await watchVideoStart(page);
    await openStudio(page, merge);
    await page.locator('#recBtn').click();
    await expect(page.locator('#afterRow')).toBeVisible({ timeout: TAKE_MS });

    // 녹음 안에서 말이 시작된 자리 − 영상이 움직이기 시작한 자리 = 완성본에서 목소리가 시작해야 할 자리
    const raw = await rawTake(page, 0);
    const videoAt = await page.evaluate(() => (window.__mic.takes[0].videoAt - window.__mic.takes[0].startedAt) / 1000);
    expect(videoAt).toBeGreaterThan(0);
    const expected = raw.start - videoAt;

    await page.locator('button', { hasText: '저장하기' }).click();
    await expect(page.locator('#done')).toBeVisible({ timeout: 60000 });
    expect(merged).toContain(`/clips/legacy5s/final/${merge.id}.mp4`);
    expect(uploaded.filename).toMatch(new RegExp(`^dub_${merge.id}_\\d+_[0-9a-f]+\\.mp4$`));
    const mp4 = Buffer.from(uploaded.dataBase64, 'base64');
    expect(Math.abs(mp4Duration(mp4) - merge.seconds)).toBeLessThanOrEqual(0.001);

    // 완성본 소리를 페이지에서 풀어 목소리가 시작하는 자리를 잰다(5ms 창 RMS가 피크의 1/30을 넘는 첫 자리 — rawTake와 같은 잣대)
    const onset = await page.evaluate(async (b64) => {
      const bytes = Uint8Array.from(window.atob(b64), (c) => c.charCodeAt(0));
      const audio = await new window.OfflineAudioContext(1, 48000, 48000).decodeAudioData(bytes.buffer);
      const data = audio.getChannelData(0);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v));
      const win = Math.round(audio.sampleRate * 0.005);
      for (let at = 0; at + win <= data.length; at += win) {
        let sum = 0;
        for (let i = at; i < at + win; i++) sum += data[i] * data[i];
        if (Math.sqrt(sum / win) >= peak / 30) return { onset: at / audio.sampleRate, duration: audio.duration, peak };
      }
      return { onset: -1, duration: audio.duration, peak };
    }, uploaded.dataBase64);
    expect(onset.peak).toBeGreaterThan(0.05);
    // 영상이 움직인 때를 «playing» 이벤트로 잡아 한 프레임(1/30초) 안팎 어긋날 수 있다 — 두 프레임 안에서 맞는다
    expect(Math.abs(onset.onset - expected)).toBeLessThanOrEqual(2 / 30);
  });

  test('녹음 중 영상이 멈추면(브라우저가 세움) 녹음 상태에 갇히지 않고 준비 화면으로 돌아와 다시 녹음할 수 있다', async ({ page }) => {
    test.setTimeout(90000);
    await installSyntheticMic(page, [{ delay: 0.6, dur: 2 }, { delay: 0.6, dur: 2 }]);
    await openStudio(page, scene('fantasy'));
    await page.locator('#recBtn').click();
    await expect(page.locator('#studio')).toHaveAttribute('data-phase', 'recording', { timeout: 10000 });
    await expect.poll(() => page.locator('#clip').evaluate((v) => v.currentTime)).toBeGreaterThan(0.5);
    // 브라우저가 영상을 세운 모양(절전 · 디코더 한도 등) — 예전에는 «ended»만 기다려 녹음 상태에 머물렀다
    await page.locator('#clip').evaluate((v) => v.pause());
    await expect(page.locator('#studio')).toHaveAttribute('data-phase', 'idle', { timeout: 5000 });
    await expect(page.locator('#hint')).toHaveText('영상을 재생하지 못했어요. 장면 시작을 다시 눌러 주세요.');
    await expect(page.locator('#afterRow')).toHaveCount(0);
    // 다시 «장면 시작» — 이번에는 끝까지 녹음된다
    await page.locator('#recBtn').click();
    await expect(page.locator('#afterRow')).toBeVisible({ timeout: TAKE_MS });
  });

  // 영상 위 녹음의 실패 갈래(11/2 종합감사 — 지금 원판 흐름은 recording-voice.spec.js가 본다). 어느 갈래든 그 녹음은 쓰지 않고 준비 화면으로 돌아오며,
  // 다시 «장면 시작»을 누르면 끝까지 녹음된다.
  const recoversFrom = async (page, hint) => {
    await expect(page.locator('#studio')).toHaveAttribute('data-phase', 'idle', { timeout: TAKE_MS });
    await expect(page.locator('#hint')).toHaveText(hint);
    await expect(page.locator('#afterRow')).toHaveCount(0);
    await page.locator('#recBtn').click();
    await expect(page.locator('#afterRow')).toBeVisible({ timeout: TAKE_MS });
  };

  test('녹음기가 켜지지 않으면(2초) 영상을 틀지 않고 준비 화면으로 — 다시 누르면 녹음된다', async ({ page }) => {
    test.setTimeout(90000);
    await installSyntheticMic(page, [{ delay: 0.6, dur: 2 }]);
    await page.addInitScript(() => {
      const start = window.MediaRecorder.prototype.start;
      let refused = false;
      window.MediaRecorder.prototype.start = function (...args) {
        if (refused) return start.apply(this, args);
        refused = true;
      };
    });
    await openStudio(page, scene('fantasy'));
    await page.locator('#recBtn').click();
    await expect(page.locator('#studio')).toHaveAttribute('data-phase', 'idle', { timeout: 10000 });
    expect(await page.locator('#clip').evaluate((v) => v.paused && v.currentTime === 0)).toBe(true);
    await recoversFrom(page, '⚠ 녹음을 시작하지 못했어요 — 다시 눌러 주세요');
  });

  test('영상이 재생을 거절하면(play) 준비 화면으로 — 다시 누르면 녹음된다', async ({ page }) => {
    test.setTimeout(90000);
    await installSyntheticMic(page, [{ delay: 0.6, dur: 2 }]);
    await page.addInitScript(() => {
      const play = window.HTMLMediaElement.prototype.play;
      let refused = false;
      window.HTMLMediaElement.prototype.play = function (...args) {
        if (!refused && this.id === 'clip' && document.querySelector('#studio')?.dataset.phase === 'cue') {
          refused = true;
          return Promise.reject(new window.DOMException('재생 거절', 'NotAllowedError'));
        }
        return play.apply(this, args);
      };
    });
    await openStudio(page, scene('fantasy'));
    await page.locator('#recBtn').click();
    await recoversFrom(page, '영상을 재생하지 못했어요. 장면 시작을 다시 눌러 주세요.');
  });

  test('녹음 중 마이크가 뽑히면 그 녹음을 쓰지 않고 준비 화면으로 — 다시 누르면 마이크를 새로 연결해 녹음된다', async ({ page }) => {
    test.setTimeout(90000);
    await installSyntheticMic(page, [{ delay: 0.6, dur: 2, unplug: 1.2 }, { delay: 0.6, dur: 2 }]);
    await openStudio(page, scene('fantasy'));
    await page.locator('#recBtn').click();
    await recoversFrom(page, '⚠ 마이크에 문제가 생겼어요 — 연결 확인 후 다시 눌러 주세요');
    expect(await page.evaluate(() => window.__mic.requests)).toBe(2);
  });

  test('녹음 파일을 풀지 못하면(브라우저 · 엔진 모두) 저장하지 않고 다시 녹음하게 한다', async ({ page }) => {
    test.setTimeout(120000);
    await installSyntheticMic(page, [{ delay: 0.6, dur: 2 }]);
    await page.addInitScript(() => {
      window.BaseAudioContext.prototype.decodeAudioData = () => Promise.reject(new window.DOMException('풀 수 없음', 'EncodingError'));
    });
    await openStudio(page, scene('fantasy'));
    await page.locator('#recBtn').click();
    await expect(page.locator('#studio')).toHaveAttribute('data-phase', 'idle', { timeout: 90000 });
    await expect(page.locator('#hint')).toHaveText('녹음이 제대로 담기지 않았어요. 다시 눌러 주세요.');
    await expect(page.locator('#afterRow')).toHaveCount(0);
  });

  test('아무 소리도 없으면 저장하지 않고 다시 녹음하게 한다', async ({ page }) => {
    test.setTimeout(60000);
    await installSyntheticMic(page, [{ silent: true }]);
    await openStudio(page, scene('thriller'));
    await page.locator('#recBtn').click();
    await expect(page.locator('#studio')).toHaveAttribute('data-phase', 'recording', { timeout: 10000 });
    await expect(page.locator('#studio')).toHaveAttribute('data-phase', 'idle', { timeout: TAKE_MS });
    await expect(page.locator('#hint')).toHaveAttribute('data-take-check', 'silent');
    await expect(page.locator('#afterRow')).toHaveCount(0);
  });
});

// 완성 화면 그림 위 큰 제목 — 임시 영상 제목(11~14자)은 휴대폰에서 두 줄이 되는데, 낱말 가운데서 끊기면 «한마 / 디»처럼 한 글자만 떨어졌다
// (11/2 해상도 전수 · 큰 휴대폰 430에서 찾음). 줄은 띄어쓰기 자리에서만 바뀌어야 한다.
test.describe('임시 영상 — 휴대폰 완성 화면 제목', () => {
  test.use({ viewport: { width: 360, height: 640 } });
  test('가장 긴 제목도 띄어쓰기 자리에서만 줄이 바뀐다', async ({ page }) => {
    test.setTimeout(150000);
    await page.route(UPLOAD_PATTERN, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, url: 'https://storage.googleapis.com/fake/dub_test.mp4' }) }));
    await installSyntheticMic(page, [{ delay: 0.6, dur: 2 }]);
    await openStudio(page, scene('hero'));
    await page.locator('#recBtn').click();
    await expect(page.locator('#afterRow')).toBeVisible({ timeout: TAKE_MS });
    await page.locator('button', { hasText: '저장하기' }).click();
    await expect(page.locator('#done')).toBeVisible({ timeout: 60000 });
    const title = page.locator('.poster-credit strong');
    await expect(title).toHaveText(scene('hero').title);
    const lines = await title.evaluate((el) => {
      const node = el.firstChild;
      const text = node.textContent;
      const breaks = [];
      let prevTop = null;
      for (let i = 0; i < text.length; i++) {
        if (text[i] === ' ') continue;
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const top = range.getClientRects()[0].top;
        if (prevTop !== null && top > prevTop + 2) breaks.push(text.slice(0, i));
        prevTop = top;
      }
      return breaks;
    });
    expect(lines.length).toBeGreaterThan(0); // 이 폭에서는 두 줄이 된다 — 한 줄이면 이 검사가 아무것도 보지 않는 것
    for (const before of lines) expect(before.endsWith(' '), `«${before}» 뒤에서 줄이 바뀜`).toBe(true);
  });
});

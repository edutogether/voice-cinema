import { test, expect } from '@playwright/test';
import { pauseScenes } from './pause-scenes.js';

// PC 글자 크기는 역할별로 Poster Studio와 같다(11/7 Bumm님 «글씨크기들은 왜 개선이 안됐니 화면만 커지고 포스터 참고해서 맞춰»).
// 기대값은 Poster Studio 라이브를 같은 창 8개에서 잰 렌더 크기이고, 앱의 값은 src/styles/type.css 한 곳에 있다.
// 렌더 크기 = 계산된 글자 크기 × zoom — 작은 창에서 fit.js가 화면을 줄여도 글자는 줄지 않아야 한다.
const WINDOWS = [[1280, 585], [1366, 633], [1536, 729], [1707, 825], [1920, 945], [2048, 1017], [2560, 1305], [3840, 2025]];

const label = (h) => (h >= 960 ? 14 : 13);
const note = (h) => (h >= 960 ? 15 : h <= 699 ? 12 : 13);
const caption = (h) => (h <= 699 ? 13 : 14);
const header = {
  '.festival-steps li > span': () => 13,
  '.festival-steps b': () => 14,
  '.festival-signature': () => 22,
  '.privacylink': () => 12,
};
const MAIN = {
  ...header,
  '.chart-app': () => 19,
  '.chart-app > span': label,
  '.chart-label': () => 15,
  '.chart-invitation h2': (h) => (h <= 820 ? 54 : 63),
  '.chart-invitation > p:last-of-type': () => 19,
  '.chart-guide strong': (h) => (h >= 960 ? 18 : 16),
  '.chart-guide p': note,
  '#home .cinema-footer': () => 15,
  '.chart-eyebrow': label,
  '.chart-heading h1': (h) => (h >= 960 ? 27 : 23),
  '.scene-shell.is-current .gname': () => 28,
  '.scene-shell.is-current .gsub': () => 15,
  '.scene-shell.is-current .tile-enter': () => 16,
  '.scene-position': caption,
  '.scene-choice-card > span': caption,
};
const STUDIO = {
  '.back': () => 15,
  '.studio-scene-label': label,
  '.studio-heading h1': () => 18,
  '.studio-brand': () => 19,
  '.timeline-state': () => 15,
  '.clip-time': () => 15,
  '.controls h2': (h) => (h >= 960 ? 32 : 26),
  '.hint': () => 16,
  '#recBtn': () => 16,
};
const RESULT = {
  ...header,
  '.result-details .result-eyebrow': () => 15,
  '.result-details h2': (h, w) => Math.min(31, Math.max(23, w * 0.016)),
  '#doneMsg': () => 16,
  '#doneHomeBtn': () => 16,
  '#result .workflow-footer': () => 15,
};

async function resize(page, width, height) {
  await page.setViewportSize({ width, height });
  await expect.poll(() => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-w'))))
    .toBeCloseTo(width / Math.min(1, width / 1366, height / 720), 0);
}

async function expectRoles(page, roles, width, height, screen) {
  const rendered = await page.evaluate((selectors) => Object.fromEntries(selectors.map((selector) => {
    const el = [...document.querySelectorAll(selector)].find((node) => node.getBoundingClientRect().width > 0);
    return [selector, el ? parseFloat(getComputedStyle(el).fontSize) * el.currentCSSZoom : null];
  })), Object.keys(roles));
  for (const [selector, expected] of Object.entries(roles)) {
    expect(rendered[selector], `${screen} ${width}×${height} ${selector}`).toBeCloseTo(expected(height, width), 1);
  }
}

async function expectNoOverflow(page, width, height, screen) {
  expect(await page.evaluate(() => ({ x: document.documentElement.scrollWidth - window.innerWidth, y: document.documentElement.scrollHeight - window.innerHeight })), `${screen} ${width}×${height} 스크롤`).toEqual({ x: 0, y: 0 });
}

// 한 줄로 두는 글자가 칸 밖으로 잘리지 않는다 · 머리글 세 묶음이 겹치지 않는다 · 설명과 단추가 구분선 위에 있다
async function expectMainFits(page, width, height) {
  const name = `메인 ${width}×${height}`;
  const clipped = await page.evaluate(() => ['.chart-invitation h2', '.chart-invitation > p:last-of-type', '#home .cinema-footer p', '.chart-guide p']
    .filter((selector) => { const el = document.querySelector(selector); return el.scrollWidth > el.clientWidth; }));
  expect(clipped, `${name} 잘린 글자`).toEqual([]);
  const box = (selector) => page.locator(selector).first().boundingBox();
  const [partners, steps, signature] = await Promise.all([box('.festival-partners'), box('.festival-steps'), box('.festival-signature')]);
  expect(partners.x + partners.width, `${name} 로고와 단계 표시가 겹친다`).toBeLessThanOrEqual(steps.x);
  expect(steps.x + steps.width, `${name} 단계 표시와 InKY 로고가 겹친다`).toBeLessThanOrEqual(signature.x);
  const [button, title, card, line] = await Promise.all([box('.scene-shell.is-current .tile-enter'), box('.scene-shell.is-current .gname'), box('.scene-shell.is-current .tile'), box('.scene-navigation')]);
  expect(button.y + button.height, `${name} «더빙하기»가 구분선에 닿는다`).toBeLessThanOrEqual(line.y);
  expect(title.y + title.height, `${name} 장면 이름이 구분선에 닿는다`).toBeLessThanOrEqual(line.y);
  expect(button.x + button.width, `${name} «더빙하기»가 카드 밖으로 나간다`).toBeLessThanOrEqual(card.x + card.width + 1);
  expect(title.x + title.width, `${name} 장면 이름과 «더빙하기»가 겹친다`).toBeLessThanOrEqual(button.x);
  const [guideText, footer, invitation, guide] = await Promise.all([box('.chart-guide p'), box('#home .cinema-footer'), box('.chart-invitation'), box('.chart-guide')]);
  expect(guideText.y + guideText.height, `${name} 안내 글과 영화제 줄이 겹친다`).toBeLessThanOrEqual(footer.y);
  expect(invitation.y + invitation.height, `${name} 큰 제목과 안내가 겹친다`).toBeLessThanOrEqual(guide.y);
  const touching = await page.evaluate(() => {
    const rects = [...document.querySelectorAll('.scene-choice-card > span')].map((span) => {
      const range = document.createRange();
      range.selectNodeContents(span);
      return range.getBoundingClientRect();
    }).filter((r) => r.width > 0);
    return rects.filter((r, i) => i > 0 && rects[i - 1].right > r.left).length;
  });
  expect(touching, `${name} 그림 이름이 옆 이름과 겹친다`).toBe(0);
}

test('PC 창 8개 메인: 글자가 역할별로 Poster Studio와 같고, 스크롤 · 겹침 · 잘림이 없다', async ({ page }) => {
  await page.goto('/');
  await page.locator('#splash').waitFor({ state: 'detached' });
  await pauseScenes(page);
  for (const [width, height] of WINDOWS) {
    await resize(page, width, height);
    await expectRoles(page, MAIN, width, height, '메인');
    await expectNoOverflow(page, width, height, '메인');
    await expectMainFits(page, width, height);
  }
});

test('9개 조건 밖의 마우스 창: 좁거나 낮아도 스크롤 · 겹침 · 잘림이 없다', async ({ page }) => {
  await page.goto('/');
  await page.locator('#splash').waitFor({ state: 'detached' });
  await pauseScenes(page);
  for (const [width, height] of [[1024, 640], [1100, 620], [1100, 700], [1200, 600], [1200, 800], [1280, 720], [1440, 760], [1600, 600], [2200, 700]]) {
    await resize(page, width, height);
    await expectNoOverflow(page, width, height, '메인');
    await expectMainFits(page, width, height);
  }
});

test('PC 창 8개: «영상 저장 준비 중»이 머리글에 가려지지 않고 개인정보처리방침과 겹치지 않는다', async ({ page }) => {
  await page.route('**/vendor/ffmpeg-core/ffmpeg-core.wasm', () => {});
  await page.goto('/');
  await page.locator('#splash').waitFor({ state: 'detached' });
  await expect(page.locator('.enginebar.show')).toBeVisible({ timeout: 30000 });
  for (const [width, height] of WINDOWS) {
    await resize(page, width, height);
    const [bar, head, link] = await Promise.all(['.enginebar', '#home .festival-header', '#home .privacylink'].map((selector) => page.locator(selector).boundingBox()));
    expect(bar.y, `${width}×${height} 머리글에 가려진다`).toBeGreaterThanOrEqual(head.y + head.height);
    expect(bar.x + bar.width, `${width}×${height} 개인정보처리방침과 겹친다`).toBeLessThanOrEqual(link.x);
  }
});

test('PC 창 8개 녹음실: 글자가 역할별로 Poster Studio와 같고, 스크롤이 없다', async ({ page }) => {
  await page.goto('/');
  await page.locator('#splash').waitFor({ state: 'detached' });
  await pauseScenes(page);
  await page.locator('.scene-shell.is-current .tile').dispatchEvent('click');
  await expect(page.locator('#studio')).toHaveClass(/active/);
  await expect(page.locator('.studio-video-frame')).not.toHaveClass(/is-entering/);
  for (const [width, height] of WINDOWS) {
    await resize(page, width, height);
    await expectRoles(page, STUDIO, width, height, '녹음실');
    await expectNoOverflow(page, width, height, '녹음실');
  }
});

test('PC 창 8개 완성 화면: QR · 저장 중 · 기기 저장 모두 스크롤이 없고, QR 화면 글자는 Poster Studio와 같다', async ({ page }) => {
  test.setTimeout(240000);
  let answer;
  const gate = new Promise((resolve) => { answer = resolve; });
  await page.route('**/voiceCinema/upload', async (route) => {
    const body = await gate;
    await route.fulfill(body);
  });
  await page.goto('/');
  await page.locator('#splash').waitFor({ state: 'detached' });
  await page.locator('.scene-shell.is-current .tile').click();
  await page.locator('#recBtn').click();
  await expect(page.locator('#afterRow')).toBeVisible({ timeout: 60000 });
  await page.locator('#saveBtn').click();
  await expect(page.getByText('내 영화를 저장하고 있어요')).toBeVisible({ timeout: 120000 });
  for (const [width, height] of WINDOWS) {
    await resize(page, width, height);
    await expectNoOverflow(page, width, height, '저장 중');
  }
  answer({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, url: 'https://storage.googleapis.com/fake/dub_type.mp4' }) });
  await expect(page.locator('#qrbox')).toBeVisible({ timeout: 60000 });
  for (const [width, height] of WINDOWS) {
    await resize(page, width, height);
    await expectRoles(page, RESULT, width, height, '완성');
    await expectNoOverflow(page, width, height, '완성');
  }
});

test('PC 창 8개 기기 저장: 안내 글이 작아지지 않고 스크롤이 없다', async ({ page }) => {
  test.setTimeout(240000);
  await page.route('**/voiceCinema/upload', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"ok":false}' }));
  await page.goto('/');
  await page.locator('#splash').waitFor({ state: 'detached' });
  await page.locator('.scene-shell.is-current .tile').click();
  await page.locator('#recBtn').click();
  await expect(page.locator('#afterRow')).toBeVisible({ timeout: 60000 });
  await page.locator('#saveBtn').click();
  await expect(page.locator('#downloadBtn')).toBeVisible({ timeout: 180000 });
  for (const [width, height] of WINDOWS) {
    await resize(page, width, height);
    await expectRoles(page, { '#doneMsg': () => 16, '#downloadBtn': () => 16, '#savemode': caption }, width, height, '기기 저장');
    await expectNoOverflow(page, width, height, '기기 저장');
  }
});

for (const [width, height, touch] of [[390, 844, true], [768, 1024, true], [1366, 1024, true]]) {
  test(`${width}×${height} 터치: PC 글자 역할이 걸리지 않는다`, async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    await page.goto('/');
    await page.locator('#splash').waitFor({ state: 'detached' });
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--type-display'))).toBe('');
    await page.close();
  });
}

// 2026-12-01 00:00(한국 시간) 뒤에는 서버가 영화를 그날 밤 자정에 지우고 /mail도 받지 않는다(410) — 화면도 사실대로여야 한다
// (2027-01-01 분기 감사: 1월 1일에 «11월 30일까지 보관돼요»가 나왔고, 메일 칸은 적은 것을 받자마자 영화를 지웠다).
// 업로드는 가로채 프로덕션에 아무것도 쌓이지 않는다.
import { test, expect } from '@playwright/test';

const UPLOAD_PATTERN = '**/voiceCinema/upload';
const TAKE_MS = 60000;

test.describe.configure({ timeout: 150000 });

async function dubAndSave(page) {
  await page.goto('/');
  await page.locator('.tile', { hasText: 'SF' }).first().click();
  await expect(page.locator('#chipName')).toHaveText('SF');
  await page.locator('#recBtn').click();
  await expect(page.locator('#afterRow')).toBeVisible({ timeout: TAKE_MS });
  await page.locator('button', { hasText: '저장하기' }).click();
}

test('12/1 뒤 PC · 패드에서 QR을 못 만들면 메일 칸 대신 «이 기기에 저장»이 뜬다', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-01T00:00:00+09:00') });
  await page.route(UPLOAD_PATTERN, (route) => route.abort());
  await dubAndSave(page);
  await expect(page.locator('#downloadBtn')).toBeVisible({ timeout: 90000 });
  await expect(page.locator('#mailHandoff')).toHaveCount(0);
  await expect(page.locator('#savemode')).toBeVisible();
  await expect(page.locator('#retryBtn')).toBeVisible();
});

test.describe('휴대폰', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });

  test('12/1 뒤에 만든 영화의 보관 안내는 만든 날짜다 — 자정 직전에도', async ({ page }) => {
    await page.clock.install({ time: new Date('2027-01-01T23:57:00+09:00') });
    await page.route(UPLOAD_PATTERN, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, url: 'https://storage.googleapis.com/fake/dub_sf.mp4' }) }));
    await dubAndSave(page);
    await expect(page.locator('#retentionNote')).toHaveText('이 영화는 1월 1일까지만 보관돼요', { timeout: 90000 });
  });
});

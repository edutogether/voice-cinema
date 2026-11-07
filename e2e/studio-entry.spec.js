import { test, expect } from '@playwright/test';
import { pauseScenes } from './pause-scenes.js';

test.use({ serviceWorkers: 'block' });

const GENRES = [['sf', 'SF'], ['fantasy', '판타지'], ['animation', '애니메이션'], ['hero', '히어로'], ['thriller', '스릴러'], ['drama', '드라마'], ['sports', '스포츠'], ['musical', '뮤지컬']];

for (const [genre, name] of GENRES) {
  test(`${name}: 확대 후 소리를 켠 채 재생을 기다리고 늦게 로딩되어도 크기가 바뀌지 않으며, 받히면 소리와 함께 흐른다`, async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    let releaseVideo;
    const videoGate = new Promise(resolve => { releaseVideo = resolve; });
    // 2.0은 녹음실 재생·멈춤·합성을 원판 한 파일로 한다(1.0의 studio/ 사본 없음).
    await page.route(new RegExp(`/clips/${genre}\\.mp4\\?v=[0-9a-f]{8}$`), async route => {
      await videoGate;
      await route.continue();
    });
    await page.goto('/');
    await page.locator('#splash').waitFor({ state: 'detached' });
    await pauseScenes(page);
    try {
      await page.locator('.scene-choice').filter({ hasText: name }).first().click();
      await expect(page.locator('.studio-video-frame')).not.toHaveClass(/is-entering/);
      const clip = page.locator('#clip');
      const before = await clip.boundingBox();
      expect(before.x).toBe(0);
      expect(before.width).toBe(1920);
      expect(await clip.evaluate(video => video.readyState)).toBe(0);
      await expect(page.locator('#studio')).toHaveAttribute('data-phase', 'previewing');
      await expect(page.locator('.studio-buffering')).toBeVisible();
      await expect(clip).toHaveJSProperty('muted', false);
      await expect(page.locator('#previewBtn')).toBeVisible();
      releaseVideo();
      await expect.poll(() => clip.evaluate(video => !video.paused && !video.muted && video.currentTime > 0)).toBe(true);
      expect(await clip.boundingBox()).toEqual(before);
    } finally {
      releaseVideo();
    }
  });
}

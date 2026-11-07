// 녹음 세션 초기화 회귀 테스트.
//
// 왜 있는가: 옛 구조에서는 "이전 녹음 세션 결과를 버린다"를 goHome()/openStudio()가
// 손으로 호출하는 리셋에 의존했다. 그걸 빠뜨리면 홈에 나갔다 같은 장르로 다시
// 들어왔을 때 이전 녹음이 그대로 살아남아, 다른 학생이 앞 사람의 목소리를
// 저장하게 된다 — 눈에 잘 안 띄면서 사용자가 바로 겪는 종류의 회귀다.
// 리액트 전환에서는 스튜디오 진입마다 컴포넌트를 새로 마운트해 구조적으로 막았고,
// 그게 실제로 지켜지는지 여기서 확인한다.
import { test, expect } from '@playwright/test';
import { pauseScenes } from './pause-scenes.js';
import { stopAutoPreview } from './stop-auto-preview.js';
import { installSyntheticMic } from './synthetic-mic.js';

// 이 두 테스트는 장면·녹음·이어 재생을 포함해 상호작용이 길다. 그 사이 서비스워커가 설치를
// 마치며 캐시·제어권을 가져가면 조작 중이던 화면이 흔들릴 수 있다. 여기서 볼 것은
// 세션 초기화 동작이지 서비스워커가 아니므로, 등록 자체를 막아 결정적으로 만든다
// (서비스워커는 offline-boot.spec.js가 따로 검증한다).
test.beforeEach(async ({ page }) => {
  await page.route('**/sw.js', (route) => route.abort());
  // 저장할 수 있는 녹음 — 크롬 내장 가짜 마이크의 «삐»는 3초를 넘어 이어지는 말로 보여 다시 녹음이 된다(10/26)
  await installSyntheticMic(page, [{ delay: 0.3, dur: 1.5 }]);
});

test('홈에 나갔다 같은 장르로 다시 들어오면 이전 녹음이 남아있지 않다', async ({ page }) => {
  await page.goto('/');
  await page.locator('.tile', { hasText: '드라마' }).first().click();

  // 한 번 끝까지 녹음한다.
  await page.locator('#recBtn').click();
  await expect(page.locator('#afterRow')).toBeVisible({ timeout: 40000 });

  // 홈으로 나갔다가 같은 장르로 다시 들어온다.
  await page.locator('.back').click();
  await expect(page.locator('#home')).toHaveClass(/active/);
  await page.locator('.tile', { hasText: '드라마' }).first().click();
  await expect(page.locator('#studio')).toHaveClass(/active/);

  // 이전 녹음이 버려져 처음 상태여야 한다.
  await expect(page.locator('#recBtn')).toBeVisible();
  await expect(page.locator('#afterRow')).toBeHidden();
  await stopAutoPreview(page);
  await expect(page.locator('#hint')).toContainText("'장면 시작'을 누르면");
});

test('녹음 도중 홈으로 나가면 그 녹음 결과가 화면에 반영되지 않는다', async ({ page }) => {
  await page.goto('/');
  await page.locator('.tile', { hasText: '애니메이션' }).first().click();
  await page.locator('#recBtn').click();

  // 카운트다운이 끝나고 녹음이 시작된 뒤에 나간다.
  await expect(page.locator('.recpill')).toBeVisible({ timeout: 15000 });
  await page.locator('.back').click();
  await expect(page.locator('#home')).toHaveClass(/active/);

  // 기다리는 동안 장면이 넘어가 같은 카드가 뒤편으로 가지 않게 자동 넘김을 멈춘다(8장면에서는 두 칸 넘어간 카드가 가려진다).
  await pauseScenes(page);
  // 원래 녹음·이어 재생이 끝났을 시간(녹음은 말 시작 뒤 최대 3초, 소리를 못 읽으면 기다림 2.5초 + 3초 · 이어 재생 5초 + 여유)을 지나도 다른 화면으로 넘어가면 안 된다.
  await page.waitForTimeout(14000);
  await expect(page.locator('#home')).toHaveClass(/active/);

  // 다시 들어가도 처음 상태다.
  await page.locator('.tile', { hasText: '애니메이션' }).first().click();
  await expect(page.locator('#recBtn')).toBeVisible();
  await expect(page.locator('#afterRow')).toBeHidden();
});

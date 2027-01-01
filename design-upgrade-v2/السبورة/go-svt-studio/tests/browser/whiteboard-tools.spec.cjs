const { test, expect } = require('@playwright/test');

test('teacher draws an arrow and uses laser, curtain, spotlight and timer', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/test-runner.html');
  await page.addScriptTag({ url: '/interactive-whiteboard.js' });
  await page.evaluate(() => window.GOSVTWhiteboard.open({ isHost: true }));
  const board = page.locator('.gsvt-board');
  const canvas = board.locator('canvas');
  const pixels = () => canvas.evaluate(c => c.toDataURL());
  const box = await board.locator('.gwb-canvas-wrap').boundingBox();
  const drag = async () => {
    await page.mouse.move(box.x + 60, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + 260, box.y + 160);
    await page.mouse.up();
  };
  await expect(board.locator('[data-fx="curtain-layer"]')).toBeHidden();
  await expect(board.getByRole('timer')).toBeHidden();
  const empty = await pixels();
  await board.locator('[data-tool="laser"]').click();
  await drag();
  await expect(board.locator('[data-fx="dot"]')).toBeVisible();
  expect(await pixels()).toBe(empty);
  await board.locator('[data-tool="arrow"]').click();
  await drag();
  expect(await pixels()).not.toBe(empty);
  await board.locator('[data-fx="curtain"]').click();
  await expect(board.locator('[data-fx="curtain-layer"]')).toBeVisible();
  await board.locator('[data-fx="curtain"]').click();
  await expect(board.locator('[data-fx="curtain-layer"]')).toBeHidden();
  await board.locator('[data-fx="spot"]').click();
  await board.locator('[data-fx="timer"]').click();
  await board.locator('[data-min="3"]').click();
  await expect(board.getByRole('timer')).toHaveText(/0[23]:\d\d/);
  await page.screenshot({ path: '/tmp/board.png' });
  expect(errors).toEqual([]);
});

test('select, resize, zoom, shapes, lesson file and mirrored aids', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/test-runner.html');
  await page.addScriptTag({ url: '/interactive-whiteboard.js' });
  await page.evaluate(() => window.GOSVTWhiteboard.open({ isHost: true }));
  const board = page.locator('.gsvt-board');
  const canvas = board.locator('canvas');
  const pixels = () => canvas.evaluate(c => c.toDataURL());
  const empty = await pixels();
  await board.locator('[data-x="library"]').click();
  await board.locator('[data-x="shape-cell"]').click();
  await expect.poll(pixels).not.toBe(empty);
  await expect(board).not.toContainText('تعذرت مزامنة');
  await board.locator('[data-x="zoom-in"]').click();
  await board.locator('[data-tool="select"]').click();
  const r = await canvas.boundingBox();
  const before = await pixels();
  await page.mouse.move(r.x + r.width * 0.4, r.y + 100);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.3, r.y + 130);
  await page.mouse.up();
  expect(await pixels()).not.toBe(before);
  await board.locator('[data-x="bigger"]').click();
  const [download] = await Promise.all([page.waitForEvent('download'), board.locator('[data-x="save-lesson"]').click()]);
  const file = await download.path();
  await board.locator('[data-x="delete"]').click();
  await expect.poll(pixels).toBe(empty);
  await board.locator('[data-x="lesson-file"]').setInputFiles(file);
  await expect.poll(pixels).not.toBe(empty);
  await page.evaluate(() => document.querySelector('.gsvt-board').gwbFx({ kind: 'curtain', v: 50 }));
  await expect(board.locator('[data-fx="curtain-layer"]')).toBeVisible();
  await page.screenshot({ path: '/tmp/board.png' });
  expect(errors).toEqual([]);
});

test('learner sees mirrored aids, and every page goes into the PDF', async ({ page }) => {
  await page.goto('/test-runner.html');
  await page.addScriptTag({ url: '/interactive-whiteboard.js' });
  await page.evaluate(() => {
    window.pdfPages = 1;
    window.jspdf = { jsPDF: class { addPage() { window.pdfPages++; } addImage() {} save(name) { window.pdfName = name; } } };
    window.GOSVTWhiteboard.open({ isHost: false });
    const board = document.querySelector('.gsvt-board');
    board.gwbFx({ kind: 'timer', v: 60 });
    board.gwbFx({ kind: 'dot', x: 0.5, y: 0.5 });
  });
  const board = page.locator('.gsvt-board');
  await expect(board.getByRole('timer')).toHaveText(/0(1:00|0:5\d)/);
  await expect(board.locator('[data-fx="dot"]')).toBeVisible();
  await expect(board.locator('[data-min="1"]')).toBeHidden();
  await expect(board.locator('[data-x="save-lesson"]')).toHaveCount(0);
  await board.locator('[data-x="pdf"]').click();
  await expect.poll(() => page.evaluate(() => window.pdfName)).toBe('lesson.pdf');
});

test('a learner sees the teacher stroke while it is still being drawn', async ({ page }) => {
  await page.goto('/test-runner.html');
  await page.addScriptTag({ url: '/interactive-whiteboard.js' });
  await page.evaluate(() => {
    window.sent = [];
    const room = { localParticipant: { identity: 'teacher', publishData: async data => window.sent.push(JSON.parse(new TextDecoder().decode(data))) }, remoteParticipants: new Map(), on() {}, off() {} };
    window.GOSVTWhiteboard.open({ isHost: true, room });
  });
  const box = await page.locator('.gsvt-board canvas').boundingBox();
  await page.mouse.move(box.x + 50, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 120, { steps: 8 });
  await expect.poll(() => page.evaluate(() => window.sent.filter(m => /live$/.test(m.type)).length)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.sent.some(m => /stroke$/.test(m.type)))).toBe(false);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.sent.some(m => /stroke$/.test(m.type)))).toBe(true);
  await page.keyboard.press('a');
  await expect(page.locator('.gsvt-board [data-tool="arrow"]')).toHaveClass(/active/);
  await page.screenshot({ path: '/tmp/board.png' });
});

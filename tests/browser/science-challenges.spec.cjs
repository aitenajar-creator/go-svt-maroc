const {test,expect}=require('@playwright/test');

test.beforeEach(async({page})=>{
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  return url.origin==='http://127.0.0.1:8765'?route.continue():route.abort();
 });
 await page.addInitScript(()=>{localStorage.removeItem('gosvt-language');localStorage.removeItem('gosvt-lang');localStorage.removeItem('gosvt-app-language');});
 await page.goto('/laboratory.html');
 await page.waitForFunction(()=>window.GOSVTLanguage&&typeof window.GOSVTLanguage.set==='function');
 await page.evaluate(()=>window.GOSVTLanguage.set('ar'));
 await expect(page.locator('#science-challenges')).toBeVisible();
});

test('six scientific challenges render with accessible answer groups',async({page})=>{
 await expect(page.locator('#challenge-list .gs-challenge-card')).toHaveCount(6);
 await expect(page.locator('#challenge-list fieldset')).toHaveCount(6);
 await expect(page.locator('#challenge-list input[type=radio]')).toHaveCount(24);
 await expect(page.locator('#challenge-score')).toContainText('0 / 6');
});

test('correct answer reveals a scientific explanation and updates score and progress',async({page})=>{
 await page.locator('input[name="science-challenge-variables"][value="1"]').check();
 await page.locator('#challenge-list .gs-challenge-card').nth(0).locator('.gs-challenge-check').click();
 await expect(page.locator('#challenge-list .gs-challenge-card').nth(0).locator('.gs-challenge-feedback')).toHaveAttribute('data-state','correct');
 await expect(page.locator('#challenge-list .gs-challenge-card').nth(0).locator('.gs-challenge-feedback')).toContainText('المتغير المستقل');
 await expect(page.locator('#challenge-score')).toContainText('1 / 6');
 await expect(page.locator('#challenge-progress-label')).toContainText('1 من 6');
});

test('incorrect answer receives corrective feedback without increasing the score',async({page})=>{
 await page.locator('input[name="science-challenge-trend"][value="0"]').check();
 await page.locator('#challenge-list .gs-challenge-card').nth(1).locator('.gs-challenge-check').click();
 await expect(page.locator('#challenge-list .gs-challenge-card').nth(1).locator('.gs-challenge-feedback')).toHaveAttribute('data-state','incorrect');
 await expect(page.locator('#challenge-score')).toContainText('0 / 6');
});

test('reset clears selected answers, feedback, score and progress',async({page})=>{
 await page.locator('input[name="science-challenge-variables"][value="1"]').check();
 await page.locator('#challenge-list .gs-challenge-card').nth(0).locator('.gs-challenge-check').click();
 await page.locator('#challenge-reset').click();
 await expect(page.locator('#challenge-score')).toContainText('0 / 6');
 await expect(page.locator('#challenge-progress-label')).toContainText('0 من 6');
 await expect(page.locator('input[name="science-challenge-variables"]:checked')).toHaveCount(0);
 await expect(page.locator('#challenge-list .gs-challenge-feedback[data-state]')).toHaveCount(0);
});

test('answered challenges preserve score and explanation when the interface language changes',async({page})=>{
 await page.locator('input[name="science-challenge-variables"][value="1"]').check();
 await page.locator('#challenge-list .gs-challenge-card').nth(0).locator('.gs-challenge-check').click();
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await expect(page.locator('#challenge-list .gs-challenge-card').nth(0).locator('h3')).toContainText('independent variable');
 await expect(page.locator('#challenge-list .gs-challenge-card').nth(0).locator('.gs-challenge-feedback')).toContainText('Correct answer');
 await expect(page.locator('#challenge-score')).toContainText('1 / 6');
});

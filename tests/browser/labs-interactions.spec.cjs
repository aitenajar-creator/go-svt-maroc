const {test,expect}=require('@playwright/test');

test('physiology quiz preserves answered state while browsing stages and resets for the next question',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/student-physiology-lab.html');

  const options=page.locator('#quiz-options .quiz-option');
  const next=page.locator('#quiz-next');
  const feedback=page.locator('#quiz-feedback');
  await expect(options).toHaveCount(3);
  await expect(next).toBeDisabled();

  await options.first().click();
  await expect(options.first()).toBeDisabled();
  await expect(options.first()).toHaveClass(/correct/);
  await expect(feedback).not.toBeEmpty();
  await expect(next).toBeEnabled();

  await page.locator('#next').click();
  await expect(page.locator('#organ-title')).toHaveText('المريء');
  await expect(options.first()).toBeDisabled();
  await expect(options.nth(1)).toBeDisabled();
  await expect(options.first()).toHaveClass(/correct/);
  await expect(feedback).not.toBeEmpty();
  await expect(next).toBeEnabled();

  await next.click();
  await expect(options.first()).toBeEnabled();
  await expect(feedback).toHaveText('');
  await expect(next).toBeDisabled();
});

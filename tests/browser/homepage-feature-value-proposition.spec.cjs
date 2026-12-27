const {test,expect}=require('@playwright/test');

test('homepage feature cards explain platform value instead of repeating resource categories',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/index.html');

  const cards=page.locator('.features .feature-card');
  await expect(cards).toHaveCount(4);
  await expect(cards.nth(0).locator('h3')).toContainText('مسارات حسب مستواك');
  await expect(cards.nth(1).locator('h3')).toContainText('تعلّم بالممارسة');
  await expect(cards.nth(2).locator('h3')).toContainText('تتبّع تقدمك');
  await expect(cards.nth(3).locator('h3')).toContainText('ثنائية اللغة');

  await expect(cards.nth(0).locator('p')).toContainText('المستوى');
  await expect(cards.nth(1).locator('p')).toContainText('المنهجية');
  await expect(cards.nth(2).locator('p')).toContainText('مراجعة');
});

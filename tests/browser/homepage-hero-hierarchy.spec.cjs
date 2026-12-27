const {test,expect}=require('@playwright/test');

test('homepage hero keeps two clear primary actions while all learning destinations remain available',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/index.html');

  const heroActions=page.locator('.gs-hero .hero-buttons a');
  await expect(heroActions).toHaveCount(2);
  await expect(heroActions.nth(0)).toHaveAttribute('href','#cours');
  await expect(heroActions.nth(0)).toContainText('تصفح الدروس');
  await expect(heroActions.nth(1)).toHaveAttribute('href','#examens');
  await expect(heroActions.nth(1)).toContainText('الامتحانات الوطنية');

  const quickAccess=page.locator('.gs-home-command .gs-command-card');
  await expect(quickAccess).toHaveCount(6);
  for(const href of ['#cours','#exercices','#examens','#quiz','/mobile-app.html','/platform.html']){
    await expect(page.locator(`.gs-home-command a.gs-command-card[href="${href}"]`)).toHaveCount(1);
  }
});

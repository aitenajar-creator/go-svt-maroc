const {test,expect}=require('@playwright/test');

test('homepage level cards open the matching course level',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());

  for(const level of ['TC','1BAC','2BAC']){
    await page.goto('/index.html');
    await page.locator(`.gs-level-card[data-go-level="${level}"]`).click();

    const matchingTab=page.locator(`#cours .level-tab-btn[data-level="${level}"]`);
    await expect(matchingTab, `course tab for ${level}`).toHaveClass(/\\bactive\\b/);
    await expect(page.locator('#cours')).toHaveClass(/\\bactive\\b/);
  }
});

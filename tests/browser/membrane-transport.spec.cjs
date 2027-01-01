const {test,expect}=require('@playwright/test');

test.beforeEach(async({page})=>{
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  return url.origin==='http://127.0.0.1:8765'?route.continue():route.abort();
 });
 await page.goto('/student-membrane-transport-lab.html');
});

test('osmosis model moves water toward the higher concentration and conserves total volume',async({page})=>{
 await expect(page.locator('#volume-a')).toHaveText('50.0 mL');
 await expect(page.locator('#volume-b')).toHaveText('50.0 mL');
 await page.locator('#step-water').click();
 await expect(page.locator('#volume-a')).toHaveText('47.5 mL');
 await expect(page.locator('#volume-b')).toHaveText('52.5 mL');
 await expect(page.locator('#water-direction')).toHaveText('H₂O →');
 const a=Number((await page.locator('#volume-a').textContent()).replace(' mL',''));
 const b=Number((await page.locator('#volume-b').textContent()).replace(' mL',''));
 expect(a+b).toBeCloseTo(100,5);
 await expect(page.locator('#interpretation')).toContainText('أعلى في B');
});

test('changing initial concentrations takes effect after reset',async({page})=>{
 await page.locator('#left-concentration').evaluate(el=>{el.value='300';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.locator('#right-concentration').evaluate(el=>{el.value='75';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.locator('#reset-water').click();
 await page.locator('#step-water').click();
 await expect(page.locator('#volume-a')).toHaveText('52.5 mL');
 await expect(page.locator('#volume-b')).toHaveText('47.5 mL');
 await expect(page.locator('#water-direction')).toHaveText('← H₂O');
});

test('language switch updates the scientific interface in French and English',async({page})=>{
 await page.locator('[data-language="fr"]').click();
 await expect(page.locator('html')).toHaveAttribute('lang','fr');
 await expect(page.locator('h1')).toHaveText('Transport membranaire : osmose');
 await expect(page.locator('#step-water')).toHaveText('Un pas');
 await page.locator('[data-language="en"]').click();
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page.locator('h1')).toHaveText('Membrane transport: osmosis');
 await expect(page.locator('#step-water')).toHaveText('Advance one step');
});

test('physiology workspace exposes the dedicated membrane transport lab',async({page})=>{
 await page.goto('/student-physiology-lab.html');
 await page.locator('.membrane-lab-shortcut a').click();
 await expect(page).toHaveURL(/student-membrane-transport-lab\.html$/);
 await expect(page.locator('h1')).toHaveText('النقل عبر الغشاء: الأسموزية');
});

test('calculation assumptions are visible and the saved dark theme is respected',async({page})=>{
 await expect(page.locator('.model-equation code')).toContainText('0.02');
 await expect(page.locator('.model-equation')).toContainText('ليستا ثابتين فيزيائيين');
 await page.addInitScript(()=>localStorage.setItem('gosvt-theme','dark'));
 await page.reload();
 await expect(page.locator('html')).toHaveClass(/dark/);
});

test('reset feedback follows the selected English interface',async({page})=>{
 await page.locator('[data-language="en"]').click();
 await page.locator('#reset-water').click();
 await expect(page.locator('#model-status')).toHaveText('The model has been reset to its initial conditions.');
});

const {test,expect}=require('@playwright/test');
const fs=require('node:fs/promises');

test.beforeEach(async({page})=>{
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  return url.origin==='http://127.0.0.1:8765'?route.continue():route.abort();
 });
 await page.addInitScript(()=>{localStorage.removeItem('gosvt-language');localStorage.removeItem('gosvt-lang');localStorage.removeItem('gosvt-app-language');});
 await page.goto('/laboratory.html');
 await page.waitForFunction(()=>window.GOSVTLanguage&&typeof window.GOSVTLanguage.set==='function');
 await page.evaluate(()=>window.GOSVTLanguage.set('ar'));
 await expect(page.locator('#scientific-data-lab')).toBeVisible();
});

test('built-in synthetic dataset produces seven observations and descriptive statistics',async({page})=>{
 await expect(page.locator('#science-data-table tbody tr')).toHaveCount(7);
 await expect(page.locator('#science-data-stats .gs-data-stat').first()).toContainText('7');
 await expect(page.locator('#science-data-chart svg circle')).toHaveCount(7);
 await expect(page.locator('#science-data-status')).toContainText('بيانات توضيحية افتراضية');
 await expect(page.locator('#science-data-summary')).toContainText('قوي');
});

test('custom two-column data recalculates mean, median, slope and correlation',async({page})=>{
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await page.locator('#science-data-input').fill(['Day\tRate','1\t2','2\t4','3\t6'].join('\n'));
 await page.locator('#science-data-calculate').click();
 await expect(page.locator('#science-data-table tbody tr')).toHaveCount(3);
 const cards=page.locator('#science-data-stats .gs-data-stat');
 await expect(cards.nth(0)).toContainText('3');
 await expect(cards.nth(1)).toContainText('4');
 await expect(cards.nth(2)).toContainText('4');
 await expect(cards.nth(8)).toContainText('2');
 await expect(cards.nth(9)).toContainText('1');
 await expect(page.locator('#science-data-chart svg circle')).toHaveCount(3);
});

test('invalid or insufficient data is not presented as a successful analysis',async({page})=>{
 await page.locator('#science-data-input').fill(['x\ty','1\t2'].join('\n'));
 await page.locator('#science-data-calculate').click();
 await expect(page.locator('#science-data-status')).toContainText('ثلاث نقاط على الأقل');
 await expect(page.locator('#science-data-status')).toHaveAttribute('data-state','warning');
 await expect(page.locator('#science-data-table tbody tr')).toHaveCount(0);
});

test('CSV export contains the analysed user-provided values',async({page})=>{
 await page.locator('#science-data-input').fill(['x,y','1,10','2,20','3,30'].join('\n'));
 await page.locator('#science-data-calculate').click();
 const downloadPromise=page.waitForEvent('download');
 await page.locator('#science-data-export').click();
 const download=await downloadPromise;
 expect(download.suggestedFilename()).toBe('go-svt-scientific-data.csv');
 const file=await download.path();
 const csv=await fs.readFile(file,'utf8');
 expect(csv).toContain('# provenance: user-provided data; source and collection method not verified');
 expect(csv).toContain('"x","y"');
 expect(csv).toContain('3,30');
});

test('analysis controls and indicator labels follow the shared English language state',async({page})=>{
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await expect(page.locator('#science-data-calculate')).toHaveText('Analyse data');
 await expect(page.locator('#science-data-stats .gs-data-stat').first()).toContainText('Observations');
 await expect(page.locator('#science-data-chart-title')).toHaveText('Plot of values and the relationship between variables');
});


test('semicolon tables accept decimal commas and retain variable labels',async({page})=>{
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await page.locator('#science-data-input').fill(['Day;Length (mm)','1;3,2','2;4,5','3;5,1'].join('\n'));
 await page.locator('#science-data-calculate').click();
 await expect(page.locator('#science-data-status')).toHaveAttribute('data-state','success');
 await expect(page.locator('#science-data-table thead')).toContainText('Day');
 await expect(page.locator('#science-data-table thead')).toContainText('Length (mm)');
 await expect(page.locator('#science-data-table tbody tr')).toHaveCount(3);
 await expect(page.locator('#science-data-table tbody tr').first()).toContainText('3.2');
});

test('malformed rows are rejected instead of silently omitted from the analysis',async({page})=>{
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await page.locator('#science-data-input').fill(['Day;Value','1;2,5','2;not-a-number','3;4,0'].join('\n'));
 await page.locator('#science-data-calculate').click();
 await expect(page.locator('#science-data-status')).toHaveAttribute('data-state','warning');
 await expect(page.locator('#science-data-status')).toContainText('missing or non-numeric');
 await expect(page.locator('#science-data-table tbody tr')).toHaveCount(0);
});


test('data relationship is shown as an accessible scatter plot, not a connected category line',async({page})=>{
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await page.locator('#science-data-input').fill(['Time (h)\tRate (mm)','0\t2','3\t7','1\t4'].join('\n'));
 await page.locator('#science-data-calculate').click();
 const svg=page.locator('#science-data-chart svg');
 await expect(svg.locator('circle.gs-data-point')).toHaveCount(3);
 await expect(svg.locator('polyline')).toHaveCount(0);
 await expect(svg.locator('circle title').first()).toContainText('Time (h)');
 await expect(svg.locator('text.gs-data-tick')).toHaveCount(10);
 await expect(page.locator('#science-data-summary')).toContainText('Correlation does not establish causation');
});

 
test('quoted delimiters inside headers do not override the actual table separator',async({page})=>{
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await page.locator('#science-data-input').fill(['"Growth; stage"\t"Rate, mm"','1\t2.5','2\t3.5','3\t4.5'].join('\\n'));
 await page.locator('#science-data-calculate').click();
 await expect(page.locator('#science-data-status')).toHaveAttribute('data-state','success');
 await expect(page.locator('#science-data-table thead')).toContainText('Growth; stage');
 await expect(page.locator('#science-data-table thead')).toContainText('Rate, mm');
 await expect(page.locator('#science-data-table tbody tr')).toHaveCount(3);
 await expect(page.locator('#science-data-table tbody tr').first()).toContainText('2.5');
});

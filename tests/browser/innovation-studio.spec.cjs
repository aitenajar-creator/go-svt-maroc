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
 await expect(page.locator('#innovation-studio')).toBeVisible();
});

test('safe project templates prefill research questions and structured planning fields',async({page})=>{
 await expect(page.locator('[data-innovation-template]')).toHaveCount(4);
 await page.getByRole('button',{name:/التنوع البيولوجي/}).click();
 await expect(page.locator('#innovation-title')).toHaveValue('رصد التنوع البيولوجي في محيط المؤسسة');
 await expect(page.locator('#innovation-question')).toHaveValue(/كيف يتغير عدد الأنواع/);
 await expect(page.locator('#innovation-method')).toHaveValue(/دون جمع أو لمس/);
 await expect(page.locator('#innovation-theme')).toHaveValue('biodiversity');
});

test('project report includes research design, observations, conclusion and stage progress',async({page})=>{
 await page.getByRole('button',{name:/استعمال الماء/}).click();
 await page.locator('#innovation-title').fill('مشروع ترشيد الماء');
 await page.locator('#innovation-observations').fill('الفترة الأولى: 12 ملاحظة. الفترة الثانية: 8 ملاحظات. مصدر البيانات: سجل مدرسي.');
 await page.locator('#innovation-conclusion').fill('انخفض عدد مرات الاستعمال المرصودة في الفترة الثانية.');
 await page.locator('#innovation-build').click();
 await expect(page.locator('#innovation-preview')).toContainText('مشروع ترشيد الماء');
 await expect(page.locator('#innovation-preview')).toContainText('سجل مدرسي');
 await page.locator('[data-innovation-stage]').nth(0).check();
 await page.locator('[data-innovation-stage]').nth(1).check();
 await expect(page.locator('#innovation-progress-label')).toContainText('2 / 5');
 await expect(page.locator('#innovation-export')).toBeEnabled();
});

test('project export produces a structured JSON file with an explicit safety scope',async({page})=>{
 await page.locator('[data-innovation-template="waste"]').click();
 await page.locator('#innovation-build').click();
 const downloadPromise=page.waitForEvent('download');
 await page.locator('#innovation-export').click();
 const download=await downloadPromise;
 expect(download.suggestedFilename()).toBe('go-svt-innovation-project.json');
 const payload=JSON.parse(await fs.readFile(await download.path(),'utf8'));
 expect(payload.format).toBe('GO-SVT-Innovation-Project');
 expect(payload.theme).toBe('waste');
 expect(payload.safetyScope).toContain('No unknown sample collection');
});

test('a report cannot be exported until a title and research question are supplied',async({page})=>{
 await page.locator('#innovation-build').click();
 await expect(page.locator('#innovation-status')).toContainText('أدخل عنوان المشروع والسؤال العلمي');
 await expect(page.locator('#innovation-export')).toBeDisabled();
});

test('safety limits remain visible and interface labels follow English language changes',async({page})=>{
 await expect(page.locator('.gs-innovation-safety')).toContainText('لا تجمع عينات مجهولة');
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await expect(page.locator('#innovation-build')).toHaveText('Build project report');
 await page.getByRole('button',{name:/Biodiversity/}).click();
 await expect(page.locator('#innovation-title')).toHaveValue('Biodiversity observation around the school');
});

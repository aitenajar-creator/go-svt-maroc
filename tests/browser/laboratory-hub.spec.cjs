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
  await expect(page.locator('html')).toHaveAttribute('lang','ar');
  await expect(page.locator('#lab-hub-total')).toHaveText('26');
});

test('scientific catalogue renders all existing modules and navigates to the real activity',async({page})=>{
  const cards=page.locator('.gs-lab-catalog-card');
  await expect(cards).toHaveCount(26);
  const cell=page.locator('.gs-lab-catalog-card').filter({has:page.getByRole('heading',{name:'استكشاف الخلية'})});
  await expect(cell).toHaveCount(1);
  await cell.getByRole('link',{name:/فتح النشاط/}).click();
  await expect(page).toHaveURL(/#cell-lab$/);
  await expect(page.locator('#cell-lab')).toBeInViewport();
  await expect(cell.locator('.gs-lab-card-status')).toContainText('تم فتحه في هذه الجلسة');
});

test('search, scientific-domain filters and activity-type filters compose correctly',async({page})=>{
  const cards=page.locator('.gs-lab-catalog-card');
  await page.locator('#lab-hub-search').fill('ADN');
  await expect(cards).toHaveCount(2);
  await page.locator('#lab-hub-search').fill('');
  await page.locator('#lab-hub-topic').selectOption('geology');
  await expect(cards).toHaveCount(4);
  await page.locator('#lab-hub-kind').selectOption('assessment');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('تحدي التأريخ النسبي');
});

test('empty results can be reset without losing the catalogue',async({page})=>{
  const search=page.locator('#lab-hub-search');
  await search.fill('مصطلح غير موجود إطلاقاً');
  await expect(page.locator('#lab-hub-empty')).toBeVisible();
  await expect(page.locator('.gs-lab-catalog-card')).toHaveCount(0);
  await page.getByRole('button',{name:'إعادة ضبط البحث'}).click();
  await expect(page.locator('.gs-lab-catalog-card')).toHaveCount(26);
  await expect(search).toBeFocused();
});

test('catalogue re-renders its labels after the shared document language changes',async({page})=>{
  await page.locator('#lab-language').click();
  await expect(page.locator('#lab-hub-search')).toHaveAttribute('placeholder','Rechercher une expérience ou une notion...');
  await expect(page.locator('.gs-lab-card-link').first()).toContainText('Ouvrir l’activité');
  await page.locator('#lab-language').click();
  await expect(page.locator('#lab-hub-search')).toHaveAttribute('placeholder','Search an experiment or concept...');
  await expect(page.locator('.gs-lab-card-link').first()).toContainText('Open activity');
});

test('microscope control is explicitly digital zoom and scales down as well as up',async({page})=>{
  const slider=page.locator('#lab-zoom');
  const specimen=page.locator('#micro-specimen');
  await expect(slider).toHaveAttribute('aria-label','تكبير العرض الرقمي');
  await expect(page.locator('#lab-zoom-label')).toHaveText('×1.0');
  await expect.poll(()=>specimen.evaluate(el=>el.style.transform)).toBe('scale(1)');
  await slider.focus();
  await slider.press('Home');
  await expect(page.locator('#lab-zoom-label')).toHaveText('×0.4');
  await expect(slider).toHaveAttribute('aria-valuetext','×0.4');
  await expect.poll(()=>specimen.evaluate(el=>el.style.transform)).toBe('scale(0.4)');
  await slider.press('End');
  await expect(page.locator('#lab-zoom-label')).toHaveText('×4.0');
  await expect.poll(()=>specimen.evaluate(el=>el.style.transform)).toBe('scale(4)');
});

test('microscope explanation distinguishes digital display zoom from optical magnification',async({page})=>{
  await expect(page.locator('.gs-micro-info p')).toContainText('لا يغيّر ذلك التكبير البصري للمجهر');
  await expect(page.locator('.gs-micro-fact')).toContainText('التكبير الكلي للمجهر يساوي تكبير العدسة العينية');
});

test('microscope and photosynthesis explainers use explicit English translations',async({page})=>{
  await page.locator('#lab-language').click();
  await page.locator('#lab-language').click();
  await expect(page.locator('#microscope-lab .gs-lab-section-heading p')).toContainText('digital zoom');
  await expect(page.locator('#photosynthesis-lab .gs-lab-section-heading p')).toContainText('limiting factors');
  await expect(page.locator('#photosynthesis-lab .gs-photo-note')).toContainText('not an experimental measurement');
  await page.locator('#lab-language').click();
  await page.locator('#lab-language').click();
  await expect(page.locator('#photosynthesis-lab .gs-photo-note')).toContainText('Modèle pédagogique qualitatif simplifié');
});

test('mitosis and meiosis activities render and explain correctly in English',async({page})=>{
 await page.addInitScript(()=>{window.__labErrors=[];window.addEventListener('error',event=>window.__labErrors.push(event.message));});
 await page.reload();
 const initial=await page.evaluate(()=>({step:document.getElementById('mitosis-lab')?.dataset.mitosisStep,errors:window.__labErrors,loaded:performance.getEntriesByType('resource').some(entry=>entry.name.includes('laboratory.js'))}));
 expect(initial.errors).toEqual([]);
 expect(initial.loaded).toBe(true);
 await expect(page.locator('#mitosis-lab')).toHaveAttribute('data-mitosis-step','0');
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page.locator('#mitosis-sequence')).toContainText('Start by selecting prophase.');
 await page.locator('[data-mitosis-stage="prophase"]').click();
 await expect(page.locator('#mitosis-lab')).toHaveAttribute('data-mitosis-step','1');
 await expect(page.locator('#mitosis-sequence')).toContainText('Prophase: Chromosomes condense and become visible');
 await expect(page.locator('#mitosis-feedback')).toHaveText('Correct! The next phase is Metaphase.');
 await expect(page.locator('#meiosis-question-list .gs-meiosis-question').first()).toContainText('It usually produces two daughter cells');
 await page.locator('#meiosis-question-list [data-meiosis-index="0"][data-meiosis-type="mitosis"]').click();
 await expect(page.locator('#meiosis-question-list .gs-meiosis-question').first()).toContainText('This is a typical outcome of mitosis');
 await expect(page.locator('#meiosis-progress')).toHaveText('Correctly classified: 1 / 6');
 await expect(page.locator('#meiosis-feedback')).toHaveText('Classify feature 2 of 6.');
});

test('mitosis and meiosis static labels include English translations',async({page})=>{
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await expect(page.locator('#mitosis-lab h3')).toHaveText('Order the stages of mitosis');
 await expect(page.locator('#meiosis-compare-lab h3')).toHaveText('Distinguish mitosis from meiosis');
 await expect(page.locator('#mitosis-reset')).toHaveText('Reset phase order');
 await expect(page.locator('#meiosis-reset')).toHaveText('Restart activity');
});


test('osmosis model updates direction, supports equilibrium, reset and English localization',async({page})=>{
 const left=page.locator('#membrane-left-concentration'),right=page.locator('#membrane-right-concentration');
 await expect(page.locator('#membrane-transport-simulation')).toHaveAttribute('data-direction','left');
 await expect(page.locator('#membrane-direction')).toContainText('الجانب الأيسر');
 await left.focus();await left.press('Home');await left.press('ArrowRight');await left.press('ArrowRight');
 await right.focus();await right.press('End');for(let i=0;i<3;i++)await right.press('ArrowLeft');
 await expect(page.locator('#membrane-transport-simulation')).toHaveAttribute('data-direction','right');
 await expect(page.locator('#membrane-direction')).toContainText('الجانب الأيمن');
 await page.locator('#membrane-equalize').click();
 await expect(page.locator('#membrane-transport-simulation')).toHaveAttribute('data-direction','balanced');
 await expect(page.locator('#membrane-direction')).toContainText('لا يوجد اتجاه صافٍ');
 await page.locator('#membrane-reset').click();
 await expect(left).toHaveValue('8');
 await expect(right).toHaveValue('3');
 await expect(page.locator('#membrane-transport-simulation')).toHaveAttribute('data-direction','left');
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await expect(page.locator('#membrane-direction')).toHaveText('Water tends to move toward the left side');
 await expect(page.locator('#membrane-explanation')).toContainText('higher solute concentration');
});

test('specimen atlas switches between plant, animal and fungal reference cards',async({page})=>{
 await expect(page.locator('#specimen-title')).toHaveText('بشرة البصل');
 await expect(page.locator('[data-specimen-photo="onion"]')).toBeVisible();
 await page.locator('[data-specimen="stomata"]').click();
 await expect(page.locator('#specimen-title')).toHaveText('ثغور ورقة نبات');
 await expect(page.locator('[data-specimen="stomata"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('[data-specimen-photo="stomata"]')).toBeVisible();
 await expect(page.locator('[data-specimen-photo="onion"]')).toBeHidden();
 await page.locator('[data-specimen="cheek"]').click();
 await expect(page.locator('#specimen-description')).toContainText('خلايا حيوانية');
 await page.locator('[data-specimen="yeast"]').click();
 await expect(page.locator('#specimen-title')).toHaveText('خلايا الخميرة');
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await expect(page.locator('#specimen-title')).toHaveText('Yeast cells');
 await expect(page.locator('#specimen-question')).toContainText('budding');
});

test('immune response model navigates four stages and localizes dynamic explanations',async({page})=>{
 await expect(page.locator('#immune-response-model')).toHaveAttribute('data-stage','0');
 await expect(page.locator('#immune-stage-title')).toContainText('التعرّف على بنية مستضدية');
 await page.locator('#immune-next').click();
 await expect(page.locator('#immune-response-model')).toHaveAttribute('data-stage','1');
 await expect(page.locator('#immune-stage-title')).toContainText('المناعة الفطرية');
 await page.locator('[data-immune-stage="2"]').click();
 await expect(page.locator('#immune-stage-title')).toContainText('المناعة التكيفية');
 await page.locator('#immune-next').click();
 await expect(page.locator('#immune-response-model')).toHaveAttribute('data-stage','3');
 await expect(page.locator('#immune-stage-title')).toContainText('الذاكرة المناعية');
 await page.evaluate(()=>window.GOSVTLanguage.set('en'));
 await expect(page.locator('#immune-stage-title')).toHaveText('Development of immune memory');
 await expect(page.locator('#immune-stage-keypoint')).toContainText('secondary response');
 await page.locator('#immune-next').click();
 await expect(page.locator('#immune-response-model')).toHaveAttribute('data-stage','0');
});

test('immune knowledge check scores answers, explains feedback and can be reset',async({page})=>{
 const questions=page.locator('.gs-immune-question');
 await expect(questions).toHaveCount(3);
 await questions.nth(0).getByRole('button',{name:'استجابة عامة وسريعة نسبياً'}).click();
 await expect(page.locator('#immune-quiz-score')).toHaveText('1 / 3');
 await expect(questions.nth(0).locator('small')).toContainText('إجابة صحيحة');
 await expect(questions.nth(0).locator('small')).toContainText('الحواجز والخلايا البلعمية والالتهاب');
 await questions.nth(1).getByRole('button',{name:'إنتاج الصفائح الدموية'}).click();
 await expect(page.locator('#immune-quiz-score')).toHaveText('1 / 3');
 await expect(questions.nth(1).locator('small')).toContainText('ليست هذه الإجابة الصحيحة');
 await questions.nth(2).getByRole('button',{name:'بفضل خلايا الذاكرة المتكونة سابقاً'}).click();
 await expect(page.locator('#immune-quiz-score')).toHaveText('2 / 3');
 await expect(page.locator('#immune-quiz-feedback')).toContainText('أكملت الأسئلة الثلاثة');
 await page.locator('#immune-quiz-reset').click();
 await expect(page.locator('#immune-quiz-score')).toHaveText('0 / 3');
 await expect(questions.nth(1).locator('button').first()).toBeEnabled();
});

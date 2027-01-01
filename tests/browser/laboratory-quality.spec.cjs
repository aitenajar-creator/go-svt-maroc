const {test,expect}=require('@playwright/test');

async function openLaboratory(page){
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    return ['127.0.0.1','localhost'].includes(url.hostname)?route.continue():route.abort();
  });
  const response=await page.goto('/laboratory.html');
  expect(response,'laboratory document should load').not.toBeNull();
  expect(response.status()).toBe(200);
}

test('laboratory exposes its complete set of uniquely addressable learning modules',async({page})=>{
  await openLaboratory(page);
  const modules=page.locator('main.gs-lab-main section.gs-lab-section[id]');
  await expect(modules).toHaveCount(21);
  const ids=await modules.evaluateAll(items=>items.map(item=>item.id));
  expect(new Set(ids).size,'module anchor IDs must be unique').toBe(ids.length);
  for(const id of ['microscope-lab','cell-lab','dna-pairing-lab','transcription-lab','enzyme-lab','photosynthesis-lab','genetics-lab','geology-lab','ecosystem-lab','biodiversity-observer','water-cycle-lab','tectonic-model','digestive-journey']){
    await expect(page.locator('#'+id)).toHaveCount(1);
  }
});

test('microscope zoom control updates the displayed magnification and specimen scale',async({page})=>{
  await openLaboratory(page);
  const zoom=page.locator('#lab-zoom');
  await zoom.evaluate(el=>{el.value='240';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});
  await expect(page.locator('#lab-zoom-label')).toHaveText('×240');
  const scale=await page.locator('#micro-specimen').evaluate(el=>getComputedStyle(el).transform);
  expect(scale).not.toBe('none');
});

test('mitosis activity rejects an incorrect first stage and accepts the correct sequence',async({page})=>{
  await openLaboratory(page);
  await page.locator('[data-mitosis-stage="telophase"]').click();
  await expect(page.locator('#mitosis-progress-label')).toContainText('0 / 4');
  await expect(page.locator('#mitosis-feedback')).toContainText('ليس هذا الترتيب الصحيح بعد');
  for(const stage of ['prophase','metaphase','anaphase','telophase']){
    await page.locator('[data-mitosis-stage="'+stage+'"]').click();
  }
  await expect(page.locator('#mitosis-progress-label')).toContainText('4 / 4');
  await expect(page.locator('#mitosis-progress-bar')).toHaveCSS('width',/\d+px/);
  await expect(page.locator('#mitosis-feedback')).toContainText('أحسنت');
  await page.locator('#mitosis-reset').click();
  await expect(page.locator('#mitosis-progress-label')).toContainText('0 / 4');
});

test('water-quality scenario recalculates indicators and explains its limitations',async({page})=>{
  await openLaboratory(page);
  await page.locator('#water-quality-ph').evaluate(el=>{el.value='5.5';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});
  await expect(page.locator('#water-quality-ph-value')).toHaveText('5.5');
  await expect(page.locator('#water-quality-focus')).toContainText('درجة الحموضة');
  await expect(page.locator('#water-quality-status')).toContainText('مؤشر');
  await expect(page.locator('#water-quality-feedback')).toContainText('الماء أكثر حمضية');
});

test('pollution scenario recomputes residual pressure from both user-controlled inputs',async({page})=>{
  await openLaboratory(page);
  await page.locator('#pollution-load').evaluate(el=>{el.value='80';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.locator('#pollution-response').evaluate(el=>{el.value='50';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});
  await expect(page.locator('#pollution-residual')).toHaveText('40%');
  await expect(page.locator('#pollution-improvement')).toHaveText('60%');
  await page.locator('#pollution-sim-reset').click();
  await expect(page.locator('#pollution-residual')).toHaveText('42%');
});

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


test('evolution lab keeps simulated points inside the chart after lowering the generation limit',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/index.html#student-space');
  const open=page.locator('#evo-open');
  await expect(open).toBeVisible();
  await open.click();
  const limit=page.locator('#evo-limit');
  await limit.evaluate(el=>{el.value='40';el.dispatchEvent(new Event('input',{bubbles:true}));});
  for(let i=0;i<10;i++)await page.locator('#evo-step').click();
  await limit.evaluate(el=>{el.value='5';el.dispatchEvent(new Event('input',{bubbles:true}));});
  const xs=await page.locator('#evo-chart circle').evaluateAll(nodes=>nodes.map(node=>Number(node.getAttribute('cx'))));
  expect(xs.length).toBe(11);
  expect(Math.min(...xs)).toBeGreaterThanOrEqual(35);
  expect(Math.max(...xs)).toBeLessThanOrEqual(565);
});


test('lab deep links open the requested system or model and clear the link after manual selection',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/student-physiology-lab.html?system=unknown');
  await expect(page.locator('#organ-title')).toHaveText('الفم');
  await page.goto('/student-physiology-lab.html?system=respiratory');
  await expect(page.locator('[data-system="respiratory"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#organ-title')).toHaveText('الأنف');
  await expect(page.locator('#stage-count')).toHaveText('1 / 4');
  await page.locator('[data-system="digestive"]').click();
  await expect(page.locator('#organ-title')).toHaveText('الفم');
  expect(new URL(page.url()).search).toBe('');
  await page.reload();
  await expect(page.locator('#organ-title')).toHaveText('الفم');

  await page.goto('/student-molecular-lab.html?model=unknown');
  await expect(page.locator('[data-model="plant"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#ml-model-title')).toHaveText('الخلية النباتية');
  await page.goto('/student-molecular-lab.html?model=dna');
  await expect(page.locator('[data-model="dna"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#ml-model-title')).toHaveText('الحمض النووي ADN');
  await expect(page.locator('#ml-parts button')).toHaveCount(3);
  await page.locator('[data-model="animal"]').click();
  await expect(page.locator('#ml-model-title')).toHaveText('الخلية الحيوانية');
  expect(new URL(page.url()).search).toBe('');
  await page.reload();
  await expect(page.locator('#ml-model-title')).toHaveText('الخلية الحيوانية');
});

test('physiology lab restores saved stage, visited journey and best quiz score after reload',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/student-physiology-lab.html');
  await expect(page.locator('#journey-status')).toContainText('1 من 5');
  await page.locator('#next').click();
  await page.locator('#next').click();
  await expect(page.locator('#organ-title')).toHaveText('المعدة');
  await expect(page.locator('#journey-status')).toContainText('3 من 5');

  const options=page.locator('#quiz-options .quiz-option');
  await options.nth(0).click();await page.locator('#quiz-next').click();
  await options.nth(1).click();await page.locator('#quiz-next').click();
  await options.nth(2).click();await page.locator('#quiz-next').click();
  await expect(page.locator('#quiz-question')).toContainText('نتيجتك');
  await expect(page.locator('#quiz-best')).toContainText('3 من 3');
  await expect(page.locator('#save-status')).toContainText('محفوظ على هذا الجهاز');

  await page.reload();
  await expect(page.locator('#organ-title')).toHaveText('المعدة');
  await expect(page.locator('#stage-count')).toHaveText('3 / 5');
  await expect(page.locator('#journey-status')).toContainText('3 من 5');
  await expect(page.locator('#quiz-best')).toContainText('3 من 3');
  await expect(page.locator('#steps .step.is-visited')).toHaveCount(3);

  await page.locator('#steps .step').nth(3).click();
  await page.locator('#steps .step').nth(4).click();
  await expect(page.locator('#journey-status')).toContainText('اكتملت الرحلة');
  await expect(page.locator('#steps .step.is-visited')).toHaveCount(5);
  await page.reload();
  await expect(page.locator('#organ-title')).toHaveText('الأمعاء الغليظة');
  await expect(page.locator('#journey-status')).toContainText('اكتملت الرحلة');

  await page.locator('[data-lang="fr"]').click();
  await page.locator('[data-system="respiratory"]').click();
  await expect(page.locator('#organ-title')).toHaveText('Nez');
  await page.reload();
  await expect(page.locator('#organ-title')).toHaveText('Nez');
  await expect(page.locator('[data-lang="fr"]')).toHaveAttribute('aria-pressed','true');
  await page.setViewportSize({width:375,height:812});
  await expect(page.locator('#save-status')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});

test('signed-in physiology lab syncs journey and quiz completion through the existing learning event contract',async({page})=>{
  await page.addInitScript(()=>{
    const uid='11111111-1111-4111-8111-111111111111';
    window.__physiologyEvents=[];
    const builder={
      select(){return this},eq(){return this},in(){return this},order(){return this},limit(){return this},
      then(resolve,reject){return Promise.resolve({data:[],error:null}).then(resolve,reject);},
      upsert(batch){window.__physiologyEvents.push(...batch.map(row=>JSON.parse(JSON.stringify(row))));return Promise.resolve({error:null});}
    };
    window.supabaseClient={
      auth:{
        async getSession(){return {data:{session:{user:{id:uid}}}};},
        async getUser(){return {data:{user:{id:uid}}};},
        onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}};}
      },
      from(){return builder;}
    };
  });
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/student-physiology-lab.html');
  await expect(page.locator('#save-status')).toContainText('محفوظ في حسابك');

  for(let i=0;i<4;i++)await page.locator('#next').click();
  await expect.poll(()=>page.evaluate(()=>window.__physiologyEvents.length)).toBe(1);
  const journey=await page.evaluate(()=>window.__physiologyEvents[0]);
  expect(journey.event_kind).toBe('lab');
  expect(journey.resource_key).toBe('physiology:digestive');
  expect(journey.payload.kind).toBe('journey-complete');
  expect(journey.payload.source).toBe('physiology-lab');
  expect(journey.payload.stagesVisited).toBe(5);

  const options=page.locator('#quiz-options .quiz-option');
  await options.nth(0).click();await page.locator('#quiz-next').click();
  await options.nth(1).click();await page.locator('#quiz-next').click();
  await options.nth(2).click();await page.locator('#quiz-next').click();
  await expect.poll(()=>page.evaluate(()=>window.__physiologyEvents.length)).toBe(2);
  const quiz=await page.evaluate(()=>window.__physiologyEvents[1]);
  expect(quiz.resource_key).toBe('physiology:digestive');
  expect(quiz.payload.kind).toBe('quiz-complete');
  expect(quiz.payload.score).toBe(3);
  expect(quiz.payload.total).toBe(3);
  await expect(page.locator('#save-status')).toContainText('محفوظ في حسابك');
});

test('molecular lab restores explored parts, active model and language after reload',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/student-molecular-lab.html');
  await expect(page.locator('#ml-journey-status')).toContainText('1 من 6');
  await expect(page.locator('#ml-save-status')).toContainText('محفوظ على هذا الجهاز');
  const plantParts=page.locator('#ml-parts button');
  await expect(plantParts).toHaveCount(6);
  await expect(page.locator('#ml-parts button.is-explored')).toHaveCount(1);

  for(let i=0;i<6;i++)await plantParts.nth(i).click();
  await expect(page.locator('#ml-journey-status')).toContainText('6 من 6');
  await expect(page.locator('#ml-journey-status')).toContainText('1 من 3');
  await expect(page.locator('#ml-parts button.is-explored')).toHaveCount(6);

  await page.locator('[data-model="animal"]').click();
  await expect(page.locator('#ml-model-title')).toHaveText('الخلية الحيوانية');
  await expect(page.locator('#ml-parts button')).toHaveCount(5);
  await expect(page.locator('#ml-journey-status')).toContainText('1 من 5');
  await page.locator('#ml-parts button').nth(1).click();
  await expect(page.locator('#ml-journey-status')).toContainText('2 من 5');
  await expect(page.locator('#ml-parts button.is-explored')).toHaveCount(2);

  await page.reload();
  await expect(page.locator('[data-model="animal"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#ml-model-title')).toHaveText('الخلية الحيوانية');
  await expect(page.locator('#ml-journey-status')).toContainText('2 من 5');
  await expect(page.locator('#ml-journey-status')).toContainText('1 من 3');
  await expect(page.locator('#ml-parts button.is-explored')).toHaveCount(2);

  await page.locator('#ml-language').click();
  await expect(page.locator('html')).toHaveAttribute('lang','fr');
  await expect(page.locator('html')).toHaveAttribute('dir','ltr');
  await expect(page.locator('#ml-journey-status')).toContainText('Éléments explorés : 2 sur 5 · Modèles terminés : 1 sur 3');
  await expect(page.locator('#ml-save-status')).toContainText('Enregistré sur cet appareil');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang','fr');
  await expect(page.locator('[data-model="animal"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#ml-model-title')).toHaveText('Cellule animale');
  await expect(page.locator('#ml-journey-status')).toContainText('Éléments explorés : 2 sur 5');
  await page.setViewportSize({width:375,height:812});
  await expect(page.locator('#ml-save-status')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1)).toBe(true);
});

test('signed-in molecular lab syncs completed models through the existing learning event contract',async({page})=>{
  const uid='11111111-1111-4111-8111-111111111111';
  await page.addInitScript(()=>{
    const uid='11111111-1111-4111-8111-111111111111';
    window.__molecularEvents=[];
    const builder={
      select(){return this},eq(){return this},in(){return this},order(){return this},limit(){return this},
      then(resolve,reject){return Promise.resolve({data:[],error:null}).then(resolve,reject);},
      upsert(batch){window.__molecularEvents.push(...batch.map(row=>JSON.parse(JSON.stringify(row))));return Promise.resolve({error:null});}
    };
    window.supabaseClient={
      auth:{
        async getSession(){return {data:{session:{user:{id:uid}}}};},
        async getUser(){return {data:{user:{id:uid}}};},
        onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}};}
      },
      from(){return builder;}
    };
  });
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/student-molecular-lab.html');
  await expect(page.locator('#ml-journey-status')).toContainText('0 من 6');

  const parts=page.locator('#ml-parts button');
  for(let i=0;i<6;i++)await parts.nth(i).click();
  await expect.poll(()=>page.evaluate(()=>window.__molecularEvents.length)).toBe(1);
  const event=await page.evaluate(()=>window.__molecularEvents[0]);
  expect(event.event_kind).toBe('lab');
  expect(event.resource_key).toBe('molecular:plant');
  expect(event.payload.source).toBe('molecular-lab');
  expect(event.payload.kind).toBe('model-complete');
  expect(event.payload.partsExplored).toBe(6);
  expect(event.payload.totalParts).toBe(6);
  await expect(page.locator('#ml-journey-status')).toContainText('6 من 6');
  await expect(page.locator('#ml-save-status')).toContainText('محفوظ في حسابك');
  const saved=await page.evaluate(id=>JSON.parse(localStorage.getItem('gosvt-molecular-v1:'+id)),uid);
  expect(saved.models.plant.completed).toBe(true);
  expect(saved.pending.length).toBe(0);
});

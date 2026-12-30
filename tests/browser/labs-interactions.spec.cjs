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

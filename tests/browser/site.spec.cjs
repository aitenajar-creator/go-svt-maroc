const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const path=require('node:path');
const installFixture=require('./auth-fixture.cjs');
const root=path.resolve(__dirname,'../..');

async function isolate(page, options={}) {
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://127.0.0.1:8765'){
      if(url.hostname==='cdn.jsdelivr.net'&&url.pathname.includes('supabase-js'))return route.fulfill({contentType:'application/javascript',body:''});
      return route.abort();
    }
    if(url.pathname==='/supabase-config.js')return route.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,'supabase-config.js'),'utf8')});
    return route.continue();
  });
  await page.addInitScript({content:'('+installFixture.toString()+')('+JSON.stringify(options)+');'});
}

test('the existing standalone audit suite passes in a real browser',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  page.on('dialog',dialog=>dialog.type()==='confirm'?dialog.accept():dialog.dismiss());
  await page.goto('/test-runner.html');
  const result=await page.evaluate(()=>window.runAuditTests());
  expect(result.total).toBeGreaterThan(20);
  expect(result.results.filter(item=>!item.passed)).toEqual([]);
});

test('auth gate keeps typed fields and focus across view switches and refreshes',async({page})=>{
  await isolate(page);
  await page.goto('/index.html#student-space');
  await expect(page.locator('#gs-l-email')).toBeVisible();
  const tabs=page.locator('#student-space-content .gs-auth-tabs');
  await expect(tabs).toHaveAttribute('role','group');
  await expect(tabs.locator('[role="tablist"], [role="tab"]')).toHaveCount(0);
  await expect(tabs.locator('[data-view="login"]')).toHaveAttribute('aria-pressed','true');
  await page.locator('#gs-l-email').fill('student@example.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('#gs-l-pwd').focus();
  await page.evaluate(()=>window.StudentAccount.renderGate(document.getElementById('student-space-content')));
  await expect(page.locator('#gs-l-email')).toHaveValue('student@example.invalid');
  await expect(page.locator('#gs-l-pwd')).toHaveValue('fixture-password');
  await expect(page.locator('#gs-l-pwd')).toBeFocused();
  await tabs.locator('[data-view="register"]').click();
  await expect(tabs.locator('[data-view="register"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#gs-r-email')).toHaveValue('student@example.invalid');
  await expect(page.locator('#gs-r-pwd')).toHaveValue('');
  await expect(tabs.locator('[data-view="register"]')).toBeFocused();
  await page.locator('#gs-r-email').fill('changed@example.invalid');
  await tabs.locator('[data-view="login"]').click();
  await expect(page.locator('#gs-l-email')).toHaveValue('changed@example.invalid');
});

test('login, token refresh and logout use the new learning platform',async({page})=>{
  await isolate(page);
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@example.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(()=>page.evaluate(()=>window.StudentAccount.getSyncStatus().phase)).toBe('ready');

  // The redesigned platform replaces the old student-space UI after login.
  await expect(page.locator('#student-space-content .gs-learning-platform')).toBeVisible();
  await page.locator('#student-space-content .sp-nav [data-sp-route="notes"]').click();
  await page.locator('#student-space-content [data-sp-action="note"]').first().click();
  const noteForm=page.locator('#sp-dialog #sp-record-form');
  await expect(noteForm).toBeVisible();
  await page.locator('#sp-dialog #sp-record-title').fill('Unsent draft');
  await page.locator('#sp-dialog #sp-record-body').fill('Do not discard this text.');
  await page.evaluate(async()=>{
    window.__authFixture.emit('TOKEN_REFRESHED');
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  await expect(page.locator('#sp-dialog #sp-record-body')).toHaveValue('Do not discard this text.');
  // Close the modal before testing the sidebar logout control; the native dialog
  // correctly blocks pointer events outside it while it is open.
  await page.locator('#sp-dialog [data-sp-close]').click();
  await expect(page.locator('#sp-dialog')).toBeHidden();
  await page.locator('#student-space-content .gs-learning-platform [data-sp-action="logout"]').click();
  await expect(page.locator('#gs-l-email')).toBeVisible();
  await expect(page.locator('#student-space-content .gs-learning-platform')).toHaveCount(0);
});

test('platform data refresh keeps keyboard focus on the active control',async({page})=>{
  await isolate(page,{signedIn:true});
  await page.goto('/index.html#student-space');
  const platform=page.locator('#student-space-content .gs-learning-platform');
  await expect(platform).toBeVisible();
  const selector='#sp-main [data-sp-action="route"][data-view="learning"]';
  await platform.locator(selector).first().focus();
  await expect(platform.locator(selector).first()).toBeFocused();
  await page.evaluate(()=>window.GoSVTStudentPlatform.refresh());
  await expect(platform.locator(selector).first()).toBeFocused();
});

test('partial cloud failure retains quiz history and offers retry',async({page})=>{
  await isolate(page,{signedIn:true,failTable:'student_learning_state'});
  await page.goto('/index.html#student-space');
  await expect.poll(()=>page.evaluate(()=>window.StudentAccount?.getSyncStatus().phase)).toBe('partial');
  const count=await page.evaluate(()=>StudentSpace.getProfileData(StudentAccount.activeProfileId()).quizResults.length);
  expect(count).toBe(1);
  await expect(page.locator('[data-gs-sync-retry]')).toBeVisible();
  await page.evaluate(()=>{window.__authFixture.failTable='';});
  await page.locator('[data-gs-sync-retry]').click();
  await expect.poll(()=>page.evaluate(()=>StudentAccount.getSyncStatus().phase)).toBe('ready');
});


test('student topbar logout and mobile navigation stay usable at 390px',async({page})=>{
  await isolate(page);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/index.html#student-space');
  await page.locator('#gs-l-email').fill('student@example.invalid');
  await page.locator('#gs-l-pwd').fill('fixture-password');
  await page.locator('form[data-form="login"] button[type="submit"]').click();
  await expect.poll(()=>page.evaluate(()=>window.StudentAccount.getSyncStatus().phase)).toBe('ready');
  const platform=page.locator('#student-space-content .gs-learning-platform');
  await expect(platform).toBeVisible();
  const logout=platform.locator('.sp-topbar [data-sp-action="logout"]');
  await expect(logout).toBeVisible();
  await expect(platform.locator('.sp-sidebar-bottom [data-sp-action="logout"]')).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  const menu=platform.locator('.sp-mobile-menu');
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded','true');
  await platform.locator('.sp-nav [data-sp-route="notes"]').click();
  await expect(platform.locator('[data-sp-breadcrumb]')).toHaveText('دفتر ملاحظاتي');
  await expect(menu).toHaveAttribute('aria-expanded','false');
});

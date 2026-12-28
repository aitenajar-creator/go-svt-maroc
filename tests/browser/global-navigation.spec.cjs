const {test,expect}=require('@playwright/test');

test('keyboard users can skip the global navigation to main content',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/index.html');
  await page.keyboard.press('Tab');
  const skip=page.locator('.skip-link');
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await expect(skip).toHaveAttribute('href','#main-content');
  const main=page.locator('#main-content');
  await expect(main).toHaveAttribute('tabindex','-1');
  await expect(page.locator('#accueil')).toHaveClass(/active/);
  await skip.click();
  await expect(page).toHaveURL(/#main-content$/);
  await expect(main).toBeFocused();
  await expect(page.locator('#accueil')).toHaveClass(/active/);
});

test('global navigation preserves every destination and groups related journeys',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/index.html');
  const nav=page.locator('#primary-navigation');
  await expect(nav).toBeVisible();
  await expect(nav.locator('a[href="#accueil"]')).toHaveAttribute('aria-current','page');
  const expected=[
    '#accueil','#cours','#exercices','#examens','#quiz','#resumes','#student-space',
    'platform.html','/mobile-app.html','/professional-exam/','teacher-public-library.html',
    'teacher-community.html','#fiches','#revision','#documents','#ressources',
    '#divers','#divers','/laboratory.html','/education-updates.html','#contact'
  ];
  const actual=await nav.locator('a').evaluateAll(links=>links.filter(link=>!link.closest('.nav-mobile-quick')).map(link=>link.getAttribute('href')));
  expect(actual).toHaveLength(expected.length);
  for(const href of new Set(expected)) expect(actual.filter(value=>value===href)).toHaveLength(href==='#divers'?2:1);
  await expect(nav.locator('.nav-group')).toHaveCount(6);
});

test('student and teacher navigation separates audience-specific sections and shares divers',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/index.html');
  const student=page.locator('#nav-student-learning-menu');
  const teacher=page.locator('#nav-teacher-development-menu');
  await expect(student.locator('a[href="#fiches"]')).toHaveCount(0);
  await expect(student.locator('a[href="#documents"]')).toHaveCount(0);
  await expect(student.locator('a[href="#ressources"]')).toHaveText('موارد التلميذ');
  await expect(student.locator('a[href="#divers"]')).toHaveCount(1);
  await expect(teacher.locator('a[href="#fiches"]')).toHaveCount(1);
  await expect(teacher.locator('a[href="#documents"]')).toHaveCount(1);
  await expect(teacher.locator('a[href="#divers"]')).toHaveCount(1);
});

test('six-domain navigation keeps the approved taxonomy and limited quick access',async({page})=>{
await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());await page.setViewportSize({width:1280,height:900});await page.goto('/index.html');const nav=page.locator('#primary-navigation');
for(const id of ['nav-student-learning-menu','nav-teacher-development-menu','nav-digital-services-menu','nav-science-innovation-menu','nav-education-knowledge-menu','nav-about-contact-menu'])await expect(nav.locator('#'+id)).toHaveCount(1);
await expect(nav.locator('.nav-group')).toHaveCount(6);await expect(page.locator('.header-quick-access a')).toHaveCount(2);await expect(page.locator('.header-quick-access a[href="#student-space"]')).toBeVisible();await expect(page.locator('.header-quick-access a[href="/mobile-app.html"]')).toBeVisible();await expect(nav.locator('a[href="/svt/"]')).toHaveCount(0);
});
test('mobile navigation exposes quick access and retains all six domains',async({page})=>{
await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());await page.setViewportSize({width:390,height:844});await page.goto('/index.html');const nav=page.locator('#primary-navigation');await page.locator('.mobile-menu-btn').click();await expect(nav).toBeVisible();await expect(nav.locator('.nav-mobile-quick')).toHaveCount(2);await expect(nav.locator('.nav-group')).toHaveCount(6);
});

test('mobile menu and nested navigation expose accurate accessible states',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.setViewportSize({width:390,height:844});
  await page.goto('/index.html');
  const nav=page.locator('#primary-navigation');
  const menuButton=page.locator('.mobile-menu-btn');
  await expect(menuButton).toBeVisible();
  await expect(menuButton).toHaveAttribute('aria-expanded','false');
  await expect(nav).toBeHidden();
  await menuButton.click();
  await expect(menuButton).toHaveAttribute('aria-expanded','true');
  await expect(nav).toBeVisible();

  const learning=nav.locator('[aria-controls="nav-student-learning-menu"]');
  const submenu=nav.locator('#nav-student-learning-menu');
  await expect(learning).toHaveAttribute('aria-expanded','false');
  await expect(submenu).toBeHidden();
  await learning.click();
  await expect(learning).toHaveAttribute('aria-expanded','true');
  await expect(submenu).toBeVisible();
  await nav.locator('a[href="#cours"]').click();
  await expect(page).toHaveURL(/#cours$/);
  await expect(nav.locator('a[href="#cours"]')).toHaveAttribute('aria-current','page');
  await expect(nav.locator('a[href="#accueil"]')).not.toHaveAttribute('aria-current', 'page');
  await expect(nav).toBeHidden();
  await expect(menuButton).toHaveAttribute('aria-expanded','false');

  await page.goBack();
  await expect(page).not.toHaveURL(/#cours$/);
  await expect(nav.locator('a[href="#accueil"]')).toHaveAttribute('aria-current','page');
  await expect(nav.locator('a[href="#cours"]')).not.toHaveAttribute('aria-current', 'page');

  await page.goForward();
  await expect(page).toHaveURL(/#cours$/);
  await expect(nav.locator('a[href="#cours"]')).toHaveAttribute('aria-current','page');
});

test('Escape closes the open group and restores focus to the menu control',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.setViewportSize({width:390,height:844});
  await page.goto('/index.html');
  const menuButton=page.locator('.mobile-menu-btn');
  await menuButton.click();
  const teachers=page.locator('[aria-controls="nav-teacher-development-menu"]');
  await teachers.click();
  await expect(teachers).toHaveAttribute('aria-expanded','true');
  await page.keyboard.press('Escape');
  await expect(teachers).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('#nav-teacher-development-menu')).toBeHidden();
  await expect(page.locator('#primary-navigation')).toBeHidden();
  await expect(menuButton).toHaveAttribute('aria-expanded','false');
  await expect(menuButton).toBeFocused();
});

test('footer provides direct access to the main site workspaces',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/index.html');
  const footer=page.locator('footer.footer');
  await expect(footer).toBeVisible();
  const hrefs=await footer.locator('a').evaluateAll(links=>links.map(link=>link.getAttribute('href')));
  for(const href of [
    '#student-space','platform.html','/mobile-app.html','/laboratory.html',
    '/education-updates.html','teacher-public-library.html','teacher-community.html',
    '/professional-exam/','#contact'
  ]) expect(hrefs).toContain(href);
  await expect(footer.locator('.footer-section')).toHaveCount(5);
});

test('clicking the header brand closes the mobile menu and synchronizes ARIA',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.setViewportSize({width:390,height:844});
  await page.goto('/index.html');
  const menuButton=page.locator('.mobile-menu-btn');
  const nav=page.locator('#primary-navigation');
  await menuButton.click();
  await expect(nav).toBeVisible();
  await expect(menuButton).toHaveAttribute('aria-expanded','true');
  await page.locator('.header .logo').click();
  await expect(nav).toBeHidden();
  await expect(menuButton).toHaveAttribute('aria-expanded','false');
});

test('laboratory keeps its own responsive header and mobile navigation',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/laboratory.html');
  const header=page.locator('.gs-lab-page .header');
  const nav=header.locator('.main-nav');
  await expect(nav).toBeVisible();
  let dimensions=await header.evaluate(element=>({client:element.clientWidth,scroll:element.scrollWidth}));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.client+1);
  await page.setViewportSize({width:390,height:844});
  await expect(header.locator('#lab-menu')).toBeVisible();
  await expect(nav).toBeHidden();
  const menuButton=header.locator('#lab-menu');
  await menuButton.click();
  await expect(nav).toBeVisible();
  await expect(menuButton).toHaveAttribute('aria-expanded','true');
  await menuButton.click();
  await expect(nav).toBeHidden();
  await expect(menuButton).toHaveAttribute('aria-expanded','false');
});

test('navigation accessibility labels follow Arabic, French and English language changes',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.setViewportSize({width:390,height:844});
  await page.goto('/index.html');
  const menuButton=page.locator('.mobile-menu-btn');
  const nav=page.locator('#primary-navigation');
  await expect(nav).toHaveAttribute('aria-label','التنقل الرئيسي');
  await expect(menuButton).toHaveAttribute('aria-label','فتح القائمة الرئيسية');
  await menuButton.click();
  await expect(menuButton).toHaveAttribute('aria-label','إغلاق القائمة الرئيسية');
  await page.locator('.lang-switcher').click();
  await expect(nav.locator('[aria-controls="nav-student-learning-menu"]')).toHaveText('Élève et apprentissage scolaire');
  await expect(page.locator('.header-quick-access')).toHaveAttribute('aria-label','Accès rapide');
  await expect(nav).toHaveAttribute('aria-label','Navigation principale');
  await expect(menuButton).toHaveAttribute('aria-label','Ouvrir le menu principal');
  await menuButton.click();
  await expect(menuButton).toHaveAttribute('aria-label','Fermer le menu principal');
  await page.locator('.lang-switcher').click();
  await expect(nav.locator('[aria-controls="nav-student-learning-menu"]')).toHaveText('Student & School Learning');
  await expect(page.locator('.header-quick-access')).toHaveAttribute('aria-label','Quick access');
  await expect(nav).toHaveAttribute('aria-label','Main navigation');
  await expect(menuButton).toHaveAttribute('aria-label','Open main menu');
  await menuButton.click();
  await expect(menuButton).toHaveAttribute('aria-label','Close main menu');
  await page.locator('.lang-switcher').click();
  await expect(nav.locator('[aria-controls="nav-student-learning-menu"]')).toHaveText('التلميذ والتعلم المدرسي');
  await expect(page.locator('.header-quick-access')).toHaveAttribute('aria-label','وصول سريع');
  await expect(nav).toHaveAttribute('aria-label','التنقل الرئيسي');
  await expect(menuButton).toHaveAttribute('aria-label','فتح القائمة الرئيسية');
});

test('dark-mode mobile navigation keeps an opaque readable menu surface',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.addInitScript(()=>localStorage.setItem('gosvt-theme','dark'));
  await page.setViewportSize({width:390,height:844});
  await page.goto('/index.html');
  await expect(page.locator('html')).toHaveClass(/gs-dark/);
  const menuButton=page.locator('.mobile-menu-btn');
  const nav=page.locator('#primary-navigation');
  await menuButton.click();
  await expect(nav).toBeVisible();
  const background=await nav.evaluate(element=>getComputedStyle(element).backgroundColor);
  expect(background,'dark-mode mobile menu must not be transparent').not.toBe('rgba(0, 0, 0, 0)');
});

test('header remains within the viewport at common responsive breakpoints',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  for(const width of [320,360,390,768,769,1024,1280]){
    await page.setViewportSize({width,height:900});
    await page.goto('/index.html');
    const dimensions=await page.locator('.header').evaluate(header=>({client:header.clientWidth,scroll:header.scrollWidth}));
    expect(dimensions.scroll,'header overflows at '+width+'px').toBeLessThanOrEqual(dimensions.client+1);
  }
});

test('Escape after resizing an open mobile menu restores focus to a visible desktop control',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.setViewportSize({width:390,height:844});
  await page.goto('/index.html');
  const menuButton=page.locator('.mobile-menu-btn');
  const nav=page.locator('#primary-navigation');
  await menuButton.click();
  await expect(nav).toBeVisible();
  await page.setViewportSize({width:1280,height:900});
  await expect(menuButton).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(nav).toBeVisible();
  await expect(nav).not.toHaveClass(/active/);
  await expect(nav.locator('a[href="#accueil"]')).toBeFocused();
});

test('Escape restores focus to the submenu trigger on desktop',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/index.html');
  const teachers=page.locator('[aria-controls="nav-teacher-development-menu"]');
  await teachers.click();
  await expect(teachers).toHaveAttribute('aria-expanded','true');
  await page.keyboard.press('Escape');
  await expect(teachers).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('#nav-teacher-development-menu')).toBeHidden();
  await expect(teachers).toBeFocused();
  await expect(page.locator('.mobile-menu-btn')).toBeHidden();
});


test('teacher community has a labelled workspace navigation and keyboard skip link',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/teacher-community.html');
  const skip=page.locator('.a11y-skip-link');
  const nav=page.getByRole('navigation',{name:'التنقل داخل مجتمع الأساتذة'});
  const main=page.locator('#tc-main-content');
  await expect(skip).toHaveAttribute('href','#tc-main-content');
  await expect(nav).toBeVisible();
  await expect(main).toHaveAttribute('tabindex','-1');
  await skip.focus();
  await expect(skip).toBeFocused();
  await skip.click();
  await expect(page).toHaveURL(/#tc-main-content$/);
  await expect(main).toBeFocused();
});

test('education update detail exposes keyboard skip navigation and keeps footer outside main',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.goto('/education-update.html');
  const skip=page.locator('.skip-content');
  const main=page.locator('#main-content');
  await expect(skip).toHaveAttribute('href','#main-content');
  await expect(main).toHaveAttribute('tabindex','-1');
  await expect(page.locator('main footer')).toHaveCount(0);
  await expect(page.locator('body > footer')).toHaveCount(1);
  await skip.focus();
  await skip.click();
  await expect(page).toHaveURL(/#main-content$/);
  await expect(main).toBeFocused();
});

test('independent school and management workspaces expose keyboard skip navigation',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  const workspaces=[
    ['/parent-portal.html','parent-main-content'],
    ['/platform-management.html','pm-main-content'],
    ['/platform-messages.html','messages-main-content'],
    ['/school-direction.html','direction-main-content'],
    ['/school-finance.html','finance-main-content'],
    ['/school-guardian.html','guardian-main-content'],
    ['/school-invite.html?token='+('a'.repeat(64)),'invite-main-content'],
    ['/virtual-school.html','portals']
  ];
  for(const [path,id] of workspaces){
    const response=await page.goto(path);
    expect(response, path+' should return a document response').not.toBeNull();
    expect(response.status(), path+' document response status').toBe(200);
    const requestedUrl=new URL(path,'http://127.0.0.1:8765');
    const currentUrl=new URL(page.url());
    expect(currentUrl.pathname, path+' should remain on the requested document').toBe(requestedUrl.pathname);
    if(requestedUrl.pathname==='/school-invite.html'){
      expect(currentUrl.searchParams.get('token'),'invitation token must remain available to the invitation page').toBe('a'.repeat(64));
    }
    const documentHtml=await response.text();
    expect(documentHtml, path+' HTML response should contain skip-link markup').toContain('class="a11y-skip-link"');
    const domState=await page.evaluate(()=>({
      href:location.href,
      title:document.title,
      skipCount:document.querySelectorAll('.a11y-skip-link').length,
      bodyStart:document.body?.innerHTML.slice(0,500)||''
    }));
    expect(domState.skipCount, path+' parsed DOM should retain the skip link: '+JSON.stringify(domState)).toBe(1);
    if(path==='/school-guardian.html'){
      expect(domState.title).toBe('فضاء ولي الأمر | GO SVT Maroc');
      await expect(page.locator('nav.sg-tabs')).toHaveAttribute('aria-label','أقسام فضاء ولي الأمر');
    }
    const skip=page.locator('.a11y-skip-link');
    const main=page.locator('#'+id);
    await expect(skip, path+' should expose a keyboard skip link').toHaveAttribute('href','#'+id);
    await expect(main, path+' should expose a focusable main landmark').toHaveAttribute('tabindex','-1');
    await skip.focus();
    await expect(skip).toBeFocused();
    await skip.click();
    await expect(page).toHaveURL(new RegExp('#'+id+'$'));
    await expect(main).toBeFocused();
  }
});

test('molecular biology laboratory keeps its own header and exposes keyboard skip navigation',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  const response=await page.goto('/student-molecular-lab.html');
  expect(response?.status()).toBe(200);
  const header=page.locator('.ml-header');
  const skip=page.locator('.a11y-skip-link');
  const main=page.locator('#ml-main-content');
  await expect(header).toBeVisible();
  await expect(skip).toHaveAttribute('href','#ml-main-content');
  await expect(main).toHaveAttribute('tabindex','-1');
  await skip.focus();
  await expect(skip).toBeFocused();
  await skip.click();
  await expect(page).toHaveURL(/#ml-main-content$/);
  await expect(main).toBeFocused();
});

test('public teacher library labels its navigation and supports keyboard skip focus',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  const response=await page.goto('/teacher-public-library.html');
  expect(response?.status()).toBe(200);
  const skip=page.locator('.a11y-skip-link');
  const nav=page.getByRole('navigation',{name:'التنقل في مكتبة الأساتذة'});
  const main=page.locator('#main-content');
  await expect(nav).toBeVisible();
  await expect(skip).toHaveAttribute('href','#main-content');
  await expect(main).toHaveAttribute('tabindex','-1');
  await skip.focus();
  await skip.click();
  await expect(page).toHaveURL(/#main-content$/);
  await expect(main).toBeFocused();
});

test('lesson reader provides a focusable main landmark beneath its reading toolbar',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  const response=await page.goto('/lesson-reader.html');
  expect(response?.status()).toBe(200);
  const skip=page.locator('.a11y-skip-link');
  const main=page.locator('#lesson-main-content');
  await expect(page.locator('header.top')).toBeVisible();
  await expect(skip).toHaveAttribute('href','#lesson-main-content');
  await expect(main).toHaveAttribute('tabindex','-1');
  await expect(main.locator('#lesson-status')).toBeVisible();
  await skip.focus();
  await skip.click();
  await expect(page).toHaveURL(/#lesson-main-content$/);
  await expect(main).toBeFocused();
});

test('platform hub skip link moves focus beyond the standalone header',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  const response=await page.goto('/platform.html');
  expect(response?.status()).toBe(200);
  const skip=page.locator('.skip');
  const main=page.locator('#main');
  await expect(page.locator('header.topbar')).toBeVisible();
  await expect(skip).toHaveAttribute('href','#main');
  await expect(main).toHaveAttribute('tabindex','-1');
  await skip.focus();
  await skip.click();
  await expect(page).toHaveURL(/#main$/);
  await expect(main).toBeFocused();
});


test('laboratory mobile navigation closes on Escape and outside clicks with synchronized focus',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.setViewportSize({width:390,height:844});
  await page.goto('/laboratory.html');
  const header=page.locator('.gs-lab-page .header');
  const menuButton=header.locator('#lab-menu');
  const nav=header.locator('#lab-primary-navigation');

  await menuButton.click();
  await expect(nav).toBeVisible();
  await expect(menuButton).toHaveAttribute('aria-expanded','true');
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  await expect(menuButton).toHaveAttribute('aria-expanded','false');
  await expect(menuButton).toBeFocused();

  await menuButton.click();
  await expect(nav).toBeVisible();
  await page.locator('.gs-lab-page').click({position:{x:12,y:600}});
  await expect(nav).toBeHidden();
  await expect(menuButton).toHaveAttribute('aria-expanded','false');

  await menuButton.click();
  await expect(nav).toBeVisible();
  const firstLink=nav.locator('a[href]').first();
  // Keep this document mounted while checking the delegated close handler;
  // the real navigation destination may not contain the laboratory header.
  await firstLink.evaluate(link=>link.addEventListener('click',event=>event.preventDefault(),{once:true,capture:true}));
  await firstLink.click();
  await expect(nav).toBeHidden();
  await expect(menuButton).toHaveAttribute('aria-expanded','false');
});

test('phase 2 visual review captures desktop and mobile navigation states',async({page})=>{
  const fs=require('node:fs');
  fs.mkdirSync('test-results/browser/phase-2-visual-review',{recursive:true});
  const heroImageUrl='https://images.unsplash.com/photo-1576086213369-97a306d36557?auto=format&fit=crop&w=1200&q=88';
  const heroImageFixture='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#123d32"/><stop offset="1" stop-color="#6f9b75"/></linearGradient><radialGradient id="lens"><stop stop-color="#d8f0e2"/><stop offset=".55" stop-color="#4c8a78"/><stop offset="1" stop-color="#183f39"/></radialGradient></defs><rect width="1200" height="800" fill="url(#bg)"/><g fill="none" stroke="#e8d19a" stroke-width="24" stroke-linecap="round" stroke-linejoin="round" opacity=".92"><path d="M515 170l190 190-95 95-190-190z"/><path d="M610 455l-90 170h300"/><path d="M430 625h490"/></g><circle cx="690" cy="330" r="92" fill="url(#lens)" stroke="#e8d19a" stroke-width="18"/><circle cx="690" cy="330" r="35" fill="#d8f0e2" opacity=".7"/><g fill="#d8f0e2" opacity=".55"><circle cx="190" cy="160" r="10"/><circle cx="1010" cy="190" r="16"/><circle cx="960" cy="610" r="12"/><circle cx="240" cy="610" r="18"/></g></svg>';
  await page.route('**/*',route=>{
    const requestUrl=new URL(route.request().url());
    if(requestUrl.origin==='http://127.0.0.1:8765') return route.continue();
    if(requestUrl.origin==='https://images.unsplash.com' && requestUrl.pathname==='/photo-1576086213369-97a306d36557'){
      return route.fulfill({status:200,contentType:'image/svg+xml',body:heroImageFixture});
    }
    return route.abort();
  });

  await page.setViewportSize({width:1440,height:1000});
  await page.goto('/index.html');
  await expect(page.locator('.header')).toBeVisible();
  await expect(page.locator('#primary-navigation')).toBeVisible();
  const heroImage=page.locator('.gs-hero-photo');
  await expect.poll(()=>heroImage.evaluate(image=>image.complete && image.naturalWidth>0)).toBe(true);
  await page.screenshot({path:'test-results/browser/phase-2-visual-review/header-desktop.png'});

  await page.setViewportSize({width:390,height:844});
  await page.reload();
  await expect.poll(()=>heroImage.evaluate(image=>image.complete && image.naturalWidth>0)).toBe(true);
  const menuButton=page.locator('.mobile-menu-btn');
  await page.screenshot({path:'test-results/browser/phase-2-visual-review/header-mobile-closed.png'});
  await menuButton.click();
  await expect(page.locator('#primary-navigation')).toBeVisible();
  await expect(menuButton).toHaveAttribute('aria-expanded','true');
  await page.screenshot({path:'test-results/browser/phase-2-visual-review/header-mobile-open.png'});
});


test('mobile quick tools do not cover the homepage hero learning actions',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await page.setViewportSize({width:390,height:844});
  await page.goto('/index.html');
  const tools=page.locator('body:has(.gs-hero) .gs-fab-group');
  const actions=page.locator('.gs-hero .hero-buttons');
  const visual=page.locator('.gs-hero .gs-hero-visual');
  await expect(tools).toBeVisible();
  await expect(actions).toBeVisible();
  await expect(visual).toBeVisible();
  const toolsBox=await tools.boundingBox();
  const actionsBox=await actions.boundingBox();
  const visualBox=await visual.boundingBox();
  expect(toolsBox).not.toBeNull();
  expect(actionsBox).not.toBeNull();
  expect(visualBox).not.toBeNull();
  expect(toolsBox.y+toolsBox.height).toBeLessThan(visualBox.y);
  expect(toolsBox.y+toolsBox.height).toBeLessThan(actionsBox.y);
  await page.locator('.mobile-menu-btn').click();
  await expect(tools).toBeHidden();
});

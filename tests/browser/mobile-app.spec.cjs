const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const path=require('node:path');
const installFixture=require('./auth-fixture.cjs');
const root=path.resolve(__dirname,'../..');

async function prepare(page, memberships, role='student', extra={}) {
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://127.0.0.1:8765'){
      if(url.hostname==='cdn.jsdelivr.net'&&url.pathname.includes('supabase-js'))return route.fulfill({contentType:'application/javascript',body:''});
      return route.abort();
    }
    if(url.pathname==='/supabase-config.js')return route.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,'supabase-config.js'),'utf8')});
    return route.continue();
  });
  await page.addInitScript({content:'('+installFixture.toString()+')('+JSON.stringify({memberships,role,...extra})+');'});
}

test('virtual school app opens the role-aware home dashboard and all five app sections on mobile',async({page})=>{
  await prepare(page,[
    {role:'student',status:'active'},
    {role:'teacher',status:'active'},
    {role:'guardian',status:'active'},
    {role:'coordinator',status:'active'},
    {role:'finance_manager',status:'active'}
  ]);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/mobile-app.html');
  await page.locator('#email').fill('student@example.invalid');
  await page.locator('#password').fill('fixture-password');
  await page.locator('#login-button').click();
  await expect(page.locator('#dashboard')).toBeVisible();
  await expect(page.locator('#home-view')).toBeVisible();
  await expect(page.locator('#overview-services')).toHaveText('9');
  await expect(page.locator('#overview-role')).toContainText('تلميذ(ة)');
  await expect(page.locator('#school-view')).toBeHidden();
  await expect(page.locator('#chat-frame')).not.toHaveAttribute('src',/.+/);

  await page.locator('[data-view="chats"]').click();
  await expect(page.locator('#chat-frame')).toHaveAttribute('src',/^\/chat\.html\?embedded=1(?:&|$)/);

  await page.locator('[data-view="school"]').click();
  const tiles=page.locator('#tiles');
  await expect(tiles.getByText('فضاء التلميذ')).toBeVisible();
  await expect(tiles.getByText('فضاء الأستاذ')).toBeVisible();
  await expect(tiles.getByText('فضاء ولي الأمر')).toBeVisible();
  await expect(tiles.locator('a').filter({hasText:'فضاء ولي الأمر'})).toHaveAttribute('href','/school-guardian.html');
  await expect(tiles.getByText('إدارة المؤسسة')).toBeVisible();
  const schoolAdminTile=tiles.locator('a.tile').filter({hasText:'إدارة المؤسسة'});
  await expect(schoolAdminTile).toHaveAttribute('href','/school-direction.html');
  await expect(schoolAdminTile).not.toHaveAttribute('aria-disabled','true');
  await expect(tiles.getByText('المراسلات المدرسية')).toBeVisible();
  await expect(tiles.locator('a.tile').filter({hasText:'المراسلات المدرسية'})).toHaveAttribute('href','/chat.html?v=20261224-chat-large-files-v2');

  await page.locator('[data-view="notifications"]').click();
  await expect(page.locator('#notifications-view')).toBeVisible();
  await expect(page.locator('#notification-list')).toContainText('لا توجد تنبيهات جديدة');

  await page.locator('[data-view="account"]').click();
  await expect(page.locator('#account-view')).toBeVisible();
  await expect(page.locator('#logout')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});

test('virtual school app keeps unrelated finance membership out of student and teacher role tiles',async({page})=>{
  await prepare(page,[{role:'finance_manager',status:'active'}]);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/mobile-app.html');
  await page.locator('#email').fill('student@example.invalid');
  await page.locator('#password').fill('fixture-password');
  await page.locator('#login-button').click();
  await expect(page.locator('#dashboard')).toBeVisible();
  await page.locator('[data-view="school"]').click();
  await expect(page.locator('#tiles')).not.toContainText('إدارة المؤسسة');
  await expect(page.locator('#tiles')).not.toContainText('فضاء التلميذ');
  await expect(page.locator('#tiles')).not.toContainText('فضاء الأستاذ');
  await expect(page.locator('#tiles')).not.toContainText('فضاء ولي الأمر');
});


test('workspace shell stays focused on sign-in and exposes useful search feedback after login',async({page})=>{
  await prepare(page,[{role:'student',status:'active'}]);
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/mobile-app.html');
  await expect(page.locator('#premium-sidebar')).toBeHidden();
  await expect(page.locator('#premium-toolbar')).toBeVisible();
  await expect(page.locator('#workspace-language')).toBeVisible();
  await expect(page.locator('#premium-toolbar .search-wrap')).toBeHidden();
  await expect(page.locator('#premium-toolbar .tool-user')).toBeHidden();
  await page.locator('#email').fill('student@example.invalid');
  await page.locator('#password').fill('fixture-password');
  await page.locator('#login-button').click();
  await expect(page.locator('#dashboard')).toBeVisible();
  await expect(page.locator('#premium-sidebar')).toBeVisible();
  await expect(page.locator('#premium-toolbar .tool-user')).toContainText('Fixture Student');
  await page.locator('#workspace-search').fill('خدمة غير موجودة');
  await expect(page.locator('#school-view')).toBeVisible();
  await expect(page.locator('#workspace-search-status')).toContainText('لا توجد خدمة مطابقة');
  await page.locator('#workspace-search').press('Escape');
  await expect(page.locator('#workspace-search-status')).toBeHidden();
  await expect(page.locator('#tiles .tile:not([hidden])').first()).toBeVisible();
});

test('delegated platform manager opens the audited school class workspace',async({page})=>{
  const workspace={
    school:{id:'school-a',name:'School A',slug:'school-a',status:'active',timezone:'Africa/Casablanca'},
    counts:{members:2,students:1,teachers:1,classes:1},
    current_year:{id:'year-a',name:'2026/2027',starts_on:'2026-09-01',ends_on:'2027-06-30'},
    years:[{id:'year-a',name:'2026/2027',starts_on:'2026-09-01',ends_on:'2027-06-30',status:'current'}],
    departments:[],
    classes:[{id:'class-a',name:'2BAC SVT',code:'2SVT',study_level:'2BAC',study_track:'2BACSVT',status:'active',academic_year_id:'year-a',capacity:30}],
    students:[{user_id:'student-a',display_name:'Fixture Student'}],
    teachers:[{user_id:'teacher-a',display_name:'Fixture Teacher'}],
    subjects:[{id:'subject-a',name:'SVT'}],
    assignments:[],
    enrollments:[]
  };
  await prepare(page,[],'teacher',{
    signedIn:true,
    platformPermissions:['schools.read','schools.manage'],
    schools:[{school_id:'school-a',school_name:'School A',school_slug:'school-a',school_status:'active'}],
    workspace
  });
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/school-admin.html');
  await expect(page.locator('#workspace')).toBeVisible();
  await expect(page.locator('#school-name')).toHaveText('School A');
  await expect(page.locator('#class-operations-forms')).toBeVisible();
  await expect(page.locator('#directory-denied')).toBeVisible();
  await expect(page.locator('#invitation-denied')).toBeVisible();
  await expect(page.locator('#create-class-form button[type="submit"]')).toBeEnabled();
});

test('school direction workspace admits active school managers without opening platform admin',async({page})=>{
  await prepare(page,[{role:'school_owner',status:'active'}]);
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/school-direction.html');
  await page.locator('#direction-email').fill('manager@example.invalid');
  await page.locator('#direction-password').fill('fixture-password');
  await page.locator('#direction-login-form button[type="submit"]').click();
  await expect(page.locator('#direction-dashboard')).toBeVisible();
  await expect(page.locator('#virtual-school-admin-panel')).toBeVisible();
  await expect(page.locator('#direction-signout')).toBeVisible();
  await expect(page.locator('#admin-dashboard')).toHaveCount(0);
});

test('school direction workspace denies accounts without an active management membership',async({page})=>{
  await prepare(page,[]);
  await page.goto('/school-direction.html');
  await page.locator('#direction-email').fill('student@example.invalid');
  await page.locator('#direction-password').fill('fixture-password');
  await page.locator('#direction-login-form button[type="submit"]').click();
  await expect(page.locator('#direction-dashboard')).toBeHidden();
  await expect(page.locator('#direction-login-error')).toContainText('غير مخوّل');
});

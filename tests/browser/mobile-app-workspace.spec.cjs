const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');

async function prepareGuestWorkspace(page){
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://127.0.0.1:8765'){
   if(url.hostname==='cdn.jsdelivr.net'&&url.pathname.includes('supabase-js'))return route.fulfill({contentType:'application/javascript',body:''});
   return route.abort();
  }
  if(url.pathname==='/supabase-config.js')return route.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,'supabase-config.js'),'utf8')});
  return route.continue();
 });
 await page.addInitScript(()=>{
  window.GoSVTRuntimeConfig={supabaseUrl:'https://fixture.invalid',supabasePublishableKey:'fixture-public-key'};
  window.supabase={createClient:()=>({
   auth:{
    getSession:async()=>({data:{session:null},error:null}),
    onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
    signOut:async()=>({error:null})
   },
   removeChannel:async()=> 'ok'
  })};
 });
}

test('workspace keeps one language selector and translates the sign-in interface without duplicating controls',async({page})=>{
 await prepareGuestWorkspace(page);
 await page.setViewportSize({width:1280,height:900});
 await page.goto('/mobile-app.html');
 await expect(page.locator('#login')).toBeVisible();
 await expect(page.locator('#dashboard')).toBeHidden();
 await expect(page.locator('#workspace-language')).toHaveCount(1);
 await page.locator('#workspace-language').selectOption('fr');
 await expect(page.locator('html')).toHaveAttribute('lang','fr');
 await expect(page.locator('#login-button')).toHaveText('Accéder à la plateforme');
 await expect(page.locator('#workspace-language')).toHaveCount(1);
 await page.locator('#workspace-language').selectOption('en');
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page.locator('#login-button')).toHaveText('Open platform');
 await page.locator('#workspace-language').selectOption('ar');
 await expect(page.locator('html')).toHaveAttribute('lang','ar');
 await expect(page.locator('#login-button')).toHaveText('الدخول إلى التطبيق');
});

test('workspace language switch uses the shared translator for workspace-only labels',async({page})=>{
 await prepareGuestWorkspace(page);
 await page.setViewportSize({width:1280,height:900});
 await page.goto('/mobile-app.html');
 await expect(page.locator('#workspace-language')).toHaveCount(1);
 await page.locator('#workspace-language').selectOption('en');
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page.locator('#login-button')).toHaveText('Open platform');
 await expect(page.locator('.side-foot')).toContainText('Together for a connected, successful school');
 await expect(page.locator('.side-foot')).toContainText('Education platform');
 await page.locator('#workspace-language').selectOption('fr');
 await expect(page.locator('.side-foot')).toContainText('Ensemble pour une école connectée et performante');
 await page.locator('#workspace-language').selectOption('ar');
 await expect(page.locator('#login-button')).toHaveText('الدخول إلى التطبيق');
 await expect(page.locator('.side-foot')).toContainText('معاً من أجل مدرسة متصلة وناجحة');
});

test('guest workspace does not expose authenticated sidebar navigation',async({page})=>{
 await prepareGuestWorkspace(page);
 await page.setViewportSize({width:390,height:844});
 await page.goto('/mobile-app.html');
 await expect(page.locator('#login')).toBeVisible();
 await expect(page.locator('#premium-sidebar')).toBeAttached();
 await expect(page.locator('#premium-sidebar')).toBeHidden();
 await expect(page.locator('.app-nav')).toBeHidden();
});

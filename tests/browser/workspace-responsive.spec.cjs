const {test,expect}=require('@playwright/test');

test('student, teacher and school administration workspaces stay within common phone, tablet and desktop widths',async({page})=>{
  const routes=[
    {url:'/school-student.html',main:'.ss-main',layout:'.ss-layout'},
    {url:'/teacher-school.html',main:'.ts-main',layout:'.ts-layout'},
    {url:'/school-admin.html',main:'.wrap',layout:null}
  ];
  const widths=[360,390,768,1024,1440];
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://127.0.0.1:8765')return route.abort();
    return route.continue();
  });
  for(const route of routes){
    for(const width of widths){
      await page.setViewportSize({width,height:900});
      await page.goto(route.url,{waitUntil:'domcontentloaded'});
      const metrics=await page.evaluate(({mainSelector,layoutSelector})=>{
        const main=document.querySelector(mainSelector);
        const layout=layoutSelector?document.querySelector(layoutSelector):null;
        const rect=main?.getBoundingClientRect();
        const template=layout?getComputedStyle(layout).gridTemplateColumns:null;
        // CSS grid tracks may contain spaces inside functions such as minmax(0px, 1fr).
        // Count only separators at the top level, not spaces inside function arguments.
        let columnCount=0,depth=0,insideQuote='';
        if(template){
          let hasTrack=false;
          for(let i=0;i<template.length;i++){
            const char=template[i];
            if(insideQuote){if(char===insideQuote&&template[i-1]!=='\\\\')insideQuote='';continue;}
            if(char==='"'||char==="\\'"){insideQuote=char;continue;}
            if(char==='('){depth++;hasTrack=true;continue;}
            if(char===')'){depth=Math.max(0,depth-1);continue;}
            if(/\\s/.test(char)&&depth===0){if(hasTrack){columnCount++;hasTrack=false;}continue;}
            hasTrack=true;
          }
          if(hasTrack)columnCount++;
        }
        return {
          documentWidth:document.documentElement.scrollWidth,
          mainWidth:rect?.width??0,
          mainLeft:rect?.left??0,
          mainRight:rect?.right??0,
          columnCount
        };
      },{mainSelector:route.main,layoutSelector:route.layout});
      expect(metrics.mainWidth,route.url+' main should be rendered').toBeGreaterThan(0);
      expect(metrics.mainLeft,route.url+' should not overflow left').toBeGreaterThanOrEqual(-1);
      expect(metrics.mainRight,route.url+' should not overflow right').toBeLessThanOrEqual(width+1);
      expect(metrics.documentWidth,route.url+' should not create horizontal page overflow').toBeLessThanOrEqual(width+1);
      if(route.layout){
        if(width<=900)expect(metrics.columnCount,route.url+' should use a single-column layout on phone/tablet').toBe(1);
        else expect(metrics.columnCount,route.url+' should retain a sidebar and content column on desktop').toBe(2);
      }
    }
  }
});

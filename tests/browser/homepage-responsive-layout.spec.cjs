const {test,expect}=require('@playwright/test');

test('homepage hero and feature cards remain responsive without clipping key actions',async({page})=>{
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());

  const viewports=[
    {width:360,height:800,heroColumns:1,featureColumns:1},
    {width:768,height:900,heroColumns:1,featureColumns:2},
    {width:1280,height:900,heroColumns:2,featureColumns:4}
  ];

  await page.goto('/index.html');

  for(const viewport of viewports){
    await page.setViewportSize({width:viewport.width,height:viewport.height});
    await page.evaluate(()=>document.fonts.ready.then(()=>true));

    const layout=await page.evaluate(()=>{
      const countColumns=element=>getComputedStyle(element).gridTemplateColumns.trim().split(' ').filter(Boolean).length;
      const hero=document.querySelector('.gs-hero');
      const heroGrid=document.querySelector('.gs-hero-inner');
      const featureGrid=document.querySelector('.features .feature-grid');
      const actions=[...document.querySelectorAll('.gs-hero .hero-buttons a')];
      const cards=[...document.querySelectorAll('.features .feature-card')];
      const withinViewport=element=>{
        const rect=element.getBoundingClientRect();
        return rect.left>=-1 && rect.right<=window.innerWidth+1;
      };
      return {
        heroColumns:countColumns(heroGrid),
        featureColumns:countColumns(featureGrid),
        heroWithinViewport:withinViewport(hero),
        actionsWithinViewport:actions.every(withinViewport),
        cardsWithinViewport:cards.every(withinViewport),
        actionCount:actions.length,
        featureCardCount:cards.length
      };
    });

    expect(layout.heroColumns, `hero columns at ${viewport.width}px`).toBe(viewport.heroColumns);
    expect(layout.featureColumns, `feature columns at ${viewport.width}px`).toBe(viewport.featureColumns);
    expect(layout.heroWithinViewport, `hero bounds at ${viewport.width}px`).toBe(true);
    expect(layout.actionsWithinViewport, `primary actions at ${viewport.width}px`).toBe(true);
    expect(layout.cardsWithinViewport, `feature cards at ${viewport.width}px`).toBe(true);
    expect(layout.actionCount).toBe(2);
    expect(layout.featureCardCount).toBe(4);
  }
});

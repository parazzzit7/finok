import {expect, type Locator, type Page} from "@playwright/test";

export async function expectNoPageOverflow(page:Page){
  const size=await page.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth}));
  expect(size.scrollWidth).toBeLessThanOrEqual(size.clientWidth);
}

export async function expectSheetLayout(page:Page,sheet:Locator){
  const metrics=await sheet.evaluate(node=>{
    const body=node.querySelector<HTMLElement>("[data-overlay-scroll-body]");
    const footer=node.querySelector<HTMLElement>(".sheet-footer");
    const verticalScrollers=[...node.querySelectorAll<HTMLElement>("*:not(textarea):not(input):not(select)")].filter(element=>{const style=getComputedStyle(element);return /(auto|scroll)/.test(style.overflowY)&&element.scrollHeight>element.clientHeight+1});
    return {sheetScrollWidth:node.scrollWidth,sheetClientWidth:node.clientWidth,bodyScrollWidth:body?.scrollWidth??0,bodyClientWidth:body?.clientWidth??0,verticalScrollers:verticalScrollers.map(element=>element.className),footer:footer?.getBoundingClientRect().toJSON()??null};
  });
  expect(metrics.sheetScrollWidth).toBeLessThanOrEqual(metrics.sheetClientWidth);
  expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(metrics.bodyClientWidth);
  expect(metrics.verticalScrollers.length).toBeLessThanOrEqual(1);
  if(metrics.verticalScrollers.length)expect(metrics.verticalScrollers[0]).toContain("sheet-body");
  if(metrics.footer){
    const viewport=page.viewportSize()!;
    expect(metrics.footer.x).toBeGreaterThanOrEqual(-1);
    expect(metrics.footer.x+metrics.footer.width).toBeLessThanOrEqual(viewport.width+1);
    await expect.poll(async()=>{const box=await sheet.locator(".sheet-footer").boundingBox();return (box?.y??Infinity)+(box?.height??0)}).toBeLessThanOrEqual(viewport.height+1);
  }
}

export async function expectClickable(locator:Locator,page:Page){
  const box=await locator.boundingBox();expect(box).not.toBeNull();
  const hit=await page.evaluate(({x,y})=>Boolean(document.elementFromPoint(x,y)?.closest("button,a,input,select,textarea")),{x:box!.x+box!.width/2,y:box!.y+box!.height/2});
  expect(hit).toBe(true);
}

export async function expectFieldVisible(field:Locator,body:Locator){
  await expect(field).toBeVisible();
  await expect.poll(async()=>{const target=await field.boundingBox(),container=await body.boundingBox();if(!target||!container)return 0;return Math.max(0,Math.min(target.y+target.height,container.y+container.height)-Math.max(target.y,container.y))}).toBeGreaterThan(0);
}

export async function expectOverlayReleased(page:Page,scrollY:number){
  await expect(page.locator("[data-scroll-lock-overlay]")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-scroll-locked");
  await expect(page.locator(".content")).not.toHaveAttribute("inert","");
  await expect(page.locator(".sidebar")).not.toHaveAttribute("inert","");
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBe(scrollY);
  await expectNoPageOverflow(page);
}

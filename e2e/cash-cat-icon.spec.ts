import {expect, test, type Page} from "@playwright/test";

const supportedProjects=new Set(["iphone-390","iphone-393","desktop-1440"]);

async function ready(page:Page){
  await page.goto("/");
  const onboarding=page.getByRole("heading",{name:"Начните со своих денег"});
  if(await onboarding.isVisible().catch(()=>false))await page.getByRole("button",{name:/Посмотреть демо/}).click();
  await expect(page.getByRole("heading",{name:"Сегодня",exact:true})).toBeVisible();
}

test("Настройки используют стандартную gear-иконку без сдвигов",async({page},testInfo)=>{
  test.skip(!supportedProjects.has(testInfo.project.name),"Целевые viewport Настроек");
  await ready(page);
  const nav=page.locator(testInfo.project.name.startsWith("iphone-")?".mobile-nav":".desktop-nav");
  const settings=nav.getByRole("button",{name:"Настройки",exact:true});
  const gear=settings.locator("svg");

  for(const colorScheme of ["light","dark"] as const){
    await page.emulateMedia({colorScheme});
    await expect(gear).toHaveAttribute("viewBox","0 0 24 24");
    await expect(gear).toHaveAttribute("stroke","currentColor");
    const before=await gear.boundingBox();const target=await settings.boundingBox();
    expect(before).not.toBeNull();expect(target).not.toBeNull();expect(target!.width).toBeGreaterThanOrEqual(44);expect(target!.height).toBeGreaterThanOrEqual(44);
    await settings.click();await expect(page.getByRole("heading",{name:"Настройки",exact:true}).first()).toBeVisible();await expect(settings).toHaveClass(/active/);
    const after=await gear.boundingBox();expect(after).toEqual(before);
    await page.locator(".settings-section-list").getByRole("button",{name:/^Помощник/}).click();await expect(page.getByRole("heading",{name:"Помощник",exact:true})).toBeVisible();
    expect(await page.locator(".assistant-screen .cash-cat-icon").count()).toBe(0);
    const widths=await page.evaluate(()=>({document:[document.documentElement.scrollWidth,document.documentElement.clientWidth],screen:[document.querySelector<HTMLElement>(".assistant-screen")!.scrollWidth,document.querySelector<HTMLElement>(".assistant-screen")!.clientWidth]}));
    expect(widths.document[0]).toBe(widths.document[1]);expect(widths.screen[0]).toBe(widths.screen[1]);
    await page.getByRole("button",{name:/Назад/}).first().click();
  }
});

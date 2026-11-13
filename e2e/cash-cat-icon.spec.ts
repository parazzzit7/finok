import {expect, test, type Page} from "@playwright/test";
import {expectNoPageOverflow} from "./mobileAssertions";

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
    await expectNoPageOverflow(page);
    const layout = await page.locator(".assistant-screen").evaluate(screen => ({
      availableWidth: document.documentElement.clientWidth,
      left: screen.getBoundingClientRect().left,
      right: screen.getBoundingClientRect().right,
      scrollWidth: screen.scrollWidth,
      clientWidth: screen.clientWidth
    }));
    expect(layout.left).toBeGreaterThanOrEqual(0);
    expect(layout.right).toBeLessThanOrEqual(layout.availableWidth);
    expect(layout.scrollWidth).toBe(layout.clientWidth);
    await page.getByRole("button",{name:/Назад/}).first().click();
  }
});

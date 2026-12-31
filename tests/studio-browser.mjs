// Run with the production site on port 3000. Install Playwright externally or supply
// STUDIO_PLAYWRIGHT (module URL) and STUDIO_BROWSER (executable). Writes only local evidence.
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";

const {chromium}=await import(process.env.STUDIO_PLAYWRIGHT || "playwright");
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER,headless:true});
const root=".millicent-data/phase7-7/";
await mkdir(root,{recursive:true});
const page=await browser.newPage({baseURL:"http://127.0.0.1:3000",viewport:{width:1400,height:840}});
page.setDefaultTimeout(18000);
const errors=[],results=[];
page.on("pageerror",e=>errors.push(e.message.slice(0,120)));
const pass=s=>{results.push(s);console.log("PASS",s)};
const button=name=>page.getByRole("button",{name,exact:true});
const notice=page.locator(".studio-notice");
const selected=page.locator(".studio-grid button[aria-pressed=true]");
const layers=page.locator('img[data-avatar-layer]:is([data-avatar-layer=Tops],[data-avatar-layer=Bottoms],[data-avatar-layer=Dresses],[data-avatar-layer=Outerwear])');
const shot=async name=>page.screenshot({path:root+name+".png"});
const idle=()=>page.locator('.outfit-tools[aria-busy=false]').waitFor();
const bytes=()=>layers.evaluateAll(els=>els.map(e=>[e.dataset.avatarLayer,e.getAttribute("src")]));
const ids=look=>look.layers.map(l=>l.id);
const role=(look,slot)=>look.layers.find(l=>l.role===slot)?.id;
const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("millicent-studio-outfits-v1")||"[]"));
async function displayed(look){
  await idle();
  await page.waitForFunction(n=>{
    const imgs=[...document.querySelectorAll("img[data-avatar-layer]")].filter(e=>["Tops","Bottoms","Dresses","Outerwear"].includes(e.dataset.avatarLayer));
    return imgs.length===n&&imgs.every(e=>e.naturalWidth>0&&e.complete);
  },look.layers.length);
  const byRole=new Map(await bytes());
  assert.equal(await selected.count(),look.layers.length);
  for(const l of look.layers){
    const png=await page.request.get(l.asset);
    assert.equal(png.status(),200);
    assert.ok(byRole.get(l.role)==="data:image/png;base64,"+(await png.body()).toString("base64"),"The doll must use the actual fitted PNG");
  }
}
async function request(click){
  const result=page.waitForResponse(r=>r.url().endsWith("/api/outfits"),{timeout:45000});
  await click();
  const response=await result;
  assert.equal(response.status(),200);
  const {data}=await response.json();
  await idle();
  assert.ok(data.looks.length,data.message);
  await displayed(data.looks[0]);
  return data.looks;
}
async function options({occasion="",aesthetic="",required="",checks=[],temperature=""}={}){
  await page.getByRole("button",{name:/^Options/}).click();
  const dialog=page.locator(".outfit-options");
  for(const [name,value] of Object.entries({occasion,aesthetic,required}))await dialog.locator('[name="'+name+'"]').selectOption(value);
  await dialog.locator("input[name=temperature]").fill(temperature);
  for(const name of ["noSkirts","noDresses","noCrops","noOuterwear","keep"]){
    const field=dialog.locator('[name="'+name+'"]');
    if(await field.count())await field.setChecked(checks.includes(name));
  }
  return request(()=>dialog.getByRole("button",{name:"Generate Outfit"}).click());
}
try{
  await page.goto("http://127.0.0.1:3000/studio");
  const garments=(await (await page.request.get("/api/garments")).json()).data;
  const jeans=garments.find(g=>g.intelligence.subtype?.value==="Jeans");
  assert.equal(garments.length,58);
  assert.ok(jeans);
  const initial=await request(()=>button("Generate Outfit").click());
  assert.ok(initial.length>1&&initial.length<=5);
  await shot("generated");pass("generate and compare all fitted layer bytes");
  await button("Next Outfit").click();await displayed(initial[1]);
  await shot("next");
  await button("Previous Outfit").click();await displayed(initial[0]);
  pass("next and previous");
  const again=await request(()=>button("Regenerate").click());
  assert.ok(again.every(l=>initial.every(x=>x.signature!==l.signature)));
  pass("regenerate with distinct signatures");
  const noSkirts=await options({checks:["noSkirts"]});
  assert.ok(noSkirts.every(l=>ids(l).every(id=>garments.find(g=>g.id===id).intelligence.subtype?.value!=="Skirt")));
  pass("no skirts");
  const noDresses=await options({checks:["noDresses"]});
  assert.ok(noDresses.every(l=>!role(l,"Dresses")));
  pass("no dresses");
  await options({occasion:"college",aesthetic:"minimalist",temperature:"25",checks:["noOuterwear"]});
  await shot("college");pass("college, aesthetic, temperature and no outerwear");
  await options({occasion:"eveningParty"});await shot("party");pass("evening party");
  const anchored=await options({required:jeans.id,checks:["noSkirts","noDresses"]});
  assert.ok(anchored.every(l=>role(l,"Bottoms")===jeans.id));
  await shot("jeans");pass("style saved jeans");
  await button("Millicent’s Advice").click();
  assert.equal(await page.locator("dialog[open] p").textContent(),anchored[0].explanation);
  await button("Close").click();pass("grounded advice");
  const change=value=>request(()=>page.getByLabel("Change a garment").selectOption(value));
  const changed=await change("Tops");
  assert.notEqual(role(anchored[0],"Tops"),role(changed[0],"Tops"));
  for(const key of ["Bottoms","Outerwear"])assert.equal(role(anchored[0],key),role(changed[0],key));
  await shot("replacement");pass("replace only the top");
  assert.equal((await saved()).length,0);
  await button("Save Outfit ♡").or(button("Save Outfit")).first().click();
  assert.equal((await saved()).length,1);pass("save only on explicit click");
  const old=JSON.stringify(await bytes());
  const imageRoute=/\/fitting\?asset=/;
  await page.route(imageRoute,route=>route.abort());
  await button("Regenerate").click();
  await page.getByText(/fitted image couldn’t load/).waitFor();
  assert.ok(JSON.stringify(await bytes())===old);
  await page.unroute(imageRoute);
  pass("failed PNG requests preserve all displayed layers");
  await page.route("**/api/outfits",route=>route.abort());
  await button("Regenerate").click();
  await page.getByText(/reach the outfit service/).waitFor();
  assert.ok(JSON.stringify(await bytes())===old);
  await page.unroute("**/api/outfits");
  pass("failed API request preserves outfit");
  const candidate=garments.findIndex(g=>g.category==="Tops"&&g.id!==role(changed[0],"Tops"));
  await page.locator(".studio-grid button").nth(candidate).click();
  await button("Generate Outfit").waitFor();
  await page.waitForFunction(id=>{
    const image=document.querySelector('img[data-avatar-layer=Tops]');
    return image?.naturalWidth>0 && image.src.includes("/"+id+"/fitting");
  },garments[candidate].id);
  assert.equal(await page.locator(".studio-grid button").nth(candidate).getAttribute("aria-pressed"),"true");
  assert.ok((await bytes()).some(([role,src])=>role==="Bottoms"&&JSON.parse(old).some(([r,s])=>r===role&&s===src)));
  pass("manual edit retains other generated layers");
  await request(()=>button("Generate Outfit").click());
  await button("Reset outfit").click();
  assert.equal(await selected.count(),0);assert.equal(await layers.count(),0);pass("reset generated look");

  let release,finished;
  const gate=new Promise(resolve=>{release=resolve});
  const done=new Promise(resolve=>{finished=resolve});
  await page.route("**/api/outfits",async route=>{
    const response=await route.fetch();
    await gate;
    await route.fulfill({response}).catch(()=>{});
    finished();
  });
  await button("Generate Outfit").click();
  await page.getByText("Generating outfits…").waitFor();
  assert.ok(await button("Generate Outfit").isDisabled());
  await button("Reset outfit").click();
  release();await done;
  await page.unroute("**/api/outfits");
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
  assert.equal(await layers.count(),0);pass("duplicate prevention and stale response after reset");
  const response=page.waitForResponse(r=>r.url().endsWith("/api/garments"));
  await page.reload();
  assert.deepEqual((await (await response).json()).data.map(g=>g.id),garments.map(g=>g.id));
  await page.locator(".studio-grid button").nth(57).waitFor({state:"attached"});
  assert.equal((await saved()).length,1);pass("reload preserves wardrobe and explicitly saved look");

  const outer=garments.find(g=>g.category==="Outerwear");
  await options({required:outer.id,occasion:"outing"});await shot("layered");
  await page.setViewportSize({width:390,height:844});
  await shot("mobile");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  pass("outerwear and narrow viewport");
  await page.setViewportSize({width:1400,height:840});
  await page.getByRole("button",{name:/^Options/}).click();
  await shot("options");
  await button("Cancel").click();
  const kept=await options({checks:["keep"]});
  assert.equal(role(kept[0],"Outerwear"),outer.id);
  const recoat=await change("Outerwear");
  assert.notEqual(role(recoat[0],"Outerwear"),outer.id);
  const base=await change("remove");
  assert.equal(role(base[0],"Outerwear"),undefined);
  for(const slot of ["Tops","Bottoms","Dresses"])assert.equal(role(kept[0],slot),role(base[0],slot));
  pass("preserve base while replacing and removing a coat");

  await button("Reset outfit").click();
  const broken=initial[0].layers[0];
  const expected=initial.find(l=>!ids(l).includes(broken.id));
  assert.ok(expected);
  await page.route("**"+broken.asset,route=>route.abort());
  await button("Generate Outfit").click();
  await page.getByText(/Skipped an unavailable fitted image/).waitFor();
  await displayed(expected);
  await page.unroute("**"+broken.asset);
  pass("skip a broken leading image and apply the best available alternative");

  const profile=JSON.stringify({version:1,preferences:{palette:"neutral"},constraints:{excludedIds:[jeans.id]}});
  await page.evaluate(value=>localStorage.setItem("millicent-style-profile",value),profile);
  const unchanged=JSON.stringify(await bytes());
  await page.getByRole("button",{name:/^Options/}).click();
  await page.locator("select[name=required]").selectOption(jeans.id);
  await page.locator(".outfit-options button[type=submit]").click();
  await idle();
  assert.match(await notice.textContent(),/exclu|conflict|incompatible/i);
  assert.ok(JSON.stringify(await bytes())===unchanged);
  assert.equal(await page.evaluate(()=>localStorage.getItem("millicent-style-profile")),profile);
  pass("persistent preference conflict preserves the visible look and profile");
  assert.deepEqual(errors,[]);
  await writeFile(root+"browser.json",JSON.stringify(results,null,2));
} catch(error) {
  await shot("debug");console.log((await bytes()).map(([r,s])=>[r,s.slice(0,30)]));
  console.error("Notice",await notice.textContent(),errors);
  throw error;
} finally { await browser.close(); }

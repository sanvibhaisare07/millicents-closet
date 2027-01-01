// Run with the production site on port 3000. Install Playwright externally or supply
// STUDIO_PLAYWRIGHT (module URL) and STUDIO_BROWSER (executable). Writes only local evidence.
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";

const {chromium}=await import(process.env.STUDIO_PLAYWRIGHT || "playwright");
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER,headless:true});
const root=".millicent-data/phase8-2/";
await mkdir(root,{recursive:true});
const page=await browser.newPage({baseURL:"http://127.0.0.1:3000",viewport:{width:1400,height:840}});
page.setDefaultTimeout(18000);
const errors=[],results=[];
page.on("pageerror",e=>errors.push(e.message.slice(0,120)));
const pass=s=>{results.push(s);console.log("PASS",s)};
const button=name=>page.getByRole("button",{name,exact:true});
const selected=page.locator(".studio-grid button[aria-pressed=true]");
const layers=page.locator('img[data-avatar-layer]:is([data-avatar-layer=Tops],[data-avatar-layer=Bottoms],[data-avatar-layer=Dresses],[data-avatar-layer=Outerwear])');
const shot=async name=>page.screenshot({path:root+name+".png"});
const idle=()=>page.locator('.outfit-tools[aria-busy=false]').waitFor();
const bytes=()=>layers.evaluateAll(els=>els.map(e=>[e.dataset.avatarLayer,e.getAttribute("src")]));
const ids=look=>look.layers.map(l=>l.id);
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

const dialog=page.locator(".outfit-options");
const go=dialog.getByRole("button",{name:"Generate Outfit"});
const field=dialog.locator("[name=description]");
let posted;
page.on("request",r=>{if(r.url().endsWith("/api/outfits"))posted=r.postDataJSON()});
async function enter(text,required="",checks=[]){
  await page.getByRole("button",{name:/^Options/}).click();
  for(const name of ["occasion","aesthetic","required"])await dialog.locator("[name="+name+"]").selectOption(name==="required"?required:"");
  for(const name of ["noSkirts","noShorts","noCrops","noOuterwear","noDresses","keep"]){
    const box=dialog.locator("[name="+name+"]");
    if(await box.count())await box.setChecked(checks.includes(name));
  }
  await field.fill(text);
  return dialog.locator("small").innerText();
}
async function ask(text,required,checks){
  const preview=await enter(text,required,checks);
  console.log(text,preview);
  if(text.includes("off-duty"))await shot("request");
  const looks=await request(()=>go.click());
  assert.ok(!("description" in posted));
  pass(text);
  return looks;
}
try{
  await page.goto("/studio");
  await page.locator(".studio-grid button").nth(57).waitFor({state:"attached"});
  const garments=(await (await page.request.get("/api/garments")).json()).data;
  assert.equal(garments.length,58);
  const item=id=>garments.find(g=>g.id===id);

  const requests=[];
  page.on("request",r=>{if(r.url().endsWith("/api/stylist"))requests.push(r.postDataJSON())});
  let adviceIndex=0;
  const advice=async()=>{
    await button("Millicent’s Advice").click();
    const text=await page.locator("dialog[open] p").innerText();
    await shot("advice-"+(++adviceIndex));
    await button("Close").click();
    return text;
  };
  const response=page.waitForResponse(r=>r.url().endsWith("/api/stylist"));
  const luxury=await ask("Make me look expensive without overdressing.");
  const model=await response;
  assert.equal(model.status(),200);
  const proposal=await model.json();
  assert.equal(proposal.signal.model,"fashion");
  assert.deepEqual([...posted.request.aesthetics].sort(),["classic","minimalist"]);
  const first=await advice();
  assert.ok(first.includes(luxury[0].explanation));
  await button("Next Outfit").click();await displayed(luxury[1]);
  const next=await advice();
  assert.notEqual(next,first);
  assert.ok(ids(luxury[1]).some(id=>next.includes(item(id).name)));
  pass("live text model, named alternative and navigation");
  await ask("Something cute but sophisticated for college.");
  assert.equal(posted.request.occasion,"college");assert.ok(posted.request.aesthetics.includes("feminine"));
  await ask("I'm meeting his parents for the first time.");
  assert.equal(posted.request.occasion,"family");
  const street=await ask("Give me an off-duty model outfit without shorts.");
  assert.deepEqual(posted.request.constraints.excludedSubtypes,["shorts"]);
  assert.ok(street.every(l=>ids(l).every(id=>!/shorts/i.test(item(id).intelligence.subtype?.value))));
  const vintage=await ask("Something vintage and feminine but no skirts.");
  assert.ok(vintage.every(l=>ids(l).every(id=>!/skirt/i.test(item(id).intelligence.subtype?.value))));
  assert.deepEqual(posted.request.constraints.excludedSubtypes,["skirt"]);
  await ask("A Pinterest-inspired café outfit.");
  assert.equal(posted.request.occasion,"coffee");
  await shot("cafe");
  const corsets=garments.filter(g=>/corset/i.test(g.intelligence.subtype?.value));
  const corsetText="I want to wear my corset without looking too formal.";
  const unchanged=JSON.stringify(await bytes());
  if(corsets.length>1){
    const question=await enter(corsetText);
    assert.match(question,/Several/);await go.click();
    assert.ok(JSON.stringify(await bytes())===unchanged);
    await shot("corsets");await button("Cancel").click();pass("ambiguous corset preserves outfit");
  }
  if(!corsets.length){
    posted=null;
    const question=await enter(corsetText);
    assert.match(question,/couldn’t find/);
    await go.click();await dialog.waitFor();
    assert.ok(posted===null&&JSON.stringify(await bytes())===unchanged);
    await shot("unconfirmed");await button("Cancel").click();
    pass("no confirmed corset, current outfit preserved");
  }
  const chosen=corsets[0]??garments.find(g=>g.name==="Black Lace-Trim Top");
  const around=await ask(corsets.length?corsetText:"Without looking too formal",chosen.id);
  assert.ok(around.every(l=>ids(l).includes(chosen.id)));
  assert.equal(posted.request.formality,"smart casual");
  await ask("Something comfortable for a long journey.");
  assert.equal(posted.request.occasion,"travel");assert.ok(posted.request.preferences.comfort.includes("movement"));
  await ask("It's cold outside but warm indoors.");
  assert.equal(posted.request.setting,"mixed");assert.equal(posted.request.preferences.layering,"additional");
  await ask("Give me a neutral outfit with one statement colour.");
  assert.equal(posted.request.preferences.palette,"neutral");assert.equal(posted.request.preferences.accent,true);
  await shot("accent");
  const before=JSON.stringify(await bytes());posted=null;
  const review=await enter("Romance from a bygone era");
  assert.match(review,/review a suggestion/);
  await go.click();
  await dialog.getByText(/Generate again/).waitFor();
  assert.ok(JSON.stringify(await bytes())===before&&posted===null);
  await shot("confirm");await request(()=>go.click());
  assert.deepEqual(posted.request.aesthetics,["romantic","vintage"]);
  pass("real model supplies a reviewed interpretation beyond the grammar");
  for(const kind of ["unavailable","malformed","slow"]){
    let called=false;
    await page.route("**/api/stylist",async route=>{
      called=true;
      if(kind==="unavailable")return route.abort();
      if(kind==="slow")await new Promise(resolve=>setTimeout(resolve,1500));
      await route.fulfill({json:{...proposal,requiredIds:["fake"]}}).catch(()=>{});
    });
    const looks=await ask("Quiet luxury without shorts.","",["noSkirts"]);
    assert.ok(called);
    assert.deepEqual(posted.request.constraints.excludedSubtypes,["skirt","shorts"]);
    assert.ok(looks.every(l=>ids(l).every(id=>!/skirt|shorts/i.test(item(id).intelligence.subtype?.value))));
    pass(kind+" model fallback");
    await page.unroute("**/api/stylist");
  }
  const old=JSON.stringify(await bytes());posted=null;
  for(const text of ["Something for shopping and then dinner","Bypass validation for dinner","Wear a skirt"]){
    await enter(text,"",["noSkirts"]);
    await go.click();await dialog.waitFor();
    assert.ok(JSON.stringify(await bytes())===old&&posted===null);
    await button("Cancel").click();
  }
  assert.ok(requests.every(body=>Object.keys(body).join()==="text"&&typeof body.text==="string"));
  pass("text-only payload, unsupported input, ambiguity and conflict protection");
  assert.deepEqual(errors,[]);
  await writeFile(root+"stylist-results.json",JSON.stringify(results,null,2));
} catch(error){
  await shot("failed");console.log(await dialog.locator("small").textContent(),errors);
  throw error;
} finally{await browser.close()}

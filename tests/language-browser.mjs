// Run with the production site on port 3000. Install Playwright externally or supply
// STUDIO_PLAYWRIGHT (module URL) and STUDIO_BROWSER (executable). Writes only local evidence.
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";

const {chromium}=await import(process.env.STUDIO_PLAYWRIGHT || "playwright");
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER,headless:true});
const root=".millicent-data/phase8-1/";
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
const role=(look,slot)=>look.layers.find(l=>l.role===slot)?.id;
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
  if(text.startsWith("Vintage"))await shot("request");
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
  const named=name=>garments.find(g=>g.name===name);
  const cute=await ask("Give me something cute for college.");
  assert.equal(posted.request.occasion,"college");
  assert.deepEqual(posted.request.aesthetics,["feminine"]);
  await button("Next Outfit").click();await displayed(cute[1]);
  await button("Previous Outfit").click();await displayed(cute[0]);pass("alternative browsing");
  const vintage=await ask("Vintage outfit with no skirts or shorts.");
  assert.ok(vintage.every(l=>ids(l).every(id=>!/skirt|shorts/i.test(item(id).intelligence.subtype?.value))));
  assert.deepEqual(posted.request.constraints.excludedSubtypes,["skirt","shorts"]);
  await shot("vintage");
  await ask("Something classy for dinner.");
  assert.equal(posted.request.occasion,"dinner");assert.deepEqual(posted.request.aesthetics,["elegant"]);
  const jeans=await ask("Style my blue jeans.");
  assert.ok(jeans.every(l=>role(l,"Bottoms")===named("Grey Jeans").id));
  const edit=await ask("Keep my top and change the trousers.");
  assert.ok(edit.every(l=>role(l,"Tops")===role(jeans[0],"Tops")&&role(l,"Bottoms")!==role(jeans[0],"Bottoms")));
  const party=await ask("Give me a party outfit without dresses.");
  assert.ok(party.every(l=>!role(l,"Dresses")));assert.equal(posted.request.occasion,"eveningParty");
  await ask("Something warm and comfortable.");
  assert.equal(posted.request.preferences.layering,"additional");assert.ok(posted.request.preferences.comfort.includes("movement"));
  await ask("Give me something casual but put together.");
  assert.equal(posted.request.formality,"smart casual");
  await ask("No crop tops or sleeveless clothing.");
  assert.ok(posted.request.constraints.noSleeveless&&posted.request.constraints.noCrops);
  const before=JSON.stringify(await bytes());posted=null;
  for(const [text,re,checks] of [["Style the cream top",/Several/],["My purple jeans",/find/],["Wear a skirt",/exclusion|conflict/,["noSkirts"]]]){
    const msg=await enter(text,"",checks);assert.match(msg,re);
    await go.click();assert.ok(await dialog.isVisible());assert.equal(posted,null);
    assert.ok(JSON.stringify(await bytes())===before);
    await shot("clarification");await button("Cancel").click();
  }
  pass("ambiguity, missing piece and conflicting checkbox keep current outfit");
  for(const [name,key] of [["Beige Coat","trench"],["Chocolate Coat","long"],["Ivory Coat","puffer"]]){
    const coat=named(name);
    const looks=await ask("Two looks for cold weather",coat.id,["noDresses"]);
    assert.equal(looks.length,2);assert.ok(looks.every(l=>role(l,"Outerwear")===coat.id));
    await shot(key+"-generated");
    if(key==="puffer"){
      const lighter=await ask("Replace the jacket with something lighter.");
      assert.equal(posted.change,"lighter");
      assert.ok(lighter.every(l=>role(l,"Outerwear")!==coat.id&&["Tops","Bottoms"].every(r=>role(l,r)===role(looks[0],r))));
      await shot("lighter");
    }
    await button("Reset outfit").click();
    assert.equal(await layers.count(),0);
    for(const slot of ["Tops","Bottoms","Outerwear"]){
      const id=role(looks[0],slot);
      await page.locator(".studio-grid button").nth(garments.findIndex(g=>g.id===id)).click();
      await page.waitForFunction(([slot,id])=>{
        const img=document.querySelector("img[data-avatar-layer="+slot+"]");
        return img?.naturalWidth>0&&img.src.includes("/"+id+"/fitting");
      },[slot,id]);
    }
    await shot(key+"-manual");pass(name+" manual layers and reset");
  }
  await button("Reset outfit").click();
  const top=role(jeans[0],"Tops");
  await page.locator(".studio-grid button").nth(garments.findIndex(g=>g.id===top)).click();
  const completed=await ask("Complete my outfit for college, no shorts.");
  assert.ok(completed.every(l=>role(l,"Tops")===top&&!/shorts/i.test(item(role(l,"Bottoms")).name)));
  const selectedBefore=JSON.stringify(await bytes());
  posted=null;
  const why=await enter("Why this outfit?");
  assert.equal(why,completed[0].explanation);
  await go.click();
  assert.equal(posted,null);
  assert.ok(JSON.stringify(await bytes())===selectedBefore);
  await button("Cancel").click();
  pass("explanation uses the current recommendation without changing layers");
  const interview=await ask("Dress me for my internship interview");
  assert.ok(interview.length);
  assert.equal(posted.request.occasion,"interview");
  assert.ok(!posted.request.constraints.requiredCategories?.includes("Dresses"));
  assert.deepEqual(errors,[]);
  await writeFile(root+"browser-results.json",JSON.stringify(results,null,2));
} catch(error){
  await shot("browser-failure");
  throw error;
} finally{await browser.close()}

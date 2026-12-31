// Real production route, private isolated SQLite database. The original database opens read-only.
import {DatabaseSync} from "node:sqlite";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdirSync,mkdtempSync,copyFileSync,readdirSync,readFileSync} from "node:fs";
import {join,resolve,basename} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import assert from "node:assert/strict";
const {chromium}=await import(process.env.STUDIO_PLAYWRIGHT || "playwright");
const origin="http://127.0.0.1:3177";
const root=resolve(".millicent-data"),output=join(root,"phase7-7");
mkdirSync(output,{recursive:true});
const dir=mkdtempSync(join(output,"limited-"));
mkdirSync(join(dir,"derived"));
const live=new DatabaseSync(join(root,"wardrobe.sqlite"),{readOnly:true});
const fixture=new DatabaseSync(join(dir,"wardrobe.sqlite"));
for(const file of readdirSync("prisma/migrations",{withFileTypes:true}).filter(f=>f.isDirectory()).map(f=>f.name).sort())
  fixture.exec(readFileSync(join("prisma/migrations",file,"migration.sql"),"utf8"));
function add(role,withFit){
  const row=live.prepare("SELECT * FROM Garment WHERE category=? ORDER BY id LIMIT 1").get(role);
  const copy=key=>{
    assert.equal(key,basename(key));
    copyFileSync(join(root,"derived",key),join(dir,"derived",key));
  };
  function insert(table,record){
    const cols=Object.keys(record).map(k=>'"'+k+'"');
    fixture.prepare("INSERT INTO "+table+" ("+cols.join(",")+") VALUES ("+cols.map(()=>"?").join(",")+")").run(...Object.values(record));
  }
  copy(row.thumbnailKey);
  insert("Garment",row);
  if(withFit){
    const fit=live.prepare("SELECT * FROM GarmentFitting WHERE garmentId=?").get(row.id);
    copy(fit.assetKey);
    insert("GarmentFitting",fit);
  }
}
assert.equal(await fetch(origin).then(()=>true,()=>false),false,"Test port already in use");
const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","3177"],
  {windowsHide:true,env:{...process.env,MILLICENT_DATA_DIR:dir},stdio:["ignore","ignore","inherit"]});
let browser;
try {
  for(let n=0;n<50;n++){
    if(await fetch(origin+"/api/garments").then(r=>r.ok,()=>false))break;
    await delay(300);
  }
  assert.equal(server.exitCode,null);
  browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER,headless:true});
  const page=await browser.newPage({viewport:{width:1300,height:810}});
  async function verify(n,expected,label){
    await page.goto(origin+"/studio");
    const btn=page.getByRole("button",{name:"Generate Outfit",exact:true});
    await btn.click({timeout:15000});
    await page.locator(".studio-notice").filter({hasText:expected}).waitFor({timeout:9000});
    assert.equal(await page.locator(".studio-grid button").count(),n);
    assert.equal(await page.locator(".outfit-pager").count(),0);
    assert.equal(await page.locator(".fashion-garment[aria-pressed=true]").count(),0);
    await page.screenshot({path:join(output,label+".png")});
    console.log("PASS",label,await page.locator(".studio-notice").textContent());
  }
  await verify(0,/Add garments/,"empty");
  add("Tops",true);
  await verify(1,/top and a bottom/,"incomplete");
  add("Bottoms",false);
  await verify(2,/fitted preview/,"unavailable");
} finally {
  await browser?.close();
  live.close();fixture.close();
  if(server.exitCode===null){
    const exit=once(server,"exit");
    server.kill();
    await exit;
  }
}

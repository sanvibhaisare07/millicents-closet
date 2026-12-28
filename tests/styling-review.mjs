import {escape,percent,number,selections,reviewPage} from "./review-page.mjs";
// Offline evaluation artefact only. Never serve private thumbnails from public/.
import { mkdir, writeFile } from "node:fs/promises";
import { cases, expectations } from "./styling-cases.mjs";
import { evaluateCompatibility, evaluateWardrobe, scoringVersion } from "../lib/styling/compatibility.ts";

const privateDir = ".millicent-data/phase7-3";
const fixturesOnly = process.argv.includes("--fixtures-only");
const origin = "http://127.0.0.1:3000";
async function read(path) {
  const url = new URL(path,origin);
  if (url.origin !== origin || !url.pathname.startsWith("/api/garments")) throw Error("Unexpected wardrobe URL");
  const response = await fetch(url,{redirect:"error"});
  if (!response.ok) throw Error("Wardrobe read failed "+response.status);
  return response;
}
async function wardrobe() {
  const {data} = await (await read("/api/garments")).json();
  data.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const slots={Tops:"T",Bottoms:"B",Dresses:"D",Outerwear:"O"};
  if (data.map(g=>slots[g.category]??"?").join("")!=="OTTBBTOTTOTTBOTTTTDDBDTTTBBTOTTTTBTTTBTTOTTTBTBTTTTBTDTTBO")
    throw Error("Wardrobe has changed. Review the selections first or run with --fixtures-only.");
  const photos = new Map();
  for (const g of data) {
    const bytes = Buffer.from(await (await read(g.metadata.thumbnail)).arrayBuffer());
    if (bytes.subarray(0,8).toString("hex")!=="89504e470d0a1a0a") throw Error("Expected PNG thumbnail");
    photos.set(g.id,'<img alt="'+escape(g.name)+'" src="data:image/png;base64,'+bytes.toString("base64")+'">');
  }
  const rows=selections.map((indices,i)=>{
    const selected=indices.map(n=>data[n].intelligence);
    const result=evaluateWardrobe(selected);
    return {id:"W"+number(i),group:"Saved wardrobe",result,photos};
  });
  if (new Set(rows.flatMap(row=>row.result.layers.map(g=>g.id))).size!==data.length) throw Error("Incomplete review");
  return rows;
}

function diagram(g) {
  const [a,b,c] = g.palette.map(x=>x.hex);
  const size = Math.round(5+16*(g.scale??.5))+"px";
  const design = {
    stripe:"linear-gradient("+a+" 56%, "+b+" 56%)",
    check:"conic-gradient("+a+" 25%, "+b+" 25% 50%, "+a+" 50% 75%, "+b+" 75%)",
    plaid:"linear-gradient(90deg,transparent 60%,"+c+" 60% 75%,transparent 75%),linear-gradient("+a+" 60%, "+b+" 60%)",
    dot:"radial-gradient("+b+" 35%,transparent 37%)",
    floral:"radial-gradient("+c+" 17%, "+b+" 18% 46%,transparent 48%)",
    animal:"radial-gradient(ellipse at 35% 50%, "+b+" 19%, "+(c??b)+" 20% 39%,transparent 40%)",
    geometric:"conic-gradient(from 45deg,"+a+", "+b+" 25%, "+c+" 25% 75%, "+a+" 75%)",
    graphic:"linear-gradient(45deg,"+a+" 50%, "+b+" 50% 69%, "+c+" 69%)",
    abstract:"radial-gradient(ellipse at bottom right,"+a+" 40%,"+b+" 42% 70%,"+c+" 72%)",
    mixed:"conic-gradient("+a+", "+b+", "+c+", "+a+")",
    "colour block":"linear-gradient(45deg,"+a+" 48%, "+b+" 48% 83%, "+c+" 83%)",
  };
  const bg=b && design[g.pattern] ? design[g.pattern]+" 0 0/"+(g.pattern==="colour block"?"100% 100%":size+" "+size)+" " : "";
  return '<div aria-hidden="true" class="shape '+g.category+'" style="background:'+bg+(a??"#eeeae7")+'">'+(a?"":"?")+'</div>';
}

function layer(g,photos) {
  const swatches=g.palette.map(s=>'<span style="flex:'+s.coverage+';background:'+s.hex+'"></span>').join("");
  const caption=[g.subtype||g.category,g.pattern==="unknown"?"pattern unknown":g.pattern,g.opening].filter(Boolean);
  return '<figure><div class="preview">'+(photos?photos.get(g.id):diagram(g))+'</div><div class="bar">'+swatches+
    '</div><figcaption><strong>'+escape(caption[0])+'</strong><br>'+escape(caption.slice(1).join(" · "))+
    '</figcaption><div class="colours">'+(g.palette.map(s=>escape(s.name)).join(" · ")||"Colour unknown")+'</div></figure>';
}
function evidence(r) {
  return r.layers.map(g=>'<p><b>'+escape(g.subtype||g.category)+'</b> · '+percent(g.visibility)+' visible share'+
    (g.estimated && g.palette.length>1?" · estimated palette":"")+'</p>'+
    g.palette.map(s=>'<div><i style="background:'+s.hex+'"></i>'+escape(s.name)+' '+s.hex+' · '+percent(s.coverage)+' '+s.role+
      (s.user?" · confirmed":"")+'</div>').join("")+
    (g.missing.length?'<div class="gap">Missing or uncertain · '+escape(g.missing.join(", "))+'</div>':"")).join("");
}
function card({id,group,result:r,photos,expectation,rationale}) {
  const band=expectations[expectation];
  const flag=band && (r.overall<band[0] || r.overall>band[1]);
  const metrics = {colourHarmony:"Harmony",paletteCohesion:"Cohesion",contrastBalance:"Contrast",patternCompatibility:"Pattern",accentBalance:"Accent"};
  const score=r.status==="insufficient"?"—":r.overall;
  const judgement=expectation?'<p class="note"><b>'+expectation+(band?" · "+band.join("–"):"")+
    (flag?" · outside band":"")+'</b><br>'+escape(rationale)+'</p>':"";
  return '<article data-set="'+(photos?"wardrobe":"cases")+'" data-flag="'+!!flag+'"><header><b>'+id+
    '</b> '+escape(group)+'</header><div class="layers">'+r.layers.map(g=>layer(g,photos)).join("")+
    '</div><div class="score"><strong>'+score+'</strong><div>Compatibility<br><small>'+r.confidence+'% confidence · '+r.status+
    '</small></div></div><p class="reason">'+escape(r.explanation)+'</p><div class="metrics">'+
    Object.entries(metrics).map(([k,v])=>'<div><b>'+(r[k]??"—")+'</b>'+v+'</div>').join("")+'</div>'+judgement+
    '<details><summary>Palette &amp; evidence</summary>'+evidence(r)+
    '<p>'+escape(r.harmonyTypes.join(" · "))+'</p>'+
    [...r.positiveFactors,...r.potentialConflicts].map(t=>'<p>'+escape(t)+'</p>').join("")+
    '</details><label>My take <select aria-label="Judgement for '+id+'"><option value="">Unreviewed</option>'+
    '<option>Agree</option><option>Unsure</option><option>Disagree</option></select></label></article>';
}
const curated=cases.map(c=>({...c,result:evaluateCompatibility(c.items)}));
const real=fixturesOnly?[]:await wardrobe();
const html=reviewPage({real,curated,card,scoringVersion});
await mkdir(privateDir,{recursive:true});
const dest=privateDir+(fixturesOnly?"/fixtures.html":"/review.html");
await writeFile(dest,html);
console.log(dest,real.length,"wardrobe selections,",curated.length,"curated cases");
for (const [label,band] of Object.entries(expectations)) {
  const set=curated.filter(c=>c.expectation===label).map(c=>c.result.overall);
  console.log(label,set.length,band?set.filter(x=>x<band[0]||x>band[1]).length+" outside":"no band");
}

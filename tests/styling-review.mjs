// Offline evaluation artefact only. Never serve private thumbnails from public/.
import { mkdir, writeFile } from "node:fs/promises";
import { cases, expectations } from "./styling-cases.mjs";
import { evaluateCompatibility, evaluateWardrobe, scoringVersion } from "../lib/styling/compatibility.ts";

const privateDir = ".millicent-data/phase7-3";
const fixturesOnly = process.argv.includes("--fixtures-only");
const origin = "http://127.0.0.1:3000";
const escape = x => String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
  .replaceAll('"',"&quot;").replaceAll("'","&#39;");
const percent = n => Math.round(100*n)+"%";
const number = n => String(n+1).padStart(3,"0");

// Fixed indices into the sorted Phase 7.3 snapshot. No discovery, matching or ranking.
const selections = [
  [15,44,57],[42,33],[17,25,0],[5,26],[1,3,13],[2,4],[7,12],[8,20,6],[10,26],[11,44],
  [14,51,28],[16,46],[22,37,40],[23,12],[24,56],[27,25,9],[29,33],[30,3],[31,44],[32,51],
  [34,4],[35,20],[36,37],[38,26,0],[39,12],[41,46],[43,56],[45,44,6],[47,3],[48,20],
  [49,25],[50,33],[52,51],[54,56],[55,46,57],[18,9],[19,40],[21,28],[53],
];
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
const rows=real.concat(curated);
const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Colour studies · Millicent’s Closet</title>
<style>
*{box-sizing:border-box}
body{margin:auto;padding:36px 4vw;color:#402c37;background:#f7f2ec;font:15px/1.45 system-ui;max-width:1550px}
h1{font:normal clamp(40px,5vw,68px)/1 Georgia;margin:14px 0;letter-spacing:-.04em}
.brand,header{letter-spacing:.12em;text-transform:uppercase;font-size:12px;font-weight:600;color:#865169}
nav{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:18px 0;border-block:1px solid #d9c9c2}
input,select,button{background:white;border:1px solid #d9c9c2;color:inherit;border-radius:8px;font:inherit;padding:9px 12px;max-width:100%}
input{flex:1;min-width:150px}
button,summary,select{cursor:pointer}
button{color:white;background:#5e384c}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:22px;align-items:start}
article{padding:21px;background:#fffdfa;border:1px solid #e4d9d0;border-radius:16px;max-width:600px}
header b{margin-right:8px;color:#432b39}
.layers,.metrics{display:flex;gap:8px;margin-top:16px}
figure,.metrics div{margin:0;flex:1;min-width:0;text-align:center;overflow-wrap:anywhere}
.preview{background:#f5eee6;height:148px;display:grid;place-items:center;border-radius:10px 10px 0 0}
img{height:136px;width:100%;object-fit:contain;min-width:0}
.bar{display:flex;height:10px;overflow:hidden;border-radius:0 0 5px 5px;box-shadow:0 0 0 1px #eaded5}
figcaption,.colours{font-size:12px;margin-top:7px}
.colours,small,.note,#summary{color:#70565e}
.shape{width:82px;max-width:95%;height:96px;line-height:86px;font-size:24px;clip-path:polygon(0 32%,14% 9%,35% 0,43% 12%,57% 12%,65% 0,86% 9%,100% 32%,83% 42%,78% 35%,82% 100%,18% 100%,22% 35%,17% 42%)}
.Bottoms{clip-path:polygon(22% 0,78% 0,87% 100%,56% 100%,50% 38%,44% 100%,13% 100%)}
.Dresses{height:126px;clip-path:polygon(4% 98%,31% 40%,16% 10%,35% 0,50% 17%,65% 0,84% 10%,69% 40%,96% 98%)}
.Outerwear{height:110px;clip-path:polygon(0 85%,9% 12%,35% 0,50% 46%,65% 0,91% 12%,100% 85%,85% 85%,78% 38%,83% 100%,17% 100%,22% 38%,15% 85%)}
.score{display:flex;align-items:center;gap:14px;margin-top:18px}
.score strong{font:44px Georgia;color:#783f56}
.reason{margin:10px 0;font:18px/1.36 Georgia}
.metrics{padding:12px 0;background:#f7f1f2;border-radius:8px;gap:0;font-size:12px}
.metrics b{display:block;font-size:17px}
.note,details,label{font-size:14px}
[data-flag=true] .note b,.gap{color:#9b4126}
details{padding:16px 0}
summary{font-weight:600;color:#793f55}
i{display:inline-block;width:13px;height:13px;margin-right:5px;border:1px solid #0002}
label{display:flex;align-items:center;justify-content:space-between;border-top:1px solid #eaded5;padding-top:12px}
label select{padding:6px}
@media print{nav,label{display:none}article{break-inside:avoid}body{print-color-adjust:exact}}
</style>
<div class="brand">Millicent’s Closet &nbsp; / &nbsp; ${scoringVersion}</div>
<h1>Colour studies</h1>
<p>Compare the palette with your own judgement. Confidence reflects the available evidence. A dash means there is too little to score.</p>
<nav><select id="source" aria-label="Collection">
${real.length?'<option value="wardrobe">Wardrobe · '+real.length+'</option>':""}
<option value="cases">Curated · ${curated.length}</option><option value="outside">Outside expected band</option>
<option value="all">All selections</option></select>
<input type="search" id="find" placeholder="Find a shade, pattern or case…" aria-label="Find a case">
<button id="save">Export judgements</button></nav>
<p id="summary" aria-live="polite"></p>
<main>${rows.map(card).join("\n")}</main>
<script>
const articles=[...document.querySelectorAll("article")];
const source=document.getElementById("source"), search=document.getElementById("find");
const index=articles.map(a=>a.textContent.toLowerCase());
function filter(){
  let n=0;
  articles.forEach((a,i)=>{
    const match=source.value==="all"||source.value===a.dataset.set||(source.value==="outside"&&a.dataset.flag==="true");
    a.hidden=!match||!index[i].includes(search.value.trim().toLowerCase());
    if(!a.hidden)n++;
  });
  document.getElementById("summary").textContent=n+" shown · "+(source.value==="wardrobe"?
    "Private thumbnails and effective wardrobe palettes.":"C cases use illustrative diagrams and editorial expectations.")+
    " Export your choices before closing.";
}
source.onchange=search.oninput=filter;
filter();
document.getElementById("save").onclick=()=>{
  const reviews=articles.map(a=>({id:a.querySelector("header b").textContent,judgement:a.querySelector("select").value}))
    .filter(r=>r.judgement);
  const url=URL.createObjectURL(new Blob([JSON.stringify({version:"${scoringVersion}",reviews},null,2)],{type:"application/json"}));
  const link=document.createElement("a");
  link.href=url;link.download="colour-review.json";link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
</script></html>`;
await mkdir(privateDir,{recursive:true});
const dest=privateDir+(fixturesOnly?"/fixtures.html":"/review.html");
await writeFile(dest,html);
console.log(dest,real.length,"wardrobe selections,",curated.length,"curated cases");
for (const [label,band] of Object.entries(expectations)) {
  const set=curated.filter(c=>c.expectation===label).map(c=>c.result.overall);
  console.log(label,set.length,band?set.filter(x=>x<band[0]||x>band[1]).length+" outside":"no band");
}

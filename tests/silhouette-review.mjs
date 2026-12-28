// A private, offline sheet. No asset is replaced or uploaded.
import {mkdir,readFile,writeFile} from "node:fs/promises";
import sharp from "sharp";
import {escape,number,selections,reviewPage} from "./review-page.mjs";
import {evaluateStyling, evaluateWardrobeStyling} from "../lib/styling/evaluate.ts";
import {garmentIntelligence} from "../lib/studio/garment-intelligence.ts";
import {studies74} from "./silhouette-cases.mjs";

const dir=".millicent-data/phase7-4", run=dir+"/after";
const fixturesOnly=process.argv.includes("--fixtures-only");
const curated=studies74.map(c=>({...c,set:"cases",result:evaluateStyling(c.items,{context:c.context})}));
const photos=new Map();
const real=[],difficult=[];
async function preview(row) {
  if (!/^[a-f0-9-]+$/i.test(row.id)) throw Error("Unexpected archive key");
  const folder=run+"/"+row.id;
  const ready=row.status==="ready" && !!row.previewHash;
  async function picture(file,label) {
    const bytes=await sharp(folder+"/"+file).rotate().resize({width:360,height:620,fit:"inside"})
      .webp({quality:88}).toBuffer();
    return '<button aria-label="Enlarge '+label+'"><img alt="'+label+'" src="data:image/webp;base64,'+
      bytes.toString("base64")+'"></button>';
  }
  photos.set(row.id,'<div class="pair">'+await picture("original","Original")+
    (ready?await picture("preview.png","Avatar preview"):'<small>No preview</small>')+'</div>');
  return {status:ready?"ready":"failed",result:ready?row.fit:undefined,
    asset:ready?folder+"/preview.png":undefined,message:ready?undefined:row.outcome};
}

if (!fixturesOnly) {
  const rows=JSON.parse(await readFile(run+"/results.json","utf8"));
  const archive=new Map(rows.map(r=>[r.id,r]));
  const response=await fetch("http://127.0.0.1:3000/api/garments",{redirect:"error"});
  if (!response.ok) throw Error("Could not read wardrobe");
  const {data}=await response.json();
  data.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  if (data.length!==58 || !data.every(g=>archive.get(g.id)?.category===g.category))
    throw Error("Refresh the evaluation archive before reviewing a changed wardrobe.");
  const saved=[];
  for (const g of data) {
    const row=archive.get(g.id);
    saved.push({intelligence:g.intelligence,fitting:await preview(row),warnings:row.knownDefects});
  }
  for(const [i,indices] of selections.entries()) real.push({id:"W"+number(i),group:"Saved wardrobe",
    set:"wardrobe",result:evaluateWardrobeStyling(indices.map(n=>saved[n]))});
  // Specific historical failures, deliberately kept even when no PNG is available.
  const hard=[["18aa54f9f0",15,44],["f5f28450d7",9],["6c8d54d533",19],["f36f67257a",17],
    ["45b62c8d7a",26],["719bd55f66",33,0],["3f8d25fb00",44],["25849579a6",12,28]];
  for (const [i,[prefix,...indices]] of hard.entries()) {
    const found=rows.filter(r=>r.id.startsWith(prefix));
    if (found.length!==1) throw Error("Missing or ambiguous historical case");
    const r=found[0];
    const intelligence=garmentIntelligence(r.id,{category:r.category,subcategory:r.subcategory,name:r.name},
      r,{categoryManual:false,nameManual:false});
    const selection=[{intelligence,fitting:await preview(r)},...indices.map(n=>saved[n])];
    difficult.push({id:"F"+number(i),set:"difficult",group:r.outcome,result:evaluateWardrobeStyling(selection)});
  }
}

const value=r=>r.status==="insufficient"?"—":r.overall;
function metric(name,n) {
  return '<div><b>'+(n??"—")+'</b>'+name+'</div>';
}
function card({id,set,group,result:r,focus}) {
  const s=r.silhouette, c=r.colour, ctx=s.context;
  const figures=s.layers.map((g,i)=>{
    const swatch=c.layers[i].palette[0];
    const height=({"micro-cropped":47,cropped:62,mini:78,shorts:55,midi:102,maxi:135,longline:125})[g.length]??94;
    const width=56+38*(g.lowerVolume??g.torsoVolume??.5);
    const diagram='<div class="preview"><div class="shape '+(/skirt/.test(g.label)?"Skirt":g.category)+'" style="height:'+height+'px;width:'+width+
      'px;background:'+(swatch?.hex??"#ddd")+'"></div></div>';
    return '<figure>'+(photos.get(g.id)??diagram)+'<figcaption><strong>'+escape(g.subtype||g.category)+
      '</strong><br>'+escape([g.fit,g.length,g.rise?g.rise+" rise":null,g.opening].filter(Boolean).join(" · "))+
      '</figcaption></figure>';
  }).join("");
  const warnings=[...s.constructionWarnings,...r.previewReadiness.warnings.map(w=>w.message)];
  const label=ctx.detected??(ctx.candidates.length?"ambiguous":"undetermined");
  const factors=[...r.positiveFactors,...r.potentialConflicts,...r.suggestedAdjustments];
  return '<article data-set="'+set+'" data-flag="'+!!s.constructionWarnings.length+'"><header><b>'+id+'</b> '+
    escape(group)+'</header><div class="layers">'+figures+'</div><div class="score"><strong>'+value(r)+
    '</strong><div>Overall compatibility<br><small>'+r.confidence+'% confidence · '+r.status+'</small></div></div>'+
    '<div class="note">Detected · '+escape(label)+(ctx.requested?' &nbsp; / &nbsp; Requested · '+escape(ctx.requested):"")+
    '<br>'+(set==="cases"?"Simulated preview":"Preview")+' · '+r.previewReadiness.status+'</div>'+
    '<div class="metrics">'+metric("Colour",value(c))+metric("Pattern",c.patternCompatibility)+metric("Shape",value(s))+
    metric("Layering",s.layeringCompatibility)+metric("Physical",s.physicalFeasibility)+'</div>'+
    '<p class="reason">'+escape(s.explanation)+'</p>'+
    warnings.filter(t=>!s.explanation.includes(t)).map(t=>'<p class="gap">'+escape(t)+'</p>').join("")+
    '<details><summary>Scores, evidence &amp; adjustments</summary>'+
    '<div class="metrics">'+metric("Balance",s.proportionBalance)+metric("Length",s.lengthCompatibility)+
    metric("Volume",s.volumeCompatibility)+metric("Neck",s.necklineCompatibility)+metric("Sleeves",s.sleeveCompatibility)+'</div>'+
    '<p>Context '+(s.aestheticCoherence??"—")+' · Shape confidence '+s.confidence+'% · Colour confidence '+c.confidence+'%</p>'+
    '<p>'+escape(c.explanation)+'</p>'+[...new Set(factors)].map(t=>'<p>'+escape(t)+'</p>').join("")+
    '<p>Missing or uncertain · '+escape([...new Set(r.missing.map(m=>m.field))].join(", ")||"None flagged")+'</p>'+
    (focus?'<p>'+escape(focus)+'</p>':"")+'</details><label>Human review <select aria-label="Judgement for '+id+
    '"><option value="">Unreviewed</option><option>Agree</option><option>Unsure</option><option>Disagree</option></select></label></article>';
}
const html=reviewPage({real,difficult,curated,card,scoringVersion:curated[0].result.scoringVersion,shape:true});
await mkdir(dir,{recursive:true});
await writeFile(dir+(fixturesOnly?"/fixtures.html":"/review.html"),html);
for (const rows of [curated,real,difficult]) {
  const results=rows.map(r=>r.result);
  if (!rows.length) continue;
  console.log(rows[0].set,rows.length,"insufficient",results.filter(r=>r.status==="insufficient").length,
    "shape insufficient",results.filter(r=>r.silhouette.status==="insufficient").length,
    "construction warnings",results.filter(r=>r.constructionWarnings.length).length,
    "available",results.filter(r=>r.previewReadiness.available).length);
  for (const {id,result:r} of rows.filter(r=>["S001","S051","S103","S181","S211","W001","F001"].includes(r.id)))
    console.log(id,value(r),value(r.silhouette),r.confidence,r.physicalFeasibility,r.silhouette.explanation);
}

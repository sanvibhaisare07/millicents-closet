import {mkdir,readFile,writeFile} from "node:fs/promises";
import sharp from "sharp";
import {reviewPage,escape,number,selections} from "./review-page.mjs";
import {contextualCases} from "./context-cases.mjs";
import {evaluateStyling,evaluateWardrobeStyling} from "../lib/styling/evaluate.ts";

const dir=".millicent-data/phase7-5";
const fixturesOnly=process.argv.includes("--fixtures-only");
const photos=new Map(),real=[];
const curated=contextualCases.map(c=>({...c,set:"cases",result:evaluateStyling(c.items,c)}));
const pairs=[
  [{occasion:"college"},{occasion:"interview"}],
  [{weather:{temperatureC:33},setting:"outdoors"},{weather:{temperatureC:8},setting:"outdoors"}],
  [{occasion:"date",aesthetics:["romantic","vintage"]},{occasion:"concert",aesthetics:["streetwear","edgy"]}],
  [{preferences:{palette:"neutral"}},{preferences:{palette:"colourful"}}],
  [{constraints:{requiredCategories:["Outerwear"]}},{constraints:{excludedCategories:["Outerwear"]}}],
  [{occasion:"travel",setting:"mixed",weather:{temperatureC:32}},{occasion:"library",setting:"air-conditioned"}],
  [{occasion:"family",constraints:{noCrops:true}},{occasion:"family",constraints:{noSleeveless:true}}],
  [{occasion:"dinner",preferences:{layering:"minimal"}},{occasion:"dinner",preferences:{layering:"additional"}}],
  [{occasion:"formal",constraints:{excludedColours:["Black"]}},{occasion:"outing",weather:{rain:true}}],
];
if(!fixturesOnly) {
  const archive=".millicent-data/phase7-4/after";
  const saved=new Map(JSON.parse(await readFile(archive+"/results.json","utf8")).map(r=>[r.id,r]));
  const response=await fetch("http://127.0.0.1:3000/api/garments",{redirect:"error"});
  if(!response.ok) throw Error("Start the local wardrobe first");
  const {data}=await response.json();
  data.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  if(data.length!==58) throw Error("The wardrobe has changed. Check the fixed selections.");
  const layers=[];
  for(const g of data) {
    const row=saved.get(g.id);
    if(!row || row.category!==g.category || !/^[a-f0-9-]+$/i.test(g.id)) throw Error("Snapshot mismatch");
    const url=new URL(g.metadata.thumbnail,response.url);
    if(url.origin!==new URL(response.url).origin || !url.pathname.startsWith("/api/garments/")) throw Error("Unexpected thumbnail");
    const photo=await fetch(url,{redirect:"error"});
    if(!photo.ok) throw Error("Missing thumbnail");
    const bytes=await sharp(Buffer.from(await photo.arrayBuffer())).resize({width:340,height:360,fit:"inside"}).webp().toBuffer();
    photos.set(g.id,'<div class="pair"><button aria-label="Enlarge thumbnail"><img alt="'+escape(g.name)+
      '" src="data:image/webp;base64,'+bytes.toString("base64")+'"></button></div>');
    layers.push({intelligence:g.intelligence,fitting:{status:row.status,asset:row.previewHash?"archived":undefined,
      result:row.fit},warnings:row.knownDefects});
  }
  for(const [i,indices] of selections.entries()) for(const [j,request] of pairs[i%pairs.length].entries()) {
    const selected=indices.map(n=>layers[n]);
    real.push({id:"W"+number(i)+(j?"B":"A"),group:"Same outfit · "+number(i),set:"wardrobe",
      request,result:evaluateWardrobeStyling(selected,{request})});
  }
}
const metric=(k,n)=>'<div><b>'+(n??"—")+'</b>'+k+'</div>';
function fields(data) {
  return Object.entries(data??{}).map(([key,v])=>{
    const label=key.replace(/([A-Z])/g," $1").toLowerCase();
    if(key==="inventory")return "inventory of "+v.length;
    const value=Array.isArray(v)?v.join(", "):typeof v==="object"?fields(v):String(v);
    return value?label+" "+value:"";
  }).filter(Boolean).join(" · ");
}
function card({id,group,set,request,profile,result:r}) {
  const c=r.contextual;
  const figures=r.silhouette.layers.map((g,i)=>{
    const swatch=r.colour.layers[i].palette[0];
    const diagram='<div class="preview"><div class="shape '+(/skirt/.test(g.label)?"Skirt":g.category)+
      '" style="background:'+(swatch?.hex??"#ddd")+'"></div></div>';
    return '<figure>'+(photos.get(g.id)??diagram)+'<figcaption><strong>'+escape(g.subtype||g.category)+
      '</strong><br>'+escape(swatch?.name??"Colour unknown")+'</figcaption></figure>';
  }).join("");
  const notes=[...new Set([...c.positiveFactors,...c.potentialConflicts,...c.suggestedAdjustments,
    ...r.previewReadiness.warnings.map(x=>x.message)])];
  const limits=c.conflicts.map(f=>'<p class="gap"><b>'+escape(f.kind)+'</b> · '+escape(f.message+" "+f.action)+'</p>').join("");
  return '<article data-set="'+set+'" data-flag="'+!!c.conflicts.length+'"><header><b>'+id+'</b> '+escape(group)+
    '</header><div class="layers">'+figures+'</div><p class="note">'+escape(fields(request)||"No temporary preferences")+
    (profile?'<br>Profile · '+escape(fields(profile.preferences)||fields(profile.constraints)):"")+'</p>'+
    '<div class="score"><strong>'+(c.overall??"—")+'</strong><div>Context suitability<br><small>'+c.confidence+
    '% confidence · '+c.eligibility+(c.requiresResolution?" · needs review":"")+'</small></div></div>'+
    '<div class="metrics">'+metric("Occasion",c.occasionCompatibility)+metric("Formality",c.formalityCompatibility)+
    metric("Aesthetic",c.aestheticCompatibility)+metric("Weather",c.weatherCompatibility)+metric("Season",c.seasonalCompatibility)+
    metric("Comfort",c.comfortSuitability)+metric("Practicality",c.practicalitySuitability)+metric("Preference",c.preferenceAlignment)+'</div>'+
    '<p class="reason">'+escape(c.explanation||"No comparable contextual evidence. "+r.silhouette.explanation)+'</p>'+
    '<details><summary>Constraints, evidence &amp; suggestions</summary>'+limits+
    '<p>Styling '+(r.status==="insufficient"?"—":r.overall)+' · Preview '+escape(r.previewReadiness.status)+'</p>'+
    notes.map(t=>'<p>'+escape(t)+'</p>').join("")+'<p>Missing · '+escape(c.missing.join(", ")||"None flagged")+'</p>'+
    '</details><label>Human review <select aria-label="Judgement for '+id+'"><option value="">Unreviewed</option>'+
    '<option>Agree</option><option>Unsure</option><option>Disagree</option></select></label></article>';
}
const html=reviewPage({real,curated,card,contextual:true,scoringVersion:"context-7.5"});
await mkdir(dir,{recursive:true});
await writeFile(dir+(fixturesOnly?"/fixtures.html":"/review.html"),html);
for(const rows of [curated,real]) {
  const counts={};
  for(const {id,result:r} of rows) {
    const c=r.contextual;
    for(const k of [c.eligibility,c.conflicts.length?"flagged":"clear",c.overall==null?"abstain":"scored"])
      counts[k]=(counts[k]??0)+1;
    if(["C002","C162","C271","C272","C281","C282","C290","C297","W001A","W001B"].includes(id))
      console.log(id,c.overall,c.confidence,c.eligibility,c.explanation);
  }
  console.log(rows.length,counts);
}

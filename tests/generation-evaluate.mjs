import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {createOutfitService} from "../lib/styling/generation/service.ts";
import {capsules,scenarios} from "./generation-scenarios.mjs";

const dir=".millicent-data/phase7-6";
const get=async path=>{
  const res=await fetch("http://127.0.0.1:3000/api/garments"+path);
  assert.ok(res.ok);
  return (await res.json()).data;
};
const data=(await get("")).sort((a,b)=>a.id<b.id?-1:1);
assert.equal(data.length,58,"Use the Phase 7.5 snapshot");
const items=[];
for(const g of data){
  const fitting=await get("/"+encodeURIComponent(g.id)+"/fitting");
  assert.ok(fitting.status==="ready" && fitting.asset && !fitting.needsInputChange);
  items.push({intelligence:g.intelligence,fitting});
}
const index=id=>data.findIndex(g=>g.id===id);
const numeric=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>typeof v==="number" || v===null));
const stats={scenarios:0,limited:0,looks:0,anchored:0,ready:0,pairs:0,distance:0,stable:0,reviewed:0};
const results=[],times=[];
const service=createOutfitService();
for(const [group,ordinals] of capsules.entries()){
  const pool=ordinals.map(i=>data[i]);
  assert.deepEqual(pool.map(g=>g.category),["Tops","Tops","Tops","Bottoms","Bottoms","Dresses","Outerwear"]);
  assert.equal(pool[3].intelligence.subtype.value,"Skirt");
  assert.notEqual(pool[4].intelligence.subtype.value,"Skirt");
  const cases=[];
  for(const scenario of scenarios(pool.map(g=>g.id))) {
    const {title,options,failed=[]}=scenario;
    // #48 has a recognition margin below .01. Its category cannot clear a strict exclusion.
    const uncertain=ordinals[0]===48 && title==="Keep the skirt look";
    // Both bottoms and the dress in the last capsule are black.
    const blocked=group===14 && title==="Avoid black";
    const limited=scenario.limited || uncertain || blocked;
    const expect=blocked?"Every base needs a black piece. Return no looks.":uncertain?"Ask for category confirmation on the first top.":scenario.expect;
    const input=ordinals.map(i=>failed.includes(data[i].id)?
      {...items[i],fitting:{status:"failed",message:"Simulated missing fit"}}:items[i]);
    const opts={count:3,...options};
    const snapshot=JSON.stringify([input,opts]);
    const result=service.generate(input,opts);
    const {status,diagnostics,recommendations:looks,conflicts,flags}=result;
    const key="Group "+(group+1)+" / "+title;
    assert.equal(status,limited?"limited":"ok",key+" "+JSON.stringify(conflicts));
    assert.ok(!limited || conflicts.length);
    if(uncertain) assert.ok(conflicts.some(c=>c.kind==="uncertain"));
    const reverse=service.generate([...input].reverse(),opts);
    assert.equal(JSON.stringify([input,opts]),snapshot,key);
    assert.ok(JSON.stringify(looks)===JSON.stringify(reverse.recommendations),key);
    assert.deepEqual(reverse.conflicts,conflicts);
    stats.stable++;
    stats.scenarios++;
    if(limited) stats.limited++;
    times.push(diagnostics.totalMs);
    const rules=opts.request?.constraints??{}, selected=opts.selected??{};
    const locks=[...(rules.requiredIds??[])];
    if(["complete","replace"].includes(opts.mode))
      for(const [role,id] of Object.entries(selected)) if(role!==opts.replace) locks.push(id);
    const banned=[...(opts.profile?.constraints.excludedIds??[])];
    if(opts.replace) banned.push(selected[opts.replace]);
    const signatures=new Set(),sets=[];
    const cards=looks.map((r,i)=>{
      const ids=r.garmentIds,roles=r.layers.map(l=>l.role);
      assert.equal(r.position,i+1);
      assert.equal(r.eligibility,"eligible");
      assert.ok(["Tops+Bottoms","Tops+Bottoms+Outerwear","Dresses","Dresses+Outerwear"].includes(roles.join("+")),key);
      assert.equal(new Set(ids).size,ids.length);
      const sig=JSON.stringify([...ids].sort());
      assert.ok(!signatures.has(sig));
      signatures.add(sig);
      for(const [n,id] of ids.entries()){
        const g=pool.find(g=>g.id===id);
        assert.ok(g && g.category===roles[n] && r.selection[roles[n]]===id);
        assert.ok(!banned.includes(id));
        assert.ok(!rules.excludedCategories?.includes(g.category));
        if(rules.excludedSubtypes && g.category==='Bottoms') assert.ok(g.intelligence.subtype?.value && !/skirt/i.test(g.intelligence.subtype.value));
        if(rules.excludedColours) assert.doesNotMatch(String(g.intelligence.appearance.primaryColour?.value),/black/i);
        assert.equal(r.layers[n].asset,failed.includes(id)?undefined:items[index(id)].fitting.asset);
      }
      if(rules.excludedColours) for(const l of r.assessment.colour.layers)
        assert.ok(l.palette.length && l.palette.every(x=>!/^black$/i.test(x.name) && x.family!=="Black"));
      if(opts.mode==="alternative") assert.notDeepEqual(r.selection,selected);
      if(opts.replace) assert.deepEqual(Object.keys(r.selection).sort(),Object.keys(selected).sort());
      assert.ok(locks.every(id=>ids.includes(id)));
      assert.ok((rules.requiredCategories??[]).every(role=>roles.includes(role)));
      const ready=ids.every(id=>!failed.includes(id));
      assert.equal(ready,r.preview.available);
      assert.ok(ready || opts.preview!=="require");
      assert.equal(!ready,r.explanation.includes("Preview unavailable"));
      assert.ok(r.explanation.trim() && r.explanation.includes(r.assessment.colour.explanation));
      if(locks.length) {assert.match(r.explanation,/Keeps the required/); stats.anchored++;}
      if(opts.replace) assert.match(r.explanation,/Replaces the/);
      if(ready) stats.ready++;
      stats.looks++;
      const free=ids.filter(id=>!locks.includes(id));
      for(const other of sets){
        stats.pairs++;
        stats.distance+=1-free.filter(id=>other.includes(id)).length/new Set([...free,...other]).size;
      }
      sets.push(free);
      const a=r.assessment;
      return {ids:ids.map(index),score:r.rankingScore,position:r.position,components:r.components,
        details:[numeric(a.colour),numeric(a.silhouette),numeric(a.contextual)],explanation:r.explanation,
        warnings:[...new Set([...r.preview.warnings.map(w=>w.message),...r.potentialConflicts])],
        positives:r.positiveFactors,suggestions:r.suggestedAdjustments,eligibility:r.eligibility,
        preview:r.preview.status,diversity:r.diversity,missing:[...a.missing,...a.contextual.missing]};
    });
    cases.push({title,expect,failed:failed.map(index),opts,flags,conflicts,diagnostics,cards});
  }
  results.push({ordinals,cases});
}
times.sort((a,b)=>a-b);
stats.distance=+(stats.distance/stats.pairs).toFixed(4);
stats.medianMs=times[Math.floor(times.length/2)];
stats.p95Ms=times[Math.floor(times.length*.95)];
stats.changed=Array.from({length:results[0].cases.length},(_,i)=>results.filter(({cases:c})=>
  JSON.stringify(c[i].cards[0]?.ids)!==JSON.stringify(c[0].cards[0]?.ids)).length);
console.log(stats);
await mkdir(dir,{recursive:true});
await writeFile(dir+"/study.json",JSON.stringify({stats,results,wardrobe:data.map(g=>({id:g.id,name:g.name,role:g.category}))}));

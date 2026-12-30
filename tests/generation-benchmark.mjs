import {cpus,totalmem,platform,arch} from "node:os";
import {mkdir,writeFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {createOutfitService} from "../lib/styling/generation/service.ts";
import {wardrobe} from "./generation-fixtures.mjs";

const hardware={cpu:cpus()[0].model,logical:cpus().length,ramGiB:Math.round(totalmem()/2**30),platform:platform(),arch:arch(),node:process.version};
const options={request:{occasion:"college",weather:{temperatureC:26}},count:5};
const timings=[],comparisons=[];
const mb=n=>Math.round(n/10485.76)/100;
const ids=r=>r.recommendations.map(v=>v.id);
console.log(hardware);
for(const size of [20,50,100,250,500]){
  global.gc?.();
  const service=createOutfitService(),items=wardrobe(size);
  const before=process.memoryUsage().heapUsed;
  const cold=service.generate(items,options);
  const after=process.memoryUsage().heapUsed;
  const warm=service.generate([...items].reverse(),options);
  assert.equal(cold.status,"ok");
  assert.deepEqual(warm.recommendations,cold.recommendations);
  assert.equal(warm.diagnostics.cache.hits,cold.diagnostics.considered);
  const d=cold.diagnostics;
  const row={size,space:d.space,visited:d.considered,generation:d.generationMs,evaluation:d.evaluationMs,
    ranking:d.rankingMs,cold:d.totalMs,warm:warm.diagnostics.totalMs,heapDeltaMiB:mb(after-before),
    peakRssMiB:mb(process.resourceUsage().maxRSS*1024)};
  timings.push(row);console.log(row);
}
const requests=[{occasion:"interview"},{occasion:"college"},{weather:{temperatureC:33}},
  {aesthetics:["streetwear"]},{occasion:"date"},{weather:{temperatureC:3}}];
for(const [seed,request] of requests.entries()) {
  const items=wardrobe(50,seed),service=createOutfitService(0);
  const opts={count:5,diversity:0,request};
  const exact=service.generate(items,{...opts,search:"exhaustive"});
  assert.ok(exact.diagnostics.exhaustive && exact.recommendations.length===5);
  const sample=service.generate(items,{...opts,search:"bounded"});
  assert.ok(!sample.diagnostics.exhaustive && sample.recommendations.length===5);
  const gap=exact.recommendations[0].rankingScore-sample.recommendations[0].rankingScore;
  assert.ok(gap>=0);
  const row={seed,gap,shared:ids(sample).filter(id=>ids(exact).includes(id)).length,
    sampledMs:sample.diagnostics.totalMs,exactMs:exact.diagnostics.totalMs};
  comparisons.push(row);console.log(row);
}
const dir=".millicent-data/phase7-6";
await mkdir(dir,{recursive:true});
await writeFile(dir+"/benchmark.json",JSON.stringify({hardware,timings,comparisons},null,2));

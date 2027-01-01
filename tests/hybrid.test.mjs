import test from "node:test";
import assert from "node:assert/strict";
import {consult,project,validateProposal} from "../lib/styling/language/provider.ts";

const raw={model:"fashion",goal:"model",similarity:.89,margin:.04,elapsedMs:43};
const proposal=project(raw,"fashion");
const provider={id:"fashion",available:async()=>true,suggest:async()=>proposal};
test("only a constrained style projection can leave the adapter",async()=>{
  assert.deepEqual(validateProposal(proposal,"fashion"),raw);
  for(const v of [{goal:"constructor"},{goal:"arbitrary"},{model:"other"},{margin:NaN},{similarity:2},{id:"j"}])
    assert.throws(()=>project({...raw,...v},"fashion"));
  for(const v of [{intent:"replace"},{aesthetics:["vintage"]},{requiredReferences:["j"]},{hardExclusions:["shorts"]},
    {credentials:"read"},{comfort:null},{weather:{rain:true}},{signal:null}]){
    const p={...provider,suggest:async()=>({...proposal,...v})};
    assert.equal((await consult("something",p)).state,"invalid");
  }
});
test("deadline works even for a hung provider and cancellation reaches the caller",async()=>{
  assert.equal((await consult("x")).state,"disabled");
  assert.equal((await consult("x",{...provider,available:async()=>false})).state,"unavailable");
  assert.equal((await consult("x",{...provider,suggest:()=>new Promise(()=>{})},undefined,5)).state,"timeout");
  assert.equal((await consult("x",provider,AbortSignal.abort())).state,"cancelled");
  assert.equal((await consult("x",provider)).state,"ok");
});

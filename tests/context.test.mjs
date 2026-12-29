import test from "node:test";
import assert from "node:assert/strict";
import { styleProfileStore, emptyProfile } from "../lib/styling/profile.ts";
import { fixedWeather } from "../lib/styling/request.ts";

function storage() {
  const map=new Map();
  return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
}
test("preferences persist through a new service, removal and neutral reset",()=>{
  const local=storage(), service=styleProfileStore(local);
  assert.deepEqual(service.read(),emptyProfile());
  service.update({preferences:{colours:["Sage"],comfortC:[17,25]},constraints:{noCrops:true}});
  const next=styleProfileStore(local);
  assert.equal(next.read().constraints.noCrops,true);
  next.remove("preferences","colours");
  assert.deepEqual(service.read().preferences,{comfortC:[17,25]});
  assert.deepEqual(next.reset(),emptyProfile());
  assert.deepEqual(service.read(),emptyProfile());
});
test("legacy explicit fields import without changing saved looks or reviving after reset",()=>{
  const local=storage(),service=styleProfileStore(local);
  const old=JSON.stringify({saved:[{}],preferences:{favoriteStyles:["Y2K","unknown"],favoriteColours:["Grey"],avoidColours:["Black"]}});
  local.setItem("millicent-closet-profile-v2",old);
  assert.deepEqual(service.read().preferences,{colours:["Grey"],aesthetics:["y2k"],dislikedColours:["Black"]});
  service.reset();
  assert.deepEqual(service.read(),emptyProfile());
  assert.equal(local.getItem("millicent-closet-profile-v2"),old);
});
test("bad changes, damaged records and future schemas never silently drop exclusions",()=>{
  const local=storage(),service=styleProfileStore(local);
  service.update({constraints:{noCrops:true}});
  for(const patch of [{constraints:{noCrops:0}},{constraints:{noCrop:true}},{preferences:{comfortC:[22,14]}},
      {preferences:{aesthetics:["unrecognised"]}},{constraints:{excludedIds:[null]}}])
    assert.throws(()=>service.update(patch));
  assert.equal(service.read().constraints.noCrops,true);
  for (const raw of ["{","null",'{"version":3}']) {
    local.setItem("millicent-style-profile",raw);
    assert.throws(()=>service.read());
    assert.throws(()=>service.update({preferences:{}}));
    assert.equal(local.getItem("millicent-style-profile"),raw);
  }
  service.reset();
});
test("weather provider supplies isolated manual fixtures without a location",async()=>{
  const source=fixedWeather({temperatureC:26});
  (await source.read()).temperatureC=0;
  assert.equal((await source.read()).temperatureC,26);
  assert.equal(await fixedWeather().read(),undefined);
});

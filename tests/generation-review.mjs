import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import sharp from "sharp";

const dir=".millicent-data/phase7-6";
const study=JSON.parse(await readFile(dir+"/study.json","utf8"));
const template=await readFile(new URL("./generation-review.html",import.meta.url),"utf8");
assert.equal(study.stats.scenarios,420);
for(const item of study.wardrobe){
  assert.match(item.id,/^[a-zA-Z0-9-]+$/);
  const root=".millicent-data/phase7-4/after/"+item.id+"/";
  const thumb=async(file,size)=>{
    const buf=await sharp(root+file).rotate().resize(size,size,{fit:"inside",withoutEnlargement:true}).webp({quality:86}).toBuffer();
    return "data:image/webp;base64,"+buf.toString("base64");
  };
  item.original=await thumb("original",560);
  item.preview=await thumb("preview.png",840);
}
const html=template.replace("/*STUDY*/",()=>JSON.stringify(study).replaceAll("<","\\u003c"));
await writeFile(dir+"/review.html",html);
console.log("Local review generated",study.stats.scenarios,"cases",study.wardrobe.length,"pairs",html.length,"characters");

// Local diagnostic, stored photos and derived assets stay under the ignored data directory.
import {DatabaseSync} from "node:sqlite";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
const {chromium}=await import(process.env.STUDIO_PLAYWRIGHT||"playwright");
const root=".millicent-data/", out=root+"phase8-1/";
mkdirSync(out,{recursive:true});
const db=new DatabaseSync(root+"wardrobe.sqlite",{readOnly:true});
const rows=db.prepare("SELECT g.*, f.assetKey, f.result, f.profile FROM Garment g JOIN GarmentFitting f ON f.garmentId=g.id ORDER BY g.id").all();
db.close();
const src=p=>'data:image/png;base64,'+readFileSync(p).toString("base64");
const base=src("assets/millicents-closet-assets/doll/base.png");
const mask=src("assets/millicents-closet-assets/doll/garment-visibility.png");
const phase=process.argv[2]||"current";
const browser=await chromium.launch({executablePath:process.env.STUDIO_BROWSER});
try{
  const page=await browser.newPage({viewport:{width:1240,height:900}});
  const thumb=(p,alt)=>'<img alt="'+alt+'" src="'+src(root+p)+'">';
  function preview(r){
    return '<section><img src="'+base+'"><img style="mask-image:url('+mask+');mask-size:100% 100%" src="'+src(root+'derived/'+r.assetKey)+'"></section>';
  }
  const css='<style>body{margin:0;background:#f7eddf;font:14px Georgia}article,main{display:flex;gap:4px;align-items:center;justify-content:center}article{height:445px;border-bottom:1px solid tan}article>img,article section{width:22%;height:100%;object-fit:contain}section{position:relative;overflow:hidden;background:#eacdb4}section img{width:100%;position:absolute;top:-15%}main{flex-wrap:wrap}aside{display:flex;width:300px;height:210px;border-bottom:1px solid tan}aside>img{width:86px;object-fit:contain}aside section{width:110px;height:100%}aside section img{top:-6%}</style>';
  const photo=r=>thumb('originals/'+r.originalKey,'photo');
  const cut=r=>thumb('derived/'+r.processedKey,'cutout');
  for(let i=0;i<rows.length;i+=16){
    await page.setContent(css+'<main>'+rows.slice(i,i+16).map((r,n)=>'<aside>'+(i+n)+photo(r)+cut(r)+preview(r)+'</aside>').join('')+'</main>');
    await page.screenshot({path:out+phase+'-review-'+i+'.png'});
  }
  const coats=rows.filter(r=>r.profile==="coat");
  for(let i=0;i<coats.length;i+=2){
    await page.setContent(css+coats.slice(i,i+2).map(r=>'<article>'+photo(r)+thumb('derived/'+r.maskKey,'mask')+cut(r)+preview(r)+'</article>').join(''));
    await page.screenshot({path:out+phase+'-coat-'+i+'.png'});
  }
  writeFileSync(out+phase+'-records.json',JSON.stringify(rows.map(({id,profile,subcategory,name,result},index)=>{
    const fit=JSON.parse(result);
    return {id,index,profile,subcategory,name,surface:fit.surface.method,construction:fit.constructionEvidence,landmarks:fit.targetLandmarks,review:fit.validation.quality.review};
  }),null,2));
} finally {await browser.close();}

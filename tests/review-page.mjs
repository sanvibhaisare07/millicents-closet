export const escape = x => String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
  .replaceAll('"',"&quot;").replaceAll("'","&#39;");
export const percent = n => Math.round(100*n)+"%";
export const number = n => String(n+1).padStart(3,"0");

// Fixed indices into the sorted Phase 7.3 snapshot. No discovery, matching or ranking.
export const selections = [
  [15,44,57],[42,33],[17,25,0],[5,26],[1,3,13],[2,4],[7,12],[8,20,6],[10,26],[11,44],
  [14,51,28],[16,46],[22,37,40],[23,12],[24,56],[27,25,9],[29,33],[30,3],[31,44],[32,51],
  [34,4],[35,20],[36,37],[38,26,0],[39,12],[41,46],[43,56],[45,44,6],[47,3],[48,20],
  [49,25],[50,33],[52,51],[54,56],[55,46,57],[18,9],[19,40],[21,28],[53],
];
export function reviewPage({real,curated,difficult=[],card,scoringVersion,shape=false,contextual=false}) {
  const rows=[...real,...difficult,...curated];
  const title=contextual?"Context studies":shape?"Silhouette studies":"Colour studies";
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>${title} · Millicent’s Closet</title>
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
.Skirt{clip-path:polygon(24% 0,76% 0,100% 100%,0 100%)}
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
.pair{display:flex;align-items:center;background:#f5eee6;border-radius:10px;min-height:174px}
.pair button{background:none;border:0;padding:0;width:50%;min-width:0}
.pair img{height:165px;cursor:zoom-in}
.pair small{width:50%}
dialog{border:0;border-radius:12px;background:#faf3eb}
dialog img{display:block;width:min(80vw,600px);height:75vh}
dialog::backdrop{background:#28151cc9}
@media(max-width:550px){.pair{flex-direction:column}.pair button{width:100%}.pair img{height:128px}.metrics{flex-wrap:wrap}.metrics div{flex-basis:30%}}
.contextual .pair button{width:100%}
.contextual .pair img{height:144px}
.contextual .pair{min-height:150px}
.contextual .metrics div{flex-basis:25%}
.contextual .metrics{flex-wrap:wrap;row-gap:10px}
.contextual .note{overflow-wrap:anywhere}
@media(min-width:1100px){.contextual main{grid-template-columns:repeat(2,1fr)}.contextual article{max-width:none}}
</style>
<body class="${contextual?"contextual":""}"><div class="brand">Millicent’s Closet &nbsp; / &nbsp; ${scoringVersion}</div>
<h1>${title}</h1>
<p>${contextual?"Compare A and B for the same pieces. W cards use local thumbnails. C cards use illustrative diagrams. A restriction takes priority over any score.":shape?"Compare individual garments and their separate avatar previews. S cases use diagrams and simulated states. All cases start unreviewed.":"Compare the palette with your own judgement."} Confidence reflects the available evidence. A dash means there is too little to score.</p>
<nav><select id="source" aria-label="Collection">
${real.length?'<option value="wardrobe">Wardrobe · '+real.length+'</option>':""}
<option value="cases">Curated · ${curated.length}</option><option value="outside">${contextual?"Constraints & trade-offs":shape?"Layering warnings":"Outside expected band"}</option>
${difficult.length?'<option value="difficult">Fitting failures · '+difficult.length+'</option>':""}
<option value="all">All selections</option></select>
<input type="search" id="find" placeholder="Find a case…" aria-label="Find a case">
<button id="save">Export judgements</button></nav>
<p id="summary" aria-live="polite"></p>
<main>${rows.map(card).join("\n")}</main>
<dialog><form method="dialog"><button>Close</button></form><img alt=""></dialog>
<script>
document.querySelectorAll(".pair button").forEach(b=>b.onclick=()=>{
  const box=document.querySelector("dialog"), image=b.querySelector("img");
  box.querySelector("img").src=image.src;
  box.querySelector("img").alt=image.alt;
  box.showModal();
});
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
  document.getElementById("summary").textContent=n+" shown · "+(${shape||contextual}?"Select an image to enlarge it.":source.value==="wardrobe"?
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
  link.href=url;link.download="${contextual?"context":shape?"silhouette":"colour"}-review.json";link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
</script></html>`;
}

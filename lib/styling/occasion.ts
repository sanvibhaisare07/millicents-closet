import { stylingContext, type Aesthetic } from "./proportion.ts";
import { normal, type Look, type Piece } from "./evidence.ts";
import { formalities, type Activity, type Formality, type Occasion, type StylingRequest, type StylePreferences } from "./request.ts";

const define=(name:string,activity:Activity,lo:number,hi:number,...styles:Aesthetic[]):Occasion=>
  ({name,activity,range:[formalities[lo],formalities[hi]],aesthetics:styles});
export const occasions:Record<string,Occasion>={
  college:define("college","study",1,3,"casual","academic","streetwear"),
  lectures:define("lectures","study",1,3,"casual","preppy"),
  library:define("a study session","study",0,3,"casual","academic"),
  outing:define("a casual outing","social",1,3,"casual","streetwear"),
  shopping:define("shopping","walking",1,3,"casual"),
  coffee:define("a coffee date","social",2,4,"casual","romantic"),
  brunch:define("brunch","social",2,4,"feminine","minimalist"),
  dinner:define("dinner","social",2,6,"classic","elegant"),
  date:define("a romantic date","social",2,6,"romantic","edgy"),
  houseParty:define("a house party","social",1,4,"party","streetwear"),
  eveningParty:define("an evening party","social",3,7,"party","elegant"),
  clubbing:define("clubbing","dancing",2,7,"party","edgy","y2k"),
  concert:define("a concert","dancing",1,5,"edgy","streetwear"),
  collegeFestival:define("a college festival","walking",1,5,"bohemian","party"),
  campus:define("a campus event","social",2,4,"preppy","academic"),
  presentation:define("a presentation","work",3,5,"tailored","preppy"),
  interview:define("an interview","work",4,6,"tailored","classic"),
  meeting:define("a professional meeting","work",3,5,"tailored","minimalist"),
  internship:define("an internship","work",3,5,"classic","preppy"),
  formal:define("a formal event","social",6,7,"elegant","tailored"),
  semiFormal:define("a semi-formal event","social",4,6,"classic","elegant"),
  family:define("a family gathering","social",2,5,"casual","vintage"),
  festive:define("a festive gathering","social",3,7,"vintage","elegant"),
  vacation:define("a vacation","walking",1,4,"bohemian","casual"),
  travel:define("travel","travel",1,3,"minimalist","sporty"),
  outdoor:define("outdoor activities","outdoors",1,3,"sporty","casual"),
  home:define("a relaxed day at home","rest",0,2,"casual"),
};
export const mean=(ns:(number|null)[])=>{
  const values=ns.filter((n):n is number=>n!=null);
  return values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):null;
};
export const score=(v:number)=>Math.round(Math.max(0,Math.min(v,100)));
const level=(v:string)=>formalities.findIndex(f=>normal(f)===normal(v));
export type FormalityRanges=Readonly<Record<string,readonly [Formality,Formality]>>;

export function formalityRange({item,shape:g,colour}:Piece,ranges:FormalityRanges={}) {
  const override=Object.entries(ranges).find(([label])=>normal(label)===g.label)?.[1];
  if(override) return override.map(level);
  const tag=level(item.styling?.formality?.value??"");
  let centre=tag>=0?tag:/lounge|sweatpants|pyjama/.test(g.label) ? .5 :
    /hoodie|jogger|sweatshirt|athletic|sport|leggings/.test(g.label)?1:
    /gown|evening|formal dress|tuxedo/.test(g.label)?6.5:
    /blazer|tailored|formal shirt|waistcoat/.test(g.label)?4.5:
    /jeans|denim|tee|shorts|tank top|t shirt|jersey/.test(g.label)?2:
    /blouse|shirt|cardigan|trouser|coat|skirt|dress|jumpsuit|corset/.test(g.label)?3.5:
    g.fit || g.structure || item.material?2.5:null;
  if(centre==null) return null;
  if(g.structure==="structured") centre+=.45;
  if(g.fit==="oversized" || colour.pattern==="graphic") centre-=.45;
  if(/satin|velvet|silk|brocade|lace|sequin/i.test(item.material??"")) centre+=1.2;
  if(g.length==="maxi" && g.category==="Dresses") centre+=.45;
  return [Math.max(0,centre-1.15),Math.min(7,centre+1.15)];
}
export function occasionFactors(look:Look,request:StylingRequest,p:StylePreferences,ranges?:FormalityRanges) {
  const event=typeof request.occasion==="string"?
    Object.hasOwn(occasions,request.occasion)?occasions[request.occasion]:undefined:request.occasion;
  const desired=request.aesthetics??p.aesthetics??[];
  const shapes=look.map(g=>g.shape);
  const matches=desired.map(style=>{
    const result=stylingContext(shapes,style);
    const tagged=look.some(g=>g.item.styling?.styleTags?.value.some(t=>normal(t)===style));
    return {style,score:tagged?Math.max(90,result.score??0):result.score,cues:result.aligned,tagged};
  });
  const aestheticCompatibility=mean(matches.map(m=>m.score));
  const levels=look.map(g=>formalityRange(g,ranges)).filter(r=>r!=null);
  const tailored=look.find(g=>g.item.category==="Outerwear" && g.shape.structure==="structured");
  const outline=levels.length?[0,1].map(i=>Math.min(7,levels.reduce((s,r)=>s+r[i],0)/levels.length+
    (tailored && levels.length>1 ? .35 : 0))):null;
  const targets=p.formality?.map(level)??[];
  const usual=mean(targets);
  const target=request.formality==="more formal"?[Math.min(7,(usual??3)+1)]:
    request.formality?[level(request.formality)]:event?event.range.map(level):targets;
  const distance=(n:number)=>outline?Math.max(0,outline[0]-n,n-outline[1]):0;
  const desiredLevels=event && !request.formality?formalities.map((_,i)=>i).filter(i=>i>=target[0] && i<=target[1]):target;
  const gap=desiredLevels.length && outline?Math.min(...desiredLevels.map(distance)):null;
  const belowRange=!!(outline && desiredLevels.length && outline[1]<Math.min(...desiredLevels));
  const formalityCompatibility=gap==null?null:score(94-24*gap);
  const activity=request.activity??event?.activity;
  const occasionParts:number[]=[];
  const tags=look.flatMap(g=>g.item.styling?.occasions?.value??[]).map(normal);
  if(event) {
    if(formalityCompatibility!=null) occasionParts.push(formalityCompatibility);
    if(tags.some(t=>t===normal(event.name) || (activity==="work" && t==="workwear") ||
      (request.time==="evening" && t==="evening wear"))) occasionParts.push(94);
    // Only use an occasion's own aesthetic hints when no personal style was requested.
    if(!desired.length && event.aesthetics?.length) {
      const best=Math.max(...event.aesthetics.map(style=>stylingContext(shapes,style).score??0));
      if(best) occasionParts.push(best);
    }
    if(activity==="work" && shapes.some(g=>g.neckline==="collared" || g.structure==="structured")) occasionParts.push(90);
    // A coverage cue is relevant to a dressier work brief only. It cannot veto an outfit.
    if(activity==="work" && belowRange && target[0]>=3 && shapes.some(g=>
      (g.category==="Tops" && g.length?.includes("crop")) || g.length==="shorts" || g.length==="mini"))
      occasionParts.push(48);
  }
  const occasionCompatibility=mean(occasionParts);
  return {event,activity,matches,outline,target,belowRange,formalityCompatibility,aestheticCompatibility,occasionCompatibility,
    raisedBy:tailored?.shape.label};
}

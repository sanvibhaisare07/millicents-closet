import { covers, normal, upper, type Look, type Piece } from "./evidence.ts";
import { mean,score } from "./occasion.ts";
import type {Activity,StylingRequest,StylePreferences} from "./request.ts";

export function warmth({item,shape:g}:Piece) {
  const tag=normal(item.styling?.estimatedWarmth?.value??"");
  const material=normal(item.material??"");
  if(g.bulky || /insulated/.test(tag)) return 95;
  if(/sweater|hoodie|sweatshirt|coat/.test(g.label) || /wool|fleece|knit/.test(material)) return 76;
  if(/cardigan|blazer|jacket/.test(g.label) || /moderately warm/.test(tag)) return 55;
  if(g.sleeveLength==="none" || /lightweight/.test(tag) || /sheer|linen|light/.test(material)) return 15;
  if(g.sleeveLength==="long") return 50;
  if(g.sleeveLength==="short" || /tee|shirt|blouse/.test(g.label)) return 30;
  return null;
}
export function climateFactors(look:Look,r:StylingRequest,p:StylePreferences,activity?:Activity) {
  const w=r.weather??{}, temp=w.feelsLikeC??w.temperatureC;
  if([temp,w.temperatureC,w.humidityPercent,w.windKph].some(n=>n!=null && !Number.isFinite(n)) ||
    (w.humidityPercent??0)<0 || (w.humidityPercent??0)>100 || (w.windKph??0)<0)
    throw new RangeError("Check the supplied weather measurements.");
  const [low,high]=p.comfortC??[18,25];
  const outdoors=r.setting!=="indoors" && r.setting!=="air-conditioned";
  const active=r.activityLevel==="high" || (!r.activityLevel && (activity==="dancing" || activity==="outdoors"));
  const effective=temp==null?null:temp+(w.feelsLikeC!=null?0:
    (temp>high-3 && (w.humidityPercent??0)>75?2:0)-(outdoors && (w.windKph??0)>22?3:0))+(active?2:0);
  const climate=r.setting==="air-conditioned" && temp==null?"cool":effective==null?w.conditions:
    effective>high?"hot":effective<low-7?"cold":effective<low?"cool":"mild";
  const coat=look.find(g=>g.item.category==="Outerwear");
  const base=look.find(g=>g.item.category==="Tops")??look.find(g=>g.item.category==="Dresses");
  const lower=look.find(g=>g.item.category==="Bottoms" || g.item.category==="Dresses");
  const core=base?warmth(base):null, layer=coat?warmth(coat):null;
  const airy=look.some(g=>/linen|mesh|lightweight|airy/i.test(g.item.material??"") ||
    (g.shape.looseness!=null && g.shape.looseness>=.7 && (warmth(g)??100)<=40));
  const removable=!!coat && r.setting==="mixed";
  const extension=lower?.shape.length;
  const warmthIndex=core==null && layer==null?null:score((core??0)+(layer??0)*
    (removable ? .28 : coat?.shape.opening==="open" ? .55 : .8)+
    (extension==="full" || extension==="maxi"?7:extension==="shorts" || extension==="mini"?-5:0));
  const weather:number[]=[],seasonal:number[]=[],comfort:(number|null)[]=[],practical:number[]=[];
  const suggestedAdjustments:string[]=[];
  if (climate && warmthIndex!=null) {
    const goal={hot:16,mild:41,cool:66,cold:95}[climate];
    weather.push(score(96-Math.abs(goal-warmthIndex)*1.22+(climate==="hot" && airy?6:0)));
    if(climate==="hot" && warmthIndex>55) suggestedAdjustments.push("Try a lighter layer or remove the outerwear in the heat.");
    if((climate==="cold" || climate==="cool") && warmthIndex<goal-28) suggestedAdjustments.push("Consider adding a warmer layer.");
    if(r.setting==="mixed" && climate==="hot") weather.push(removable && (layer??100)<75?94:62);
  }
  if(outdoors && w.rain) {
    weather.push(coat?74:47);
    suggestedAdjustments.push("Check rain protection separately. Appearance cannot establish water resistance.");
    if(extension==="maxi") practical.push(52);
  }
  if(outdoors && (w.windKph??0)>25) weather.push(coat?82:58);
  const observed=weather.length>0 || !!climate || w.rain!=null;
  if(r.season && r.season!=="unknown" && !observed) {
    const tags=look.flatMap(g=>g.item.styling?.seasons?.value??[]).map(normal);
    if(tags.some(t=>t===r.season)) seasonal.push(92);
    if(r.season==="transitional") seasonal.push(coat?85:68);
    if(["monsoon","rainy"].includes(r.season) && outdoors) seasonal.push(coat?78:55);
  }
  const movement=mean(look.map(g=>g.shape.looseness==null?null:g.shape.looseness>=.5?88:67));
  const sleeves=base?.shape.sleeveLength;
  for (const pref of p.comfort??[]) {
    switch(pref) {
      case "fitted":case "loose":
        comfort.push(mean(look.map(g=>g.shape.looseness==null?null:
          score(95-80*Math.abs(g.shape.looseness-(pref==="loose" ? .8 : .2))))));break;
      case "airy":comfort.push(airy?90:core==null?null:core>65?38:null);break;
      case "sleeveless":comfort.push(sleeves?sleeves==="none"?95:35:null);break;
      case "shorts":comfort.push(extension?extension==="shorts"?95:35:null);break;
      case "full-length":case "long-sleeves": {
        const yes=covers(look,pref);
        comfort.push(yes==null?null:yes?95:35);break;
      }
      case "long-wear":case "movement":case "travel":comfort.push(movement);break;
      case "outdoors":comfort.push(coat?88:64);break;
    }
  }
  for(const rule of p.coverage??[]) {
    const yes=covers(look,rule);
    comfort.push(yes==null?null:yes?95:35);
  }
  if(p.layering && p.layering!=="any") comfort.push((p.layering==="additional")===!!coat?95:35);
  if(activity==="travel" || activity==="walking" || active || activity==="study" || activity==="rest") {
    if(movement!=null) practical.push(movement);
    if(look.some(g=>g.shape.bulky) && active) practical.push(42);
    if(extension==="maxi" && active) practical.push(55);
  }
  if(r.setting==="mixed") practical.push(removable?92:66);
  return {climate,temperatureC:temp,warmthIndex,airy,removable,seasonSuperseded:!!r.season && observed,
    weatherCompatibility:mean(weather),seasonalCompatibility:mean(seasonal),comfortSuitability:mean(comfort),
    practicalitySuitability:mean(practical),suggestedAdjustments,
    missingWarmth:look.filter(upper).filter(g=>warmth(g)==null).map(g=>g.item.id)};
}

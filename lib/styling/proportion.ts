import avatar from "../fitting/avatar.json" with { type: "json" };
import { round } from "./colour.ts";
import type { Shape } from "./shape.ts";

type Cue = "relaxed"|"defined"|"tailoring"|"soft"|"crop"|"low"|"high"|"full"|"short"|"clean"|"detail"|"denim"|"sport"|"sharp"|"long";
const preferences = {
  casual:["denim","relaxed","clean"], minimalist:["clean","long","defined"],
  feminine:["defined","soft","high"], romantic:["detail","soft","full"],
  vintage:["high","detail","tailoring"], y2k:["crop","low","denim"],
  streetwear:["relaxed","full","sport"], preppy:["tailoring","short","clean"],
  classic:["tailoring","clean","high"], tailored:["tailoring","defined","clean"],
  academic:["tailoring","long","detail"], bohemian:["soft","long","full"],
  edgy:["sharp","defined","denim"], sporty:["sport","short","relaxed"],
  elegant:["long","soft","defined"], party:["short","sharp","detail"],
} satisfies Record<string,Cue[]>;
export type Aesthetic = keyof typeof preferences;
export const aesthetics=Object.keys(preferences) as Aesthetic[];

export function stylingContext(layers:Shape[], requested?:Aesthetic) {
  if (requested && !aesthetics.includes(requested)) throw new RangeError("Unknown aesthetic context");
  const cues=new Set<Cue>();
  for (const g of layers) {
    if (g.looseness!=null && g.looseness>=.7) cues.add("relaxed");
    if (g.looseness!=null && g.looseness<=.3) cues.add("defined");
    if (g.structure==="structured") cues.add("tailoring");
    if (g.structure==="soft" || g.details.includes("flowing")) cues.add("soft");
    if (g.length?.includes("crop") && g.category!=="Bottoms") cues.add("crop");
    if (g.rise==="high" || g.rise==="low") cues.add(g.rise);
    if (Math.max(g.torsoVolume??0,g.lowerVolume??0,g.sleeveVolume??0)>=.78) cues.add("full");
    if (g.length==="shorts" || g.length==="mini") cues.add("short");
    if (g.cut==="straight" || g.fit==="regular" || g.fit==="slim") cues.add("clean");
    if (g.cut==="peplum" || g.details.length || g.sleeve==="puff" || /corset/.test(g.label)) cues.add("detail");
    if (/denim|jeans/.test(g.label)) cues.add("denim");
    if (/hoodie|sweat|jogger|athletic|sport/.test(g.label)) cues.add("sport");
    if (/leather|corset/.test(g.label) || g.asymmetric) cues.add("sharp");
    if (["longline","maxi","midi","full"].includes(g.length??"")) cues.add("long");
  }
  const matches=(key:Aesthetic)=>preferences[key].filter(c=>cues.has(c));
  const best=Math.max(...aesthetics.map(k=>matches(k).length));
  const candidates=best>=2?aesthetics.filter(k=>matches(k).length===best):[];
  const detected=candidates.length===1?candidates[0]:null;
  const context=requested??detected;
  const aligned=context?matches(context):[];
  // Never award an automatic bonus for choosing our own best description.
  const score=requested && cues.size ? Math.min(98,58+aligned.length*14) : null;
  return {requested:requested??null,detected,candidates,context,aligned,cues:[...cues],score};
}

const a=avatar.landmarks;
const mean=(x:number,y:number)=>(x+y)/2;
export function hemPosition(g:Shape):number|null {
  const outer=g.category==="Outerwear";
  const tops=outer || g.category==="Tops";
  if (g.hemY!=null && g.hemY>.2 && g.hemY<1) return g.hemY;
  if (outer && /shrug|bolero/.test(g.label)) return a.upperAbdomen[1];
  const heights:Record<string,number>={
    "micro-cropped":mean(a.underbust[1],a.upperAbdomen[1]),
    cropped:tops?mean(a.upperAbdomen[1],a.waistCenter[1]):mean(a.kneeLeft[1],a.ankleLeft[1]),
    waist:a.waistCenter[1], regular:mean(a.navel[1],a.hipLeft[1]), hip:mean(a.hipLeft[1],a.fullHipLeft[1]),
    longline:outer?a.kneeLeft[1]:.47, mini:.54, shorts:.52, midi:.74, maxi:.88, full:.88,
  };
  return g.length ? heights[g.length]??null : null;
}
export function bandPosition(g:Shape) {
  if (g.waistY!=null && g.waistY>=.25 && g.waistY<=.45) return g.waistY;
  return g.rise ? {high:a.waistCenter[1],mid:a.navel[1],low:a.hipLeft[1]-36/avatar.height}[g.rise] : null;
}
export type Notes={positiveFactors:string[];potentialConflicts:string[];suggestedAdjustments:string[]};
export function proportions(layers:Shape[], notes:Notes) {
  const top=layers.find(g=>g.category==="Tops"), bottom=layers.find(g=>g.category==="Bottoms");
  const dress=layers.find(g=>g.category==="Dresses");
  const upper=top??dress, lower=bottom??dress;
  const {positiveFactors:good,potentialConflicts:risk,suggestedAdjustments:tips}=notes;
  let volumeCompatibility:number|null=null, proportionBalance:number|null=null;
  let lengthCompatibility:number|null=null, overlap:number|null=null;
  let waistRelation:"exposed"|"aligned"|"overlap"|"deep overlap"|null=null;
  const tuck=top && bottom ? (top.cut==="peplum" || top.asymmetric || top.structure==="structured" ||
    top.bulky || /corset|bustier|bodysuit/.test(top.label) || top.length?.includes("crop") ? "avoid" :
    /shirt|blouse|tee/.test(top.label) || top.structure==="soft" ? "possible" : null) : null;
  const x=upper?.torsoVolume, y=lower?.lowerVolume;
  if (upper && lower && x!=null && y!=null) {
    const single=upper===lower;
    const names=single?"The "+upper.label:"The "+upper.label+" and "+lower.label;
    if (Math.abs(x-y)>.4) {
      volumeCompatibility=92;
      good.push(single ? names+" changes volume between the bodice and the hem." :
        "The "+(x<y?upper:lower).label+" balances the fuller "+(x<y?lower:upper).label+".");
    } else if (x>=.7 && y>=.7) {
      volumeCompatibility=83;
      good.push(names+(single?" has":" share")+" a roomy line through both sections.");
    } else {
      volumeCompatibility=Math.abs(x-y)<.15?88:80;
      good.push(names+(single?" carries":" carry")+" a consistent line from torso to lower half.");
    }
  }
  if (upper && lower && upper.structure && lower.structure && upper.structure!==lower.structure) {
    volumeCompatibility=Math.max(volumeCompatibility??0,90);
    good.push("The "+upper.structure+" "+upper.label+" contrasts with the "+lower.structure+" "+lower.label+".");
  }
  if (upper?.sleeveVolume===1 && y!=null && lower) {
    proportionBalance=y>.7?78:89;
    good.push("The "+upper.sleeve+" sleeves "+(y>.7?"echo the fullness of ":"draw focus above ")+
      "the "+lower.label+".");
  }
  if (dress && dress.length && dress.lowerVolume!=null && !top) {
    proportionBalance??=dress.flare?90:84;
    good.push("The "+dress.length+" hem gives the "+dress.label+(dress.flare?" a widening outline.":" a defined lower edge."));
  }
  if (top && bottom) {
    const hem=hemPosition(top), band=bandPosition(bottom), end=hemPosition(bottom);
    if (hem!=null && band!=null) {
      overlap=round(hem-band);
      waistRelation=overlap<-.018?"exposed":overlap<=.018?"aligned":overlap>.085?"deep overlap":"overlap";
      lengthCompatibility={exposed:85,aligned:91,overlap:86,"deep overlap":76}[waistRelation];
      const waist=(bottom.rise?bottom.rise+"-rise ":"")+"waistband";
      if (waistRelation==="exposed") good.push("The "+top.label+" ends above the "+waist+", leaving a visible gap.");
      if (waistRelation==="aligned") good.push("The "+top.label+" hem meets the "+waist+".");
      if (waistRelation==="overlap") good.push("The "+top.label+" overlaps the "+waist+".");
      if (waistRelation==="deep overlap") risk.push("The "+top.label+" may conceal the "+waist+" of the "+bottom.label+".");
      if (top.cut==="peplum" && waistRelation==="aligned") {
        risk.push("The waistband may interrupt the peplum flare.");
        lengthCompatibility=71;
      }
      if (overlap>.035 && tuck==="possible") tips.push("Try a front tuck on the "+top.label+" to reveal the waistband.");
      if (overlap>0 && tuck==="avoid") tips.push("Leave the "+top.label+" untucked to preserve its construction.");
    }
    if (hem!=null && end!=null) {
      const reveal=end-hem;
      if (reveal<.085) {
        proportionBalance=55;
        risk.push("The "+top.label+" leaves little of the "+bottom.label+" visible.");
        tips.push("Try a shorter upper hem to show more of the "+bottom.label+".");
      } else {
        proportionBalance??=reveal>.32?90:82;
        good.push("The "+bottom.label+" extends clearly below the "+top.label+".");
      }
    }
  }
  return {proportionBalance,volumeCompatibility,lengthCompatibility,waistRelation,overlap,tuck};
}

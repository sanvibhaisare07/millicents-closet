import type { Notes } from "./proportion.ts";
import { bandPosition, hemPosition } from "./proportion.ts";
import type { Shape, ShapeInput } from "./shape.ts";

export function previewReadiness(items:readonly ShapeInput[]) {
  const layers=items.map(({id,fitting:f,warnings})=>{
    const available=f?.status==="ready" && !!f.asset && !f.needsInputChange;
    const messages=[...(warnings??[])];
    if (f?.message) messages.push(f.message);
    if (f?.failureKind) messages.push(f.failureKind);
    if (f?.status==="ready" && !available) messages.push("Preview asset missing or needs new input");
    return {id,status:f?.status??"unknown",available,warnings:[...new Set(messages)]};
  });
  const available=layers.every(l=>l.available);
  const warnings=layers.flatMap(l=>l.warnings.map(message=>({id:l.id,message})));
  const status=available ? warnings.length?"ready with warnings":"ready" :
    layers.some(l=>["failed","unsupported","unavailable","ready"].includes(l.status) && !l.available)?"unavailable":
    layers.some(l=>l.status==="unknown")?"unknown":"pending";
  return {status,available,warnings,layers};
}

function outerKind(g:Shape) {
  const name=g.label;
  if (/trench/.test(name)) return "trench";
  if (/puffer/.test(name)) return "puffer";
  if (/leather/.test(name)) return "leather";
  if (/denim/.test(name)) return "denim";
  if (/waistcoat/.test(name)) return "waistcoat";
  if (/vest/.test(name)) return "vest";
  if (/bolero/.test(name)) return "bolero";
  if (/shrug/.test(name)) return "shrug";
  if (/cardigan/.test(name)) return "cardigan";
  if (/blazer/.test(name)) return "blazer";
  if (/hoodie/.test(name)) return "hoodie";
  if (/coat/.test(name)) return "coat";
  if (g.length==="cropped") return "cropped jacket";
  return "jacket";
}
const average=(values:number[])=>values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):null;

export function layering(layers:Shape[],notes:Notes) {
  const top=layers.find(l=>l.category==="Tops"), dress=layers.find(l=>l.category==="Dresses");
  const base=top??dress, lower=dress??layers.find(l=>l.category==="Bottoms");
  const coat=layers.find(l=>l.category==="Outerwear");
  const kind=coat?outerKind(coat):null;
  const {positiveFactors:good,potentialConflicts:risk,suggestedAdjustments:tips}=notes;
  const open=coat?.opening==="open", closed=coat?.opening==="closed";
  const bib=!!top && !!dress;
  const bare=coat?.sleeveLength==="none";
  const short=kind==="shrug" || kind==="bolero" || coat?.length==="cropped";
  const chestCoverage=!coat?0:open ? (short ? .16 : .33) : closed ? (short ? .72 : .9) : coat.opening==="partial" ? .56 : null;
  const visibleRegions:string[]=[];
  const constructionWarnings:string[]=[];
  const scores:number[]=[], lengths:number[]=[], physical:number[]=[];
  let necklineCompatibility:number|null=null, sleeveCompatibility:number|null=null;
  if (bib) {
    visibleRegions.push("inner shoulders","bib");
    scores.push(85);
    good.push("The "+dress.label+" bib sits over the "+top.label+".");
  }
  if (coat && base) {
    const outer=coat.label;
    const rigid=coat.structure==="structured" || kind==="denim" || kind==="waistcoat";
    const snug=coat.looseness!=null && coat.looseness<=.3;
    const roomy=coat.looseness!=null && coat.looseness>=.7;
    if (open || coat.opening==="partial") {
      visibleRegions.push("inner front");
      scores.push(open?91:82);
      good.push("The "+coat.opening+" "+outer+" keeps "+(open?"the":"part of the")+" "+base.label+" front visible.");
    } else if (closed) {
      scores.push(80);
      visibleRegions.push("outer front");
      if (base.cut==="peplum" || base.asymmetric) {
        scores.push(58);
        risk.push("The closed "+outer+" may hide the "+base.label+" detail.");
      }
    }
    if (base.neckline && (coat.opening || rigid || coat.neckline)) {
      const neck=base.neckline;
      const high=["turtleneck","mock","collared"].includes(neck);
      const stacked=high && ["turtleneck","mock","collared"].includes(coat.neckline??"");
      const shoulder=["off-shoulder","one-shoulder","asymmetric","halter"].includes(neck);
      necklineCompatibility=stacked?60:high && kind==="blazer"?95:open?92:closed && shoulder?67:79;
      if (stacked) risk.push("The "+neck+" neckline and "+coat.neckline+" outer neck may crowd each other.");
      else if (high && kind==="blazer") good.push("The blazer lapels frame the "+neck+" neckline.");
      else if (open) good.push("The open "+outer+" reveals the "+neck+" neckline.");
      else if (closed && shoulder) risk.push("The closed "+outer+" may conceal the "+neck+" cut.");
      if (open || high) visibleRegions.push("inner neckline");
    }
    const wide=base.sleeveVolume===1, narrow=coat.sleeve==="narrow" || snug || (rigid && !roomy);
    const protrudes=base.sleeveLength==="long" && (coat.sleeveLength==="short" || coat.sleeveLength==="elbow");
    if (bare) {
      visibleRegions.push("inner sleeves or arms");
      if (base.sleeve) good.push("The sleeveless "+outer+" leaves the "+base.sleeve+" construction visible.");
    } else if (base.sleeve && (coat.sleeve || coat.sleeveLength || snug || rigid || roomy)) {
      sleeveCompatibility=protrudes?68:base.sleeveVolume===0?93:wide && narrow?64:wide && roomy?91:82;
      if (protrudes) {
        visibleRegions.push("inner cuffs");
        risk.push("Long inner sleeves will likely extend past the "+outer+" cuffs.");
        tips.push("Show both cuffs deliberately or use a longer outer sleeve.");
      }
      if (wide && narrow) {
        constructionWarnings.push("The "+base.sleeve+" sleeves may bunch inside the "+outer+".");
        tips.push("Allow more sleeve room or try a sleeveless layer.");
        physical.push(38);
      } else if (base.sleeveVolume===0 || roomy) physical.push(91);
    }
    const unusual=/off shoulder|one shoulder|cold shoulder|asymmetr/.test(
      [base.neckline,base.shoulder,base.sleeve].join(" ").replaceAll("-"," "));
    if (unusual && rigid) {
      constructionWarnings.push("The "+outer+" shoulder line may shift the "+base.label+" shoulder detail.");
      physical.push(50);
    }
    if (base.structure==="structured" && rigid && !roomy) {
      constructionWarnings.push("Both the "+base.label+" and "+outer+" hold their shape at the torso.");
      physical.push(open?66:48);
    }
    if ((base.bulky || (base.torsoVolume??0)>.78 || /sweater|sweatshirt/.test(base.label)) &&
        (snug || (rigid && !roomy) || (closed && kind==="puffer"))) {
      constructionWarnings.push("Check room for the "+base.label+" beneath the "+outer+" before fastening.");
      physical.push(snug?35:55);
    } else if (base.torsoVolume!=null && coat.looseness!=null) physical.push(roomy?90:80);
    if (kind==="puffer" && (lower?.lowerVolume??0)>.7) {
      scores.push(80);
      good.push("The padded jacket echoes the volume of the "+lower!.label+".");
    }
    if (kind==="hoodie" && base.neckline==="collared") {
      scores.push(69);
      risk.push("The hood can cover the shirt collar at the back.");
    }
    const edge=hemPosition(coat), end=lower?hemPosition(lower):null;
    const band=lower && !dress?bandPosition(lower):null;
    if (edge!=null && end!=null) {
      if (edge>=end-.02 && closed) {
        lengths.push(70);
        risk.push("The closed "+outer+" may conceal most of the "+lower!.label+".");
        tips.push("Wear the outer layer open if the lower hem should show.");
      } else if (edge<end-.02) {
        visibleRegions.push("lower hem");
        lengths.push(88);
        good.push("The "+lower!.label+" extends below the "+outer+".");
      }
    }
    if (band!=null && edge!=null && Math.abs(edge-band)<=.022) {
      lengths.push(95);
      good.push("The "+outer+" hem aligns with the "+(lower!.rise?lower!.rise+"-rise ":"")+"waistband.");
    }
    const innerHem=hemPosition(base);
    if (base===top && edge!=null && innerHem!=null && innerHem>edge+.045) {
      visibleRegions.push("inner hem");
      lengths.push(78);
      if (short) good.push("The short outer hem leaves a band of the "+base.label+" visible.");
    }
  }
  return {inner:base?.id??null,outer:coat?.id??null,kind,opening:coat?.opening??null,
    order:layers.map(g=>g.id),visibleRegions,estimatedChestCoverage:chestCoverage,
    necklineCompatibility,sleeveCompatibility,layeringCompatibility:average(scores),
    outerLength:average(lengths),physicalFeasibility:physical.length?Math.min(...physical):null,constructionWarnings};
}

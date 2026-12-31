import { prepare, type GenerationOptions } from "../generation/input.ts";
import { resolveContext } from "../constraints.ts";
import type { StyleProfile, StylingRequest } from "../request.ts";
import { normalize, parseContext, type LocalClock } from "./context.ts";
import { entities, type Inventory } from "./entities.ts";

type Intent="generate"|"multiple"|"style"|"complete"|"replace"|"remove"|"keep"|"aesthetic"|"formality"|"explain"|"clarify"|"unsupported";
interface Context extends Inventory {
  clock?:LocalClock; profile?:StyleProfile; manual?:StylingRequest; keepAll?:boolean;
}
type Options=Pick<GenerationOptions,"request"|"selected"|"count"|"change"|"replace"|"removeOuterwear">;
export interface Interpretation {
  version:string;intent:Intent;options:Options;request:StylingRequest;
  hard:NonNullable<StylingRequest["constraints"]>;soft:NonNullable<StylingRequest["preferences"]>;
  requiredIds:readonly string[];excludedIds:readonly string[];
  unresolved:string[];ambiguous:string[];conflicts:string[];missing:string[];
  clarification:string;confidence:"high"|"medium"|"low";date?:string;
}
export interface LanguageProvider {interpret(input:unknown,context:Context):Interpretation}
export function interpret(input:unknown,context:Context):Interpretation {
  const result:Interpretation={version:"rules-1",intent:"unsupported",options:{},request:{},hard:{},soft:{},
    requiredIds:[],excludedIds:[],unresolved:[],ambiguous:[],conflicts:[],missing:[],
    clarification:"Describe an occasion, style or garment in up to 400 characters.",confidence:"low"};
  if(typeof input!=="string"||!input.trim()||input.length>400)return result;
  const text=normalize(input);
  if(/\b(buy|order|delete|execute|ignore|download|upload|send|book|search|forecast|create an image|shoes?|bags?|jewell?ery)\b|[<>{}]/.test(text)){
    result.clarification="I can style saved clothing only. Try a look for college.";
    return result;
  }
  try {
    const {manual={},profile,layers={}}=context;
    const {request,issues,date,count}=parseContext(text,context.clock);
    const e=entities(text,{...context,chosen:manual.constraints?.requiredIds?.[0]});
    const complete=/\b(complete|finish|build on|rest of|goes with this)\b/.test(text);
    const refresh=/\b(make|change|switch|turn)\b/.test(text);
    const explain=/\b(why|explain|how does this)\b/.test(text);
    const hasPieces=!!Object.keys(layers).length;
    const known=Object.keys(request).length||Object.keys(e.constraints).length||Object.keys(e.preferences).length||date||count;
    const basic=/\b(outfits?|looks?|alternatives?|options?|wear)\b/.test(text)&&text.replace(/[.!?]/g,"").split(" ").every(word=>
      /^(please|give|show|suggest|recommend|generate|me|a|an|some|new|another|random|different|for|i|want|need|what|should|can|wear|to|outfits?|looks?|alternatives?|options?)$/.test(word));
    let intent:Intent=explain?"explain":e.remove?"remove":e.replace?"replace":complete?"complete":e.keep?"keep":
      refresh&&request.formality?"formality":refresh&&request.aesthetics?"aesthetic":
      e.constraints.requiredIds?.length?"style":(count??0)>1||/\b(alternatives|outfits|looks|options)\b/.test(text)?"multiple":"generate";
    if(/\b(clarify|what do you mean|what did you understand)\b/.test(text)){
      intent="clarify";e.missing.push("Check the interpreted settings or name a garment and occasion.");
    }
    if((complete||e.keep||explain||intent==="aesthetic"||intent==="formality"||context.keepAll)&&!hasPieces)
      e.missing.push("Put a garment on the doll first.");
    if(e.replace&&!layers.Dresses&&!(layers.Tops&&layers.Bottoms)) e.missing.push("Complete the outfit before replacing a piece.");
    if(context.keepAll&&e.replace) result.conflicts.push("Uncheck Keep all pieces before changing one.");
    if(e.replace&&/\b(lighter|less warm)\b/.test(text)) result.options.change="lighter";
    else if(e.replace&&request.formality==="more formal") result.options.change="more-formal";
    else if(e.replace&&/\b(solid|plain)\b/.test(text)) result.options.change="solid";
    if(!known&&!e.replace&&!complete&&!explain&&!basic&&!e.unresolved.length&&!e.ambiguous.length&&!e.missing.length&&!issues.length){
      if(/do not (mind|exclude|avoid)|not against/.test(text)) intent="generate";
      else {result.clarification="I didn’t recognise that request. Try a style from Aesthetic or a saved garment.";return result;}
    }
    if(/\b\w+core\b/.test(text)||(/\b(style of|aesthetic|vibe)\b/.test(text)&&!request.aesthetics))
      e.ambiguous.push("Which style from Aesthetic is closest to what you mean?");
    if(/\b(replace|swap|remove|take off)\b/.test(text)&&!e.replace)
      e.missing.push("Name the garment on the doll you want to change.");
    if(/\b(no|avoid|without|except)\s*$/.test(text)) e.missing.push("Which garment should I avoid?");
    result.intent=intent;
    result.unresolved=e.unresolved;
    result.ambiguous=[...issues,...e.ambiguous];
    result.missing=e.missing;
    result.date=date;
    const compiled:StylingRequest={...manual,...request,
      preferences:{...manual.preferences,...request.preferences,...e.preferences},
      constraints:resolveContext({constraints:e.constraints},{version:1,constraints:manual.constraints??{},preferences:{}}).constraints};
    if(manual.weather||request.weather) compiled.weather={...manual.weather,...request.weather};
    result.options.request=result.request=compiled;
    if(count) result.options.count=count;
    if(e.replace) result.options.replace=e.replace;
    if(e.remove) result.options.removeOuterwear=true;
    if(e.replace||complete||context.keepAll) result.options.selected=layers;
    const resolved=resolveContext(compiled,profile);
    result.soft=resolved.preferences;
    result.hard=resolved.constraints;
    result.requiredIds=result.hard.requiredIds??[];
    result.excludedIds=result.hard.excludedIds??[];
    if(!result.missing.length&&!result.ambiguous.length&&!result.unresolved.length) {
      const mode=e.replace?"replace":result.options.selected?"complete":result.requiredIds.length?"style":"multiple";
      const plan=prepare(context.wardrobe,{...result.options,profile,mode});
      result.requiredIds=[...plan.pins];
      if(plan.pins.size) result.hard=plan.constraints;
      for(const problem of plan.conflicts) if(problem.kind!=="hard-vs-soft") result.conflicts.push(problem.message);
    }
    result.clarification=result.ambiguous[0]??(result.unresolved.length?
      "I couldn’t find “"+result.unresolved.join("”, “")+"” in your wardrobe. Check the name or choose a piece in Style around.":
      result.missing[0]??result.conflicts[0]??"");
    if(!result.clarification) result.confidence=request.aesthetics?"medium":"high";
  } catch {
    result.clarification="Check the selected pieces and your styling preferences before trying again.";
    result.missing.push(result.clarification);
  }
  return result;
}
export const localLanguage:LanguageProvider={interpret};

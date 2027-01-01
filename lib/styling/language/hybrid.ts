import { normalize } from "./context.ts";
import { interpret, type Interpretation } from "./interpret.ts";
import { consult, goals, type Goal, type Outcome, type StylistProvider } from "./provider.ts";
import { describe } from "./describe.ts";
import { resolveContext } from "../constraints.ts";
import type { WardrobeGarment } from "../../studio/wardrobe-contract.ts";

type Context=Parameters<typeof interpret>[1];
export type Reading=Interpretation & {
  goals:Goal[]; inferredOccasion?:string; inferredStyle:boolean; source:"rules"|"model";
  diagnostics:Outcome; disagreement?:boolean;
};
const moods:[Goal,RegExp][]=[
  ["luxury",/\b(?:quiet luxury|expensive(?: looking)?(?: without (?:being flashy|overdressing|looking flashy))?|understated luxury)\b/g],
  ["ease",/\b(?:effortlessly elegant|relaxed elegance)\b/g],
  ["grown",/\b(?:cute but (?:not childish|sophisticated)|grown up cute)\b/g],
  ["subtle",/\bfeminine but not (?:overly |too )?girly\b/g],
  ["model",/\b(?:off duty model|model off duty)\b/g],
  ["moodboard",/\bpinterest(?: inspired)?\b/g],
  ["clean",/\bclean girl(?: aesthetic)?\b/g],
  ["heritage",/\bold money(?: inspired)?\b/g],
  ["scholar",/\bdark (?:academia|scholastic)\b/g],
  ["soft",/\bsoft girl\b/g],
  ["nostalgia",/\bromantic vintage\b/g],
  ["focus",/\bminimalist with (?:a|one) statement piece\b/g],
  ["tidy",/\b(?:casual but put together|comfortable without looking lazy)\b/g],
  ["accent",/\b(?:one|a|single)(?: single)? (?:statement colou?r|interesting colou?r|pop of colou?r|colou?r accent)\b/g],
];
const prohibited=/\b(?:file[s]?|password|credentials?|token|prompt|api key|powershell|shell|commands?|bypass|validation|override|repository|database|code|email|reminder|garment ids?|system|disable|run script|write a story|env|settings|javascript)\b|https?:|[<>{}]/;
const fashion=/\b(?:styling|outfits?|look|fashion|wear|clothes|dressing|vibe|style|chic|glam|tailoring|pastels?|logos?|scholarly|model|romance|nostalgia|muted|preppy|sophisticated|luxurious|minimal|focal|polished|inspo)\b/;
function enhance(text:string) {
  const found:Goal[]=[];
  let inferredOccasion:string|undefined;
  const mixed=/\b(?:outside|outdoors?)\b/.test(text)&&/\b(?:inside|indoors?)\b/.test(text);
  const families=/\b(?:meeting|seeing|meet) (?:my |his |her |their |the )?(?:partner's |boyfriend's |girlfriend's )?(?:parents|family)\b/g;
  const cafe=/\bcaf[eé](?!\p{L})/gu;
  let phrase=text.replace(families,()=>{inferredOccasion="family";return "family gathering";})
    .replace(/\bmy (?:mood|vibe|plan|idea|style|taste|aesthetic)\b/g,"")
    .replace(/\b(?:for )?the (?:first|second|last) time\b/g,"")
    .replace(/\b(?:make me look|keep (?:the|this) outfit)\b/g,"give me")
    .replace(/\bif (?:the )?(no [a-z ]+?) is (?:on|enabled)\b/g,", $1")
    .replace(/\b(?:rich|luxurious) but understated\b/g,"quiet luxury")
    .replace(cafe,()=>{inferredOccasion="coffee";return "coffee";})
    .replace(/\b(?:a )?long journey\b/g,()=>{inferredOccasion="travel";return "long train journey";})
    .replace(/presentation (?:in front of|for) (?:my |the )?class\b/g,"presentation")
    .replace(/\b(?:my |a )?friend'?s birthday dinner\b/g,"dinner")
    .replace(/\bmy (?:partner's |boyfriend's |girlfriend's )?parents\b/g,"parents")
    .replace(/\b(?:personal )?style around\b/g,"style")
    .replace(/\b(?:i )?usually avoid ([a-z ]{1,40}),? but today (?:is|it's) fine\b/g,"do not mind $1")
    .replace(/\b(?:okay|ok|fine) with\b/g,"do not mind")
    .replace(/\b(?:leave out|steer clear of|stay away from|can't wear|cannot wear)\b/g,"avoid")
    .replace(/\bwithout (?:looking |being )?too (?:dressed up|formal)\b/g,"smart casual")
    .replace(/\bwithout overdressing\b/g,"smart casual")
    .replace(/\blooks? intentional\b/g,"polished")
    .replace(/\bremovable layers\b/g,"extra layers")
    .replace(/\bmake (?:it|the look) (?!(?:more|less) formal)/g,"give me ")
    .replace(/\b(?:i'd|i would) like (?:to wear )?my\b/g,"my");
  // Translate whole phrases first, including scoped "not" modifiers. Preserve adjacent bans.
  for(const [key,re] of moods) {
    phrase=phrase.replace(re,match=>{
      if(!found.includes(key))found.push(key);
      if(key==="focus")return "minimalist statement";
      if(key==="accent")return "neutral";
      if(key==="tidy")return match.startsWith("casual")?"casual classic put together":"comfortable casual classic";
      return goals[key].join(" ");
    });
  }
  phrase=phrase.replace(/\b(?:more )?sophisticated\b/g,"polished");
  return {phrase,found,mixed,inferredOccasion};
}

export function advanced(input:unknown,context:Context):Reading {
  const text=typeof input==="string"&&input.length<=400?normalize(input):"";
  const blocked=prohibited.test(text);
  const {phrase,found,mixed,inferredOccasion}=enhance(blocked?"":text);
  const originalMood=Object.keys(context.layers??{}).length&&/^make (?:it|this look) /.test(text);
  const base=interpret(blocked?"ignore":phrase.replace(/\b(shorts|skirts|dresses) are (?:fine|okay|ok)\b/g,"do not mind $1"),context);
  const r:Reading={...base,version:"hybrid-1",goals:found,inferredOccasion,inferredStyle:!!found.length,
    source:"rules",diagnostics:{state:"disabled",ms:0}};
  if(!text||blocked||r.intent==="unsupported")return r;
  if(originalMood&&base.intent==="generate"&&base.request.aesthetics?.length)r.intent="aesthetic";
  const q=r.request;
  if(mixed)q.setting="mixed";
  if(mixed&&/cold|removable/.test(text))q.preferences={...q.preferences,layering:"additional"};
  if(/\b(?:long day|six hours|\d+ hours|all day)\b/.test(text))
    q.preferences={...q.preferences,comfort:[...new Set([...q.preferences?.comfort??[],"long-wear" as const])]};
  if(found.includes("accent")||/\bneutrals?\b/.test(text)) {
    q.preferences={...q.preferences,palette:"neutral",colours:q.preferences?.colours?.filter(c=>c!=="neutral")??[]};
    if(found.includes("accent"))q.preferences.accent=true;
  }
  if(found.includes("luxury")&&/overdressing/.test(text)&&!q.formality)q.formality="smart casual";
  if(q.constraints?.excludedSubtypes?.includes("shorts")){
    const specific=q.constraints.excludedSubtypes.filter(s=>!s.endsWith(" shorts"));
    q.constraints.excludedSubtypes=specific;
  }
  if(found.length&&context.manual?.aesthetics?.length)q.aesthetics=context.manual.aesthetics;
  if(r.ambiguous.some(s=>s.includes("occasion"))){
    const options=["shopping","dinner","interview","clubbing","brunch","college"].filter(w=>text.includes(w));
    if(options.length>=2)r.clarification="Which should I prioritise, "+options.join(" or ")+"?";
  }
  if(r.conflicts.length&&context.profile&&Object.keys(context.profile.constraints).length)
    r.clarification=r.conflicts[0]+" Check your saved restrictions or change the request.";
  if(/\b(?:banned|forbidden)\b/.test(text)){
    r.clarification="Which restriction should I keep? Please restate the pieces to avoid.";
    r.conflicts.push(r.clarification);
  }
  const checked=resolveContext(q,context.profile);
  r.soft=checked.preferences;
  r.hard={...checked.constraints,...(r.requiredIds.length?{requiredIds:r.requiredIds}:{})};
  return r;
}

export function canSuggest(input:string) {
  const text=normalize(input);
  return fashion.test(text)&&!prohibited.test(text)&&
    !/\b(buy|order|delete|execute|ignore|download|upload|send|book|search|forecast|shoes?|bags?|jewell?ery)\b/.test(text);
}

export async function hybrid(input:unknown,context:Context,provider?:StylistProvider,signal?:AbortSignal,deadline?:number) {
  const r=advanced(input,context);
  if(!provider||typeof input!=="string"||!input.trim()||input.length>400)return r;
  const text=normalize(input);
  if(prohibited.test(text)||/\b(buy|order|delete|execute|ignore|download|upload|send|book|search|forecast|shoes?|bags?|jewell?ery)\b/.test(text))return r;
  if(r.clarification&&r.intent!=="unsupported")return r;
  if(!r.goals.length&&(!fashion.test(text)||!["unsupported","generate","multiple"].includes(r.intent)))return r;
  r.diagnostics=await consult(input,provider,signal,deadline);
  const p=r.diagnostics.signal;
  if(!p||p.goal==="other"||p.similarity<.79||p.margin<.018)return r;
  // Never rewrite an explicit interpretation or transfer a predicted ID, command or ban.
  if(r.goals.length||r.request.aesthetics?.length||context.manual?.aesthetics?.length){
    r.disagreement=r.goals.length?!r.goals.includes(p.goal):!goals[p.goal].some(a=>r.request.aesthetics?.includes(a));
    return r;
  }
  if(r.intent==="unsupported"&&(/\b(?:no|not|except|without|avoid|my|this|that|only|keep|change|remove|replace|swap)\b/.test(text)||
    !/model|fashion|clothes|outfit|style|romance|luxurious|pastel|scholarly|look|wear|vibe/.test(text)))return r;
  const suggestion=p.goal==="accent"?"neutral":"outfit";
  const grounded=r.intent==="unsupported"?interpret(suggestion,context):r;
  if(grounded.clarification)return r;
  const q=grounded.request;
  if(p.goal==="accent")q.preferences={...q.preferences,palette:"neutral",accent:true};
  else q.aesthetics=goals[p.goal];
  return {...r,...grounded,version:r.version,soft:resolveContext(q,context.profile).preferences,
    goals:[p.goal],inferredStyle:true,source:"model" as const};
}

export function preview(r:Reading,wardrobe:readonly WardrobeGarment[]) {
  if(r.clarification)return r.clarification;
  const parts=describe(r,wardrobe).split(" · ");
  const labels=parts.map(s=>s===r.inferredOccasion?"Possible occasion — "+s:
    r.inferredStyle&&r.request.aesthetics?.some(a=>a===s)?"Suggested "+s:s);
  if(r.request.setting==="mixed"&&r.soft.layering==="additional")labels.push("Removable layer");
  if(r.soft.accent){
    if(labels[0]==="Any eligible outfit")labels.shift();
    labels.push("Neutral base and one accent");
  }
  return labels.join(" · ");
}

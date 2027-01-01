import { occasions } from "../occasion.ts";
import { aesthetics, type Aesthetic } from "../proportion.ts";
import type { StylingRequest, Comfort } from "../request.ts";

export interface LocalClock {localDate:string; timeZone:string}
export function browserClock(now=new Date()):LocalClock {
  const local=new Date(now.getTime()-now.getTimezoneOffset()*60000);
  return {localDate:local.toISOString().slice(0,10),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone};
}
export function normalize(input:string) {
  return input.normalize("NFKC").toLowerCase().replace(/[’‘]/g,"'").replace(/[-_](?=[a-z])/g," ")
    .replace(/\b(don'?t|do not)\b/g,"do not").replace(/\bi'?d rather\b/g,"rather")
    .replace(/\b(tmrw?|tomorow|tmw)\b/g,"tomorrow").replace(/\b(uni|university|coll?ge|colege)\b/g,"college")
    .replace(/\b(vintge|vintag)\b/g,"vintage").replace(/\bskrits?\b/g,"skirts")
    .replace(/\bdenims\b/g,"jeans").replace(/\btees?\b/g,"t shirt").replace(/\bcomfy\b/g,"comfortable")
    .replace(/\s+/g," ").trim();
}

// Consume specific phrases before their constituent words. Keys belong to the existing occasion registry.
const events:Record<string,string>={
  interview:"(?:internship |job |work )?interview",collegeFestival:"college fest(?:ival)?",
  houseParty:"house party",coffee:"coffee(?: date)?|cafe",dinner:"(?:family )?dinner(?: with (?:my )?family)?",
  date:"date(?: night)?",semiFormal:"semi formal event",formal:"formal event",campus:"campus(?: event)?",
  presentation:"(?:college |work )?presentation",meeting:"(?:work |business )?meeting",
  lectures:"lectures?",library:"library|study session",college:"college|classes|class(?:room)?",
  outing:"(?:going |hanging )?out with (?:my )?friends|outing|hangout",shopping:"shopping",
  brunch:"brunch",eveningParty:"(?:evening |birthday )?party",clubbing:"clubbing|the club",
  concert:"concert|gig",internship:"internship",family:"family (?:event|gathering|reunion)",
  festive:"festive(?: gathering)?",vacation:"vacation|holiday",travel:"travel(?:l?ing)?|train (?:ride|journey)|flight|road trip",
  outdoor:"outdoor (?:activities|event)|hiking|picnic",home:"home|staying in",
};
const styles:Partial<Record<Aesthetic,string>>={
  casual:"effortless|laid back",feminine:"cute|girly",classic:"polished|timeless",elegant:"classy|chic",
  minimalist:"understated|minimal|simple",vintage:"retro",bohemian:"boho",streetwear:"street style",
  party:"statement(?: outfit)?|bold",sporty:"athleisure",academic:"academia",
};
function relativeDate(delta:number,clock?:LocalClock) {
  if(!clock?.timeZone || !/^\d{4}-\d\d-\d\d$/.test(clock.localDate)) return;
  try {
    new Intl.DateTimeFormat("en",{timeZone:clock.timeZone});
    const date=new Date(clock.localDate+"T00:00Z");
    if(date.toISOString().slice(0,10)!==clock.localDate) return;
    date.setUTCDate(date.getUTCDate()+delta);
    return date.toISOString().slice(0,10);
  } catch {return;}
}
export function parseContext(text:string,clock?:LocalClock) {
  const request:StylingRequest={}, issues:string[]=[];
  let rest=text;
  const found=Object.keys(events).filter(key=>{
    const re=new RegExp("\\b(?:"+events[key]+")\\b","g");
    if(!Object.hasOwn(occasions,key)||!re.test(rest)) return false;
    rest=rest.replace(re," ");
    return true;
  });
  if(found.length>1) issues.push("Which occasion should I dress for?");
  else if(found.length) request.occasion=found[0];
  const mood=rest.replace(/\b(casual|tailored) (shorts|trousers)\b|\b(?:smart|business) casual\b/g,"");
  const looks=aesthetics.filter(key=>new RegExp("\\b(?:"+key+"|"+(styles[key]??key)+")\\b").test(mood));
  if(looks.length) request.aesthetics=looks;
  const tone=text.replace(/\bput together (?=an? |something|some |my |the |this )/g,"");
  if(/\b(business casual|smart casual|put together|not too formal|without (?:looking )?overdressed|less formal)\b/.test(tone))
    request.formality=text.includes("business casual")?"business casual":"smart casual";
  else if(/\bmore formal\b/.test(text)) request.formality="more formal";
  else if(/\b(semi formal|dressy)\b/.test(text)) request.formality="semi-formal";
  else if(/\bformal\b(?! (trousers|shirt))/.test(text)) request.formality="formal";
  const time=text.match(/\b(morning|afternoon|evening|night|tonight)\b/)?.[0];
  if(new Set([...text.matchAll(/\b(morning|afternoon|evening|night|tonight)\b/g)].map(m=>m[0]==="tonight"?"night":m[0])).size>1)
    issues.push("Which time of day should I dress for?");
  if(time) request.time=time==="tonight"?"night":time as StylingRequest["time"];
  const dates=new Set([...text.matchAll(/\b(day after tomorrow|tomorrow|today|tonight)\b/g)].map(m=>m[0]==="tonight"?"today":m[0]));
  const day=[...dates][0];
  const date=dates.size===1 ? relativeDate(day==="today"?0:day==="tomorrow"?1:2,clock):undefined;
  if(dates.size>1) issues.push("Choose one day for this outfit.");
  if(dates.size===1&&!date) issues.push("I need a local date and time zone to interpret that day.");
  if(/\b(air conditioned|a\/c|ac classroom)\b/.test(text)) request.setting="air-conditioned";
  else if(/\b(outside|outdoors?)\b/.test(text)) request.setting="outdoors";
  else if(/\b(inside|indoors?)\b/.test(text)) request.setting="indoors";
  const activity=text.match(/\b(walking|dancing|study|work|rest|travel|social)\b/)?.[0];
  if(activity) request.activity=activity as StylingRequest["activity"];
  else if(found.length===1) request.activity=occasions[found[0]].activity;
  const season=text.match(/\b(spring|summer|autumn|winter|monsoon)\b/)?.[0];
  if(season) request.season=season as StylingRequest["season"];
  const weather:NonNullable<StylingRequest["weather"]>={};
  const temp=text.match(/(-?\d+(?:\.\d+)?)\s*(?:degrees?\s*|°\s*)?(celsius|fahrenheit|c|f)\b|(-?\d+(?:\.\d+)?)\s*(?:degrees?\b|°)/);
  if(temp) weather.temperatureC=temp[2]?.startsWith("f")?Math.round((+temp[1]-32)*50/9)/10:Number(temp[1]??temp[3]);
  if(/\brain(?:ing|y)?\b/.test(text)) weather.rain=true;
  if(/\b(hot|sweltering)\b/.test(text)) weather.conditions="hot";
  if(/\b(cold|freezing|chilly)\b/.test(text)) {
    if(weather.conditions) issues.push("Is it hot or cold?");
    weather.conditions="cold";
  }
  if(Object.keys(weather).length) request.weather=weather;
  const comfort:Comfort[]=[];
  if(/\b(comfortable|all day|long journey|long train)\b/.test(text)) comfort.push("movement","long-wear");
  if(/\bprefer (?:a )?full length\b/.test(text)) comfort.push("full-length");
  if(/\b(loose|airy|breathable)\b/.test(text)) comfort.push(text.includes("loose")?"loose":"airy");
  if(comfort.length) request.preferences={comfort};
  if(/\b(warm|cosy|cozy|layered|extra layers|more layers|layer up|minimal layers|fewer layers)\b/.test(text))
    request.preferences={...request.preferences,layering:/minimal layers|fewer layers/.test(text)?"minimal":"additional"};
  const numeral=text.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|multiple|several|a few) (?:\w+ ){0,2}(?:options?|alternatives?|looks?|outfits?|recommendations?|ideas?)\b/)?.[1];
  const count=numeral?(/multiple|several|few/.test(numeral)?3:Number(numeral)||"zero one two three four five six seven eight nine ten".split(" ").indexOf(numeral)):undefined;
  if(count!==undefined&&(count<1||count>5)) issues.push("Choose between one and five outfits.");
  return {request,issues,date,count};
}

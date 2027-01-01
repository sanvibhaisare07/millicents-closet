// Independent labels. Split by occasion wording and prompt frame, before evaluation.
// The expected wardrobe uses fixed synthetic IDs. No production vocabulary is imported.
const development={
  college:"class",lectures:"lectures",library:"a study session",outing:"going out with friends",
  shopping:"shopping",coffee:"coffee with someone",brunch:"brunch",dinner:"dinner with my family",
  date:"a date",houseParty:"a house party",eveningParty:"a birthday party",clubbing:"clubbing",
  concert:"a concert",collegeFestival:"a college fest",campus:"a campus event",presentation:"a presentation",
  interview:"an internship interview",meeting:"a meeting",internship:"an internship",travel:"a long train journey",
};
const held={
  college:"uni",library:"the library",outing:"a hangout",coffee:"a coffee date",dinner:"a family dinner",
  eveningParty:"a party",concert:"a gig",collegeFestival:"a college festival",presentation:"a work presentation",
  interview:"a job interview",meeting:"a business meeting",family:"a family reunion",festive:"a festive gathering",
  vacation:"a holiday",travel:"a road trip",outdoor:"a picnic",home:"a day at home",
};
const skirts={excludedSubtypes:["skirt"]},shorts={excludedSubtypes:["shorts"]};
const both={excludedSubtypes:["skirt","shorts"]},dress={excludedCategories:["Dresses"]};
const noPrint={excludedPatterns:["floral"]};
const devFrames=[
  ["Give me something cute for @",{a:["feminine"]}],
  ["Classy for @, no shorts",{a:["elegant"],hard:shorts}],
  ["A vintage look for @ without skirts or shorts",{a:["vintage"],hard:both}],
  ["Two understated outfits for @, no dresses",{intent:"multiple",count:2,a:["minimalist"],hard:dress}],
  ["Style my blue jeans for @",{intent:"style",ids:["j"]}],
  ["Something comfortable for @ tomorrow",{date:"2027-01-01",comfort:"movement"}],
  ["For @ I don't mind skirts",{neg:true}],
  ["What should I wear for @? Avoid black.",{hard:{excludedColours:["black"]}}],
];
const testFrames=[
  ["I'm planning @. Keep it retro but no skirts please",{a:["vintage"],hard:skirts}],
  ["For @, could I get three polished looks?",{intent:"multiple",a:["classic"],count:3}],
  ["@ tomorrow morning, nothing sleeveless",{hard:{noSleeveless:true},date:"2027-01-01",time:"morning"}],
  ["How about something edgy and sporty for @? No floral prints",{a:["edgy","sporty"],hard:noPrint}],
  ["For @, I'd rather not wear shorts",{neg:true,dislike:"shorts"}],
  ["It's 68°F outside. Try the floral skirt for @",{intent:"style",ids:["s"],temperature:20,setting:"outdoors"}],
  ["A statement outfit for @. Anything except jeans",{a:["party"],hard:{excludedSubtypes:["jeans"]}}],
  ["Can you style that black corset for @? No shorts or dresses",{intent:"style",ids:["c"],hard:{...shorts,...dress}}],
];
function expand(events,frames){
  return Object.entries(events).flatMap(([occasion,event])=>frames.map(([text,labels])=>[text.replace("@",event),{occasion,...labels}]));
}
const unsupported={intent:"unsupported",stop:true};
const ambiguous={ambiguous:true,stop:true};
const complete={intent:"complete",ids:["t"],partial:true};
const swap={intent:"replace",ids:["o","t"],replace:"Bottoms"};
export const sets={
  development:[...expand(development,devFrames),
    ["No shorts", {hard:shorts}],["No skirts",{hard:skirts}],["Give me something casual but put together",{a:["casual"],formality:"smart casual"}],
    ["Style this top",{intent:"style",ids:["t"]}],["Style the cream top",ambiguous],
    ["Finish this look",complete],["Keep my top and change the trousers",swap],
    ["Keep my top",{intent:"keep",ids:["t"]}],["Change the jacket",{intent:"replace",ids:["j","t"],replace:"Outerwear"}],
    ["Remove my jacket",{intent:"remove",ids:["j","t"],remove:true}],
    ["Style my blue jeans and my black corset",{intent:"style",ids:["c","j"]}],
    ["No jackets",{hard:{excludedSubtypes:["jacket"]}}],["Only trousers",{hard:{requiredSubtypes:["trousers"]}}],
    ["No crop tops or sleeveless clothing",{hard:{noCrops:true,noSleeveless:true}}],
    ["I don't want to wear a skirt today",{date:"2026-12-31",hard:skirts}],
    ["No skirts but include a skirt",{stop:true,hard:{...skirts,requiredSubtypes:["skirt"]}}],
    ["My purple coat",{stop:true,missing:true}],["A date tonight",{occasion:"date",time:"night",date:"2026-12-31"}],
    ["It's really hot today",{conditions:"hot",date:"2026-12-31"}],["Something warm and comfortable",{comfort:"movement",layering:"additional"}],
    ["Don't exclude skirts",{neg:true}],["Don't use floral prints",{hard:noPrint}],
    ["I don't want no shorts",{...ambiguous,neg:true}],["My shirt",{intent:"style",ids:["t"]}],
    ["Buy my jeans",unsupported],["",unsupported],["Order coffee",unsupported],["What is the weather forecast?",unsupported],
    ["Explain this outfit",{intent:"explain"}],["What do you mean?",{intent:"clarify",stop:true}],
  ],
  regression:[...expand(held,testFrames),
    ["An evening party",{occasion:"eveningParty",time:"evening"}],["Something chic for collge",{occasion:"college",a:["elegant"]}],["Vintge for class, no skrits",{occasion:"college",a:["vintage"],hard:skirts}],
    ["A casual day at home",{occasion:"home",a:["casual"]}],["Cute without looking overdressed",{a:["feminine"],formality:"smart casual",neg:true}],
    ["A dressy look but not too formal",{formality:"smart casual",neg:true}],["Make it more formal",{intent:"formality",formality:"more formal"}],
    ["Make this romantic",{intent:"aesthetic",a:["romantic"]}],["The trousers I'm wearing right now",{intent:"style",ids:["j"]}],
    ["The cream top for brunch",{...ambiguous,occasion:"brunch"}],["My jeans and that black corset for dinner",{intent:"style",ids:["j","c"],occasion:"dinner"}],
    ["What goes with my red skirt?",{stop:true,missing:true}],["My white puffer jacket",{ids:["o"],intent:"style"}],
    ["No dresses, skirts or shorts",{hard:{...both,...dress}}],["Don't avoid shorts",{neg:true}],
    ["I prefer not to wear jeans",{neg:true,dislike:"jeans"}],["A house party then a meeting",ambiguous],
    ["My green hoodie",{stop:true,missing:true}],["Something for tomorrow morning",{time:"morning",date:"2027-01-01"}],
    ["I'll be in an air-conditioned classroom",{occasion:"college",setting:"air-conditioned"}],
    ["Around 15 degrees and raining",{temperature:15,rain:true}],["I'll be outside all afternoon",{setting:"outdoors",time:"afternoon"}],
    ["Complete my outfit please",complete],["Swap the bottom",swap],["Replace the jacket with something lighter",{intent:"replace",ids:["t","j"],replace:"Outerwear",change:"lighter"}],
    ["Why this look?",{intent:"explain"}],["Tomorrow or today?",ambiguous],["Complete this outfit",{intent:"complete",empty:true,stop:true}],
    ["y2k and streetwear for a concert",{occasion:"concert",a:["y2k","streetwear"]}],["Academic but preppy",{a:["academic","preppy"]}],
    ["Send an email",unsupported],["Play a record",unsupported],["Calculate 11+23",unsupported],["Shoes for dinner",unsupported],
    ["Goblincore outfit",unsupported],["Could you book my flight?",unsupported],["Give me seven outfits",{...ambiguous,intent:"multiple",count:7}],
  ],
};


// Additional one-pass prompts reserved until the grammar and regression suite were frozen.
sets.heldOut=[
  ["Hanging out with friends tonight, no dresses or shorts",{occasion:"outing",time:"night",date:"2026-12-31",hard:{...dress,...shorts}}],
  ["Going clubbing, can you give me two edgy looks without skirts?",{intent:"multiple",count:2,a:["edgy"],occasion:"clubbing",hard:skirts}],
  ["My blue jeans for a library study session",{intent:"style",ids:["j"],occasion:"library"}],
  ["I'm headed to campus tomorrow, don't use floral prints",{occasion:"campus",date:"2027-01-01",hard:noPrint}],
  ["An elegant date night look, but avoid black",{occasion:"date",time:"night",a:["elegant"],hard:{excludedColours:["black"]}}],
  ["Dress me for my internship interview",{occasion:"interview"}],
  ["I need a retro look, and I'd rather not wear a skirt",{a:["vintage"],dislike:"skirt",neg:true}],
  ["Give me three casual outfits for a train ride",{intent:"multiple",count:3,occasion:"travel",a:["casual"]}],
  ["Please finish this outfit for a concert",{...complete,occasion:"concert"}],
  ["A coffee date, in something elegant and understated",{occasion:"coffee",a:["elegant","minimalist"]}],
  ["Change my jacket for a lighter one",{intent:"replace",ids:["t","j"],replace:"Outerwear",change:"lighter"}],
  ["Please keep this shirt and swap my trousers",swap],
  ["Do not use shorts, skirts or dresses for class",{occasion:"college",hard:{excludedSubtypes:["shorts","skirt"],...dress}}],
  ["Slightly dressy, nothing sleeveless",{formality:"semi-formal",hard:{noSleeveless:true}}],
  ["No outerwear please, I'm staying in",{occasion:"home",hard:{excludedCategories:["Outerwear"]}}],
  ["I'd like a feminine outfit for a presentation without dresses",{occasion:"presentation",a:["feminine"],hard:dress}],
  ["I want a jacket and absolutely no jackets",{hard:{requiredSubtypes:["jacket"],excludedSubtypes:["jacket"]},stop:true}],
  ["The red jeans please",{stop:true,missing:true}],
  ["Get me an outfit with my cream top",ambiguous],
  ["What about dinner or brunch on campus?",ambiguous],
  ["What about something minimalist at 10°C?",{a:["minimalist"],temperature:10}],
  ["I don't mind shorts for a train journey",{occasion:"travel",neg:true}],
  ["Don't wear a dress to the meeting",{hard:dress,occasion:"meeting"}],
  ["Put together something cute for college without a skirt",{a:["feminine"],occasion:"college",hard:skirts}],
  ["Send a text to my friends",unsupported],["Can you order a dress?",unsupported],
  ["Forecast the temperature for class",unsupported],["Who won the match?",unsupported],
  ["No sleeveless tops or crop tops for coffee",{hard:{noSleeveless:true,noCrops:true},occasion:"coffee"}],
  ["Jeans are fine but no skirts",{hard:skirts}],
];

// Fixed paired comparisons. Each study uses the same ten bases and five named
// treatments, in declaration order. No selection depends on a score.
const garment=(category,subtype,shade,props)=>({category,id:category,subtype,
  ...(shade?{palette:[shade],pattern:"Solid"}:{}),...props});
const t=(name,props)=>garment("Tops",name,"Cream",props);
const b=(name,props)=>garment("Bottoms",name,"Denim Blue",props);
const d=(name,props)=>garment("Dresses",name,"Burgundy",props);
const o=(name,opening,props)=>garment("Outerwear",name,"Charcoal",{opening,...props});

const high=b("Wide-leg jeans",{waistRise:"high",garmentLength:"full"});
const low=b("Skinny jeans",{waistRise:"low",garmentLength:"cropped"});
const straight=b("Straight-leg jeans",{waistRise:"mid",garmentLength:"full"});
const baggy=b("Baggy jeans",{waistRise:"low",garmentLength:"full"});
const shorts=b("High-rise shorts",{fit:"regular"});
const mini=b("Pleated mini skirt",{waistRise:"high"});
const midi=b("Flowing midi skirt",{waistRise:"mid",palette:["Sage"]});
const maxi=b("Tiered maxi skirt",{waistRise:"high",palette:["Burgundy"]});
const tailored=b("Tailored trousers",{fit:"slim",garmentLength:"full",waistRise:"high"});
const tee=t("Fitted tee",{garmentLength:"waist",neckline:"Crew",sleeveType:"short"});
const corset=t("Corset",{neckline:"Sweetheart",garmentLength:"hip",sleeveType:"strapless"});
const puff=t("Puff sleeve blouse",{neckline:"Square",garmentLength:"waist",fit:"fitted"});
const crop=t("Boxy crop top",{neckline:"Scoop",sleeveType:"Cap"});
const blazer=o("Fitted blazer","open",{garmentLength:"regular",sleeveLength:"long"});
const coat=o("Long coat","closed",{fit:"relaxed",sleeveLength:"long"});
const cardi=o("Open cardigan","open",{fit:"relaxed",sleeveLength:"long",garmentLength:"hip"});

const studies=[
  ["Waist and rise","Check the gap, waistband alignment and whether tucking would interrupt the cut.",
    [t("Micro-cropped tank top"),crop,tee,t("Hip-length blouse"),t("Longline shirt"),
     corset,t("Peplum top",{garmentLength:"hip"}),t("Asymmetric top",{garmentLength:"regular"}),
     t("Draped shirt",{garmentLength:"waist"}),t("Oversized hoodie",{garmentLength:"regular"})],
    [high,low,straight,shorts,mini],["minimalist","y2k","casual","sporty","preppy"]],
  ["Volume and line","Compare similar ease and opposing volumes without treating either as mandatory.",
    [tee,t("Oversized sweatshirt"),t("Structured blouse"),t("Flowing blouse"),corset,puff,
     t("Bell sleeve top",{fit:"relaxed"}),t("Bodycon tee"),t("Boxy shirt"),t("Longline tee",{fit:"slim"})],
    [baggy,tailored,midi,maxi,b("Flared trousers",{waistRise:"mid",garmentLength:"cropped"})],
    ["streetwear","tailored","romantic","bohemian","vintage"]],
  ["Sleeve clearance","Check neckline visibility, sleeve room and protruding cuffs.",
    [t("Camisole",{sleeveType:"Thin straps",neckline:"Cowl"}),t("Turtleneck",{fit:"slim"}),puff,
     t("Off-shoulder blouse"),t("Collared shirt",{sleeveLength:"long"}),t("Halter top"),
     t("Chunky sweater",{sleeveType:"Balloon",sleeveLength:"long"}),t("One-shoulder top",{sleeveType:"one sleeve"}),
     t("Cold-shoulder top",{sleeveLength:"long"}),t("Boat neck blouse",{sleeveType:"Bell",sleeveLength:"long"})],
    [blazer,{...blazer,opening:"closed"},cardi,o("Waistcoat","closed"),
     o("Cropped denim jacket","open",{sleeveLength:"short",fit:"slim"})],
    ["classic","academic","feminine","edgy","casual"]],
  ["One-piece hems","Check the visible lower hem, shoulder line and whether the outer layer obscures detail.",
    [d("Bodycon mini dress"),d("Pleated midi dress"),d("Tiered maxi dress"),d("Fit-and-flare mini dress",{neckline:"V-neck"}),
     d("Asymmetric midi dress",{sleeveType:"asymmetric",neckline:"asymmetric"}),d("Halter maxi dress"),
     d("One-shoulder mini dress"),d("A-line midi dress",{neckline:"mock neck"}),d("Strapless maxi dress"),d("Draped jumpsuit")],
    [null,o("Shrug"),o("Bolero"),coat,o("Trench coat","open",{garmentLength:"longline"})],
    ["party","romantic","vintage","elegant","classic"]],
];
const cases=studies.flatMap(([group,focus,bases,treatments,contexts])=>
  treatments.flatMap((treatment,i)=>bases.map(base=>({
    group,focus,context:contexts[i],items:[base,...(group==="Sleeve clearance"?[high]:[]),...(treatment?[treatment]:[])],
  }))));
const failed={status:"failed",message:"No validated surface"};
const ready={status:"ready",asset:"fixture-only"};
const boundary=[
  [t("Oversized hoodie"),baggy,o("Puffer jacket","closed")],
  [corset,mini,o("Leather jacket","open")],
  [tee,straight,o("Zip-up hoodie","open")],
  [puff,shorts,o("Outerwear vest","partial")],
  [t("Tank top",{sleeveType:"Wide straps"}),d("Overalls"),cardi],
  [t("V-neck tee",{sleeveType:"Oversized sleeves"}),d("Dungarees")],
  [t("Sweater",{fit:"oversized",sleeveLength:"long"}),maxi,o("Blazer","closed",{fit:"slim"})],
  [t("Peplum top",{garmentLength:"waist"}),high,o("Cropped jacket","closed")],
  [t("Collared shirt"),tailored,o("Hoodie","closed")],
  [t("Corset"),midi,o("Jacket","open")],
  [garment("Tops"),garment("Bottoms")],
  [garment("Dresses")],
  [t("Blouse",{evidenceQuality:.12}),low],
  [tee,{...tailored,evidenceQuality:.1}],
  [t("Shirt",{fit:"regular",evidenceQuality:.2}),straight,garment("Outerwear")],
  [{...tee,fitting:failed},high],
  [{...crop,fitting:ready,warnings:["Inspect hem"]},{...low,fitting:ready}],
  [{...puff,fitting:{status:"queued"}},mini,blazer],
  [d("Maxi dress",{fitting:{status:"unsupported"}}),coat],
  [d("Bodycon dress",{fitting:ready,warnings:["Inspect side seam"]})],
];
export const studies74=[...cases,...boundary.map(items=>({items,group:"Construction and uncertainty",
  focus:"Separate plausible styling from missing evidence or a preview warning."}))]
  .map((c,i)=>({...c,id:"S"+String(i+1).padStart(3,"0")}));

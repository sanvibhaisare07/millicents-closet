// Fixed selections. Change the request, never search for a higher-scoring outfit.
import {occasions} from "../lib/styling/occasion.ts";
const garment=(category,subtype,colour,props)=>({category,id:category,subtype,
  ...(colour?{palette:[colour],pattern:"Solid"}:{}),...props});
const top=(name,colour,props)=>garment("Tops",name,colour,props);
const lower=(name,colour,props)=>garment("Bottoms",name,colour,props);
const coat=(name,colour,props)=>garment("Outerwear",name,colour,props);
const dress=(name,colour,props)=>garment("Dresses",name,colour,props);
const jeans=lower("Straight-leg jeans","Denim Blue",{waistRise:"high",garmentLength:"full"});
const blouse=top("Relaxed blouse","Cream",{sleeveLength:"long",garmentLength:"hip",material:"Light linen"});
const skirt=lower("Pleated midi skirt","Sage",{waistRise:"high"});
const looks=[
  [blouse,jeans],
  [top("Oversized hoodie","Grey"),lower("Sweatpants","Black",{fit:"relaxed"})],
  [top("Collared shirt","White",{sleeveLength:"long",fit:"regular"}),lower("Tailored trousers","Navy",
    {fit:"slim",garmentLength:"full"}),coat("Blazer","Navy",{opening:"open"})],
  [dress("Satin evening gown","Burgundy",{material:"Satin",garmentLength:"maxi",fit:"fitted"})],
  [top("Cropped tank top","Pink"),lower("Low-rise shorts","White")],
  [top("Camisole","Ivory"),skirt,coat("Cardigan","Cream",{opening:"open",fit:"relaxed"})],
  [top("Chunky sweater","Brown"),jeans,coat("Puffer jacket","Black",{opening:"closed"})],
  [dress("Floral midi dress","Sage",{pattern:"Floral",palette:["Sage","Cream"],silhouette:"flowing"})],
  [top("Fitted tee","White",{sleeveLength:"short",pattern:"Graphic"}),lower("Baggy jeans","Black",{waistRise:"low"})],
  [top("Corset","Black",{neckline:"Sweetheart"}),lower("Pleated mini skirt","Burgundy"),coat("Leather jacket","Black",{opening:"open"})],
];
const studies=Object.keys(occasions).flatMap(occasion=>looks.map(items=>({
  items,request:{occasion},group:occasions[occasion].name,
})));
const profile=(preferences={},constraints={})=>({version:1,preferences,constraints});
const edges=[
  [4,{weather:{temperatureC:35,humidityPercent:81},setting:"outdoors"}],
  [4,{weather:{temperatureC:5,windKph:28},setting:"outdoors"}],
  [6,{constraints:{requiredIds:["Outerwear"]},weather:{temperatureC:35}}],
  [6,{weather:{temperatureC:5,feelsLikeC:-2},season:"summer"}],
  [5,{setting:"mixed",weather:{conditions:"hot"}}],
  [5,{setting:"air-conditioned"}],
  [3,{weather:{rain:true},setting:"outdoors",season:"monsoon"}],
  [1,{season:"unknown",weather:{}}],
  [0,{occasion:"college",aesthetics:["feminine","streetwear"]}],
  [7,{aesthetics:["vintage","minimalist"]}],
  [0,{},profile({colours:["Cream"],silhouettes:["relaxed"],rises:["high"]})],
  [0,{},profile({dislikedColours:["Cream"],silhouettes:["fitted"],rises:["low"]})],
  [0,{preferences:{colours:["Black"]}},profile({colours:["Cream"]})],
  [5,{constraints:{excludedSubtypes:["skirt"]}}],
  [5,{preferences:{subtypes:["skirt"]}},profile({},{excludedSubtypes:["skirt"]})],
  [3,{constraints:{excludedCategories:["Dresses"]}}],
  [4,{constraints:{noCrops:true,noSleeveless:true}}],
  [9,{constraints:{excludedColours:["Black"]}}],
  [0,{constraints:{requiredIds:["Bottoms"]}}],
  [0,{constraints:{requiredIds:["Bottoms"]}},profile({},{excludedIds:["Bottoms"]})],
  [0,{constraints:{requiredIds:["missing"]},inventory:looks[0]}],
  [0,{constraints:{requiredSubtypes:["jacket"],excludedCategories:["Outerwear"]}}],
  [1,{occasion:"formal",inventory:looks[1]}],
  [2,{occasion:"travel",activityLevel:"high",preferences:{comfort:["long-wear","movement"]}}],
  [0,{formality:"more formal"},profile({formality:["casual"]})],
  [[top(),lower()],{constraints:{coverage:["no-midriff"]},weather:{conditions:"cold"}}],
  [[blouse,{...jeans,evidenceQuality:.18}],{constraints:{excludedSubtypes:["skirt"]}}],
  [[{...blouse,fitting:{status:"failed",message:"Check the hem"}},jeans],{occasion:"presentation"}],
  [[{...blouse,colourConfidence:.1},jeans],{constraints:{excludedColours:["Black"]}}],
  [7,{season:"transitional",preferences:{layering:"minimal",coverage:["full-length"]}}],
];
export const contextualCases=[...studies,...edges.map(([base,request,profile])=>({
  items:Array.isArray(base)?base:looks[base],request,profile,group:"Preferences and conditions",
}))].map((row,i)=>({...row,id:"C"+String(i+1).padStart(3,"0")}));

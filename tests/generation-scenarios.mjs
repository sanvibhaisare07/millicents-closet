// Fixed ordinals in the 58-item snapshot sorted by ID. Never store private IDs or images in Git.
// Each row has three tops, one skirt, one non-skirt bottom, a dress and a jacket/coat.
export const capsules=[
  [31,15,8,12,4,19,28],[23,1,45,25,3,53,9],[27,16,11,20,26,18,0],
  [24,30,42,37,51,21,13],[29,7,35,46,33,19,57],[48,2,39,56,44,53,6],
  [10,36,55,25,4,21,40],[14,32,43,20,3,18,28],[38,47,52,37,26,19,9],
  [41,50,34,12,51,53,0],[22,49,17,56,33,21,57],[5,54,15,46,44,18,6],
  [31,35,23,37,3,19,13],[8,42,27,25,51,53,28],[29,45,48,56,4,21,9],
];

// Editorial alternatives are review prompts. The assertions below use only objective properties.
export function scenarios([top,b,,skirt,bottom,dress,outer]) {
  const context=(title,request,expect)=>({title,options:{request},expect});
  const rules=(title,constraints,expect,options={})=>({...context(title,{constraints},expect),
    options:{request:{constraints},...options}});
  const style=(name,expect)=>context(name,{aesthetics:[name.toLowerCase()]},expect);
  const chosen={Tops:top,Bottoms:skirt};
  const partial={mode:"complete",selected:{Bottoms:bottom}};
  const previewCase=partial;
  return [
    {title:"Everyday rotation",options:{diversity:1},expect:"Offer different bases. Either separates or a dress can lead."},
    context("College",{occasion:"college"},"Look for easy movement and practical layers. Jeans or a simple skirt can work."),
    context("Interview",{occasion:"interview"},"Prefer tailored separates or a restrained dress. Note any casual compromise."),
    context("Evening party",{occasion:"eveningParty",time:"evening"},"A slip dress or a statement top with a plain bottom is plausible."),
    context("Casual outing",{occasion:"outing"},"A relaxed top and non-skirt bottom or a day dress should feel easy."),
    context("Romantic date",{occasion:"date"},"Consider a dress or soft separates. Check coverage and comfort."),
    context("Hot afternoon",{weather:{temperatureC:34},setting:"outdoors",season:"summer"},"Prefer light coverage. Check any coat for a heat warning."),
    context("Cold afternoon",{weather:{temperatureC:3},setting:"outdoors",season:"winter"},"Look for a warm layer or explicit limitations on warmth."),
    rules("Add a layer",{requiredCategories:["Outerwear"]},"Keep the jacket or coat over either complete base."),
    style("Vintage","Consider a skirt with a blouse, or a dress under a structured coat."),
    style("Y2K","A tank with a denim bottom or a slip dress can evoke the period."),
    style("Streetwear","Consider relaxed separates or an outer layer with visible structure."),
    style("Minimalist","Prefer a quiet palette or one uncomplicated piece."),
    style("Feminine","Consider a skirt or dress, or soft details on a top."),
    rules("Style the first top",{requiredIds:[top]},"Pair the fixed top with either bottom, with or without outerwear.",{mode:"style"}),
    rules("Keep the skirt look",{requiredIds:[top,skirt],excludedCategories:["Outerwear"]},"Only the original two pieces are acceptable."),
    rules("No skirts",{excludedSubtypes:["skirt"]},"A non-skirt bottom or a dress is fine. Abstain on unknown bottoms."),
    rules("No dresses",{excludedCategories:["Dresses"]},"Only separates, with the jacket optional."),
    rules("Avoid black",{excludedColours:["Black"]},"Reject black even as a secondary shade. Allow abstention if uncertain."),
    {title:"Finish the non-skirt look",options:partial,expect:"Keep the second bottom and add any of the three tops."},
    {title:"Swap only the top",options:{mode:"replace",replace:"Tops",selected:chosen},
      expect:"Retain the skirt and choose the second or third top. No jacket."},
    {title:"Preference conflict",options:{profile:{version:1,preferences:{},constraints:{excludedIds:[top]}},
      request:{constraints:{requiredIds:[top]}}},limited:true,expect:"Explain why a required and excluded piece cannot be included."},
    {title:"Style despite a missing fit",options:previewCase,failed:[top,b],expect:"Keep all three tops in consideration. Warn on missing assets."},
    {title:"Require fitted assets",options:{...previewCase,preview:"require"},failed:[top,b],
      expect:"Only the third top with the non-skirt bottom can render. The jacket is optional."},
    {title:"Neutral preference",options:{profile:{version:1,preferences:{palette:"neutral"},constraints:{excludedIds:[outer]}},
      request:{preferences:{comfort:["movement"]}}},expect:"Prefer neutrals and movement. Exclude the outer layer."},
    rules("Layer the dress",{requiredCategories:["Outerwear"]},"Keep the dress and add the single outer layer.",
      {mode:"complete",selected:{Dresses:dress}}),
    {title:"Another combination",options:{mode:"alternative",selected:chosen},expect:"Skip the exact original combination."},
    {title:"No usable preview",options:{...previewCase,preview:"require"},failed:[bottom],limited:true,
      expect:"Report the locked bottom's missing preview. Never switch it."},
  ];
}

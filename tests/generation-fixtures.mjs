// Synthetic metadata only. No image is created or fetched.
const descriptions=[
  ["Tops","Fitted tee","waist","short"],["Bottoms","Straight jeans","full","high"],
  ["Outerwear","Blazer","regular","long"],["Tops","Relaxed blouse","hip","long"],
  ["Bottoms","Pleated mini skirt","mini","mid"],["Dresses","Midi dress","midi","long"],
  ["Tops","Cropped tank top","cropped","sleeveless"],["Bottoms","Wide-leg trousers","full","high"],
  ["Outerwear","Cardigan","hip","long"],["Tops","Oversized hoodie","hip","long"],
  ["Bottoms","Shorts","shorts","low"],["Tops","Fitted corset","waist","strapless"],
  ["Dresses","Jumpsuit","full","short"],["Outerwear","Puffer jacket","regular","long"],
  ["Bottoms","Tailored trousers","full","high"],["Tops","Collared shirt","waist","long"],
  ["Bottoms","Flowing maxi skirt","maxi","mid"],["Tops","Chunky sweater","regular","long"],
  ["Outerwear","Denim jacket","cropped","long"],["Tops","Camisole","hip","thin straps"],
];
const shades=["White","Navy","Charcoal","Cream","Sage","Burgundy","Pink","Black","Denim Blue",
  "Grey","Red","Olive","Brown","Blue","Lilac","Emerald","Rust","Beige","Ivory"];
export function wardrobe(size,seed=0) {
  return Array.from({length:size},(_,i)=>{
    const [category,subtype,garmentLength,detail]=descriptions[i%descriptions.length];
    const id="g"+String(i).padStart(3,"0");
    const index=(i*7+Math.floor(i/20)*3+seed*5)%shades.length;
    const print=(i+seed)%7===0;
    return {id,category,subtype,garmentLength,
      ...(category==="Bottoms"?{waistRise:detail}:{sleeveType:detail}),
      ...(category==="Outerwear"?{opening:i%3?"open":"closed"}:{}),
      palette:print?[shades[index],shades[(index+5)%shades.length]]:[shades[index]],
      pattern:print?i%2?"Floral":"Stripe":"Solid",
      fitting:i%6?{status:"ready",asset:"fixture:"+id}:{status:"failed",message:"Inspect fit"}};
  });
}

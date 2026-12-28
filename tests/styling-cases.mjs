// Fixed editorial selections. No engine import, ranking, randomisation or outcome-based filtering.
// Each row is top bottom [outerwear], or /one-piece [outerwear].
// + and - prefixes specify open and closed outerwear. ? is missing colour.
const print = (pattern, names, shares, scale, density, contrast) => ({
  pattern, palette:names.map((name,i)=>({name,proportion:shares[i]})),scale,density,contrast,
});
const patterns = {
  garden:print("Floral",["Cream","Burgundy","Sage"],[.63,.23,.14],.48,.48,.55),
  bloom:print("Floral",["Cream","Sage","Burgundy"],[.61,.25,.14],.4,.45,.6),
  rose:print("Floral",["Black","Pink","Olive"],[.6,.24,.16],.88,.95,.92),
  buds:print("Floral",["Navy","Ivory","Blush"],[.69,.19,.12],.14,.48,.5),
  sailor:print("Stripes",["Ivory","Navy"],[.62,.38],.25,.55,.88),
  stripe:print("Striped",["White","Black"],[.55,.45],.8,.95,.98),
  pin:print("Pinstripe",["Charcoal","Grey"],[.86,.14],.08,.38,.25),
  spot:print("Polka dots",["Black","White"],[.77,.23],.17,.5,.88),
  dots:print("Polka dots",["White","Red"],[.52,.48],.84,.95,1),
  tartan:print("Plaid",["Burgundy","Navy","Sage","Cream"],[.43,.32,.14,.11],.35,.62,.55),
  gingham:print("Checks",["White","Blue"],[.52,.48],.8,.94,.97),
  window:print("Checks",["Navy","Cream"],[.82,.18],.78,.42,.65),
  leopard:print("Animal print",["Camel","Chocolate","Black"],[.56,.31,.13],.35,.72,.78),
  zebra:print("Animal print",["Black","White"],[.54,.46],.76,.92,.95),
  diamonds:print("Geometric",["Grey","Burgundy","Cream"],[.52,.25,.23],.65,.72,.66),
  arcade:print("Graphic print",["Black","Red","Yellow"],[.68,.2,.12],.8,.86,.94),
  ink:print("Abstract",["Denim Blue","Teal","Cream","Black"],[.5,.25,.17,.08],.75,.8,.74),
  collage:print("Mixed",["Red","Orange","Blue","Black"],[.32,.31,.2,.17],.78,.98,.95),
  block:print("Colour-blocked",["Red","Blue","Yellow"],[.48,.35,.17],.9,.6,.85),
  fleck:print("Graphic",["Black","White","Red"],[.88,.09,.03],.3,.2,.85),
  missing:{pattern:"Floral",palette:["Cream"]},
  vague:{palette:["Navy","Ivory"]},
  low:{palette:["Olive"],pattern:"Solid",colourConfidence:.18},
  faded:{palette:["Blue","Cream"],pattern:"Stripe",colourConfidence:.25,patternConfidence:.2},
  corrected:{palette:["Black"],pattern:"Graphic",confirmed:{primary:"Burgundy",pattern:"Solid"}},
  "?":{palette:[]},
};
const special = {denim:"Denim Blue",sky:"Sky Blue",forest:"Forest Green",dusty:"Dusty Rose",
  R:"#F00018",G:"#00C342",B:"#003AFC",cyan:"#00DCF6",lime:"#A3F000",violet:"#7300EE",
  mint:"#B5E3CB",ice:"#BED9FF",peach:"#FFD3BB",butter:"#FCE8A8",stone:"#C2B9AC"};
function garment(code,category) {
  const opening = code.startsWith("+") ? "open" : code.startsWith("-") ? "closed" : undefined;
  const key = code.replace(/^[+\/-]/,"");
  const base = patterns[key] ?? {palette:[special[key] ?? key],pattern:"Solid"};
  return {id:category,category,...base,opening,...(key==="denim" && category==="Bottoms"?{subtype:"Jeans"}:{})};
}
function selection(line) {
  const [first,second,third] = line.split(" ");
  if (first.startsWith("/")) return [garment(first,"Dresses"),...(second?[garment(second,"Outerwear")]:[])];
  return [garment(first,"Tops"),garment(second,"Bottoms"),...(third?[garment(third,"Outerwear")]:[])];
}

// Subjective hypotheses are deliberately broad. Never assert that a particular score is correct.
export const expectations = {cohesive:[75,100], exploratory:[50,84], challenging:[0,70], incomplete:null};
const groups = [
  ["Everyday neutrals","cohesive","A quiet foundation should let the lighter or darker layer define the outline.",[
    "Black White","Cream Black","Ivory Charcoal","Grey White","Black Beige",
    "White Navy","Cream Navy","Navy Grey","Beige Brown","Cream Chocolate"]],
  ["Close tones","cohesive","Related hues should carry the look even when the edges are soft.",[
    "Ivory Cream","Beige Camel","Tan Chocolate","Lilac Lavender","Blue Navy",
    "Blush dusty","Burgundy Maroon","Charcoal Grey","Sage Olive","Teal Turquoise"]],
  ["Grounded colour","cohesive","Brown and natural greens can connect warm and cool surfaces.",[
    "Olive Cream","Sage Beige","Chocolate Olive","Camel forest","Rust Brown",
    "Sage Chocolate","Beige Olive","Tan Rust","Burgundy Brown","Cream Olive +Camel"]],
  ["Denim foundations","cohesive","The denim layer should support both a clear accent and a washed colour.",[
    "Black denim","White denim","Burgundy denim","Olive denim","Sage denim",
    "Cream denim","Brown denim","Pink denim","sailor denim","rose denim"]],
  ["Soft tints","cohesive","Light colours can relate by value even across hue families.",[
    "mint Lavender","ice peach","Blush mint","butter Lilac","sky White",
    "Lavender Ivory","peach Beige","mint Cream","Blush ice","Lilac Grey"]],
  ["Jewel and shadow","exploratory","Deep dyes can enrich a dark base or disappear into it depending on lighting.",[
    "Burgundy Charcoal","Emerald Navy","Black Chocolate","Black Navy","Purple Teal",
    "forest Burgundy","Burgundy dusty","Navy Maroon","Teal Chocolate","Black forest"]],
  ["Adjacent hues","exploratory","A gentle hue transition can work without a neutral base.",[
    "Red Orange","Orange Yellow","Yellow lime","Teal Blue","Blue Purple",
    "Pink Red","Olive Mustard","Rust Orange","Purple Burgundy","Emerald Teal"]],
  ["Opposite hues","exploratory","Opposite hues can feel crisp or compete when equally saturated.",[
    "Orange Blue","R cyan","Purple Yellow","Burgundy Sage","B Orange",
    "Pink Green","Rust Teal","Emerald Red","sky Camel","Burgundy mint"]],
  ["Bold fields","challenging","Several large saturated areas compete for attention. Deliberate blocking may still work.",[
    "R G -violet","R cyan -Yellow","B Orange -lime","G violet -Orange","R Blue -Yellow",
    "violet lime -cyan","Yellow B -Red","Orange cyan -Purple","block Red -B","R G +Orange"]],
  ["Colour punctuation","cohesive","One brighter area against quieter layers should provide focus.",[
    "Red Black","Emerald Ivory","Yellow Navy","Orange Charcoal","Purple Cream",
    "Teal White","Black Grey +Red","White Black +Emerald","Navy Grey +Yellow","Beige Chocolate +Orange"]],
  ["Print and plain","cohesive","A quiet second garment gives the print room and may echo a supporting shade.",[
    "garden Burgundy","bloom Sage","bloom Burgundy","sailor Navy","spot White",
    "leopard Chocolate","diamonds Grey","ink Cream","tartan Navy","arcade Black"]],
  ["Pattern below","cohesive","A solid upper layer can pick up a colour from the lower print.",[
    "Cream garden","Black zebra","Navy buds","Burgundy diamonds","White gingham",
    "Grey pin","Tan leopard","Ivory sailor","Red arcade","denim ink"]],
  ["Layered echoes","exploratory","Scale changes and repeated shades may connect two prints.",[
    "sailor window","spot stripe","rose spot","buds window","bloom tartan",
    "pin diamonds","sailor buds","tartan garden","ink sailor","leopard pin"]],
  ["Competing motifs","challenging","Large dense patterns at similar scales can obscure a focal point.",[
    "stripe dots","rose gingham","collage zebra","arcade stripe","dots gingham",
    "zebra rose","gingham arcade","collage dots","stripe rose -gingham","arcade zebra -collage"]],
  ["Layer coverage","exploratory","Compare the same pieces open and closed. A larger outer layer changes which colours lead.",[
    "Red Black +Navy","Red Black -Navy","garden Olive +Cream","garden Olive -Cream","R G +B",
    "R G -B","Ivory Navy +tartan","Ivory Navy -tartan","sailor Grey +window","sailor Grey -window"]],
  ["Dresses and coats","cohesive","A solid layer may frame a print. A patterned jacket may enliven a plain dress.",[
    "/bloom +Burgundy","/garden -Cream","/Black +leopard","/sailor +Navy","/Cream +tartan",
    "/Olive +Chocolate","/Ivory -window","/ink +denim","/spot -Black","/Burgundy +Charcoal"]],
  ["One-piece studies","exploratory","Evaluate the internal palette alone. A plain dress offers no between-layer contrast.",[
    "/Black","/Cream","/bloom","/block","/diamonds","/ink","/leopard","/collage","/sailor","/rose"]],
  ["Uncertainty","incomplete","Preserve unknown fields and show confidence separately. Never assume an unlabelled garment is solid.",[
    "? Black","Cream ?","? ?","missing Sage","low Cream","faded Navy","vague Grey","/? +Black","/vague","low ? +Cream"]],
  ["Tiny accents and edits","exploratory","A fleck should have little influence. A confirmed colour should replace the old label.",[
    "fleck Red","fleck Black","fleck White","fleck Navy","fleck Green",
    "corrected Cream","corrected Olive","corrected Navy","corrected Grey","corrected Pink"]],
];

export const cases = groups.flatMap(([group,expectation,rationale,rows],i)=>rows.map((recipe,j)=>({
  id:"C"+String(10*i+j+1).padStart(3,"0"), group,expectation,rationale,recipe,items:selection(recipe),
})));

"""Editable zero-shot vocabulary. Keys match the wardrobe category identifiers."""
import json
from pathlib import Path

TAXONOMY = json.loads((Path(__file__).resolve().parents[1] / "lib/fitting/taxonomy.json").read_text(encoding="utf-8"))
CATEGORIES = {
    "Tops": ("T-shirt", "Shirt", "Blouse", "Camisole", "Tank Top", "Strapless Top", "Crop Top", "Corset", "Sweater", "Sweatshirt"),
    "Bottoms": ("Jeans", "Trousers", "Shorts", "Skirt", "Leggings"),
    "Dresses": ("Mini Dress", "Midi Dress", "Maxi Dress", "Slip Dress", "Jumpsuit", "Romper"),
    "Outerwear": ("Jacket", "Blazer", "Coat", "Cardigan", "Shrug", "Vest"),
}
CATEGORY_PROMPTS = {
    "Tops": (
        "a clothing top covering the upper body, such as a shirt, camisole or sweater",
        "a single waist-length shirt, blouse, tank or sleeveless top",
    ),
    "Bottoms": (
        "a lower-body garment worn from the waist, such as trousers, jeans or a skirt",
        "a single pair of pants or shorts or a separate skirt",
    ),
    "Dresses": (
        "a one-piece garment such as a dress or jumpsuit",
        "a dress or romper with a bodice attached to a bottom in one piece",
    ),
    "Outerwear": (
        "an outer garment layered over a shirt, such as a jacket, coat or cardigan",
        "a single outerwear layer with an opening down the front",
    ),
}
# Broad exemplars strengthen a category without requiring an exact subtype decision.
CATEGORY_EXEMPLARS = {
    "Tops": ("a shirt or blouse", "a pullover knitted top", "a sleeveless waist-length top"),
    "Bottoms": ("a pair of pants or shorts", "a separate skirt", "a pair of jeans"),
    "Dresses": ("a one-piece dress", "a one-piece jumpsuit"),
    "Outerwear": ("a jacket or coat with a front opening", "an open-front outer clothing layer",
                  "a tailored blazer or a collarless jacket with a front placket"),
}
FOREGROUND_PROMPTS = {
    "Person in foreground": (
        "a photograph of a person wearing clothes, with their skin, face or arms visible",
        "a photo of a fashion model wearing clothes, with their head or body visible",
    ),
    "Visible body details": (
        "a photo showing a real human fashion model with visible facial features, hands, arms or legs",
        "a person wearing an outfit, with parts of their human body clearly visible around the clothing",
    ),
    "Garment alone": (
        "a catalogue photo of the garment alone without a person",
        "a flat lay or product photograph showing a single piece of clothing on its own",
    ),
    "Isolated flat lay": (
        "a catalogue photo of the garment alone without a person",
        "a frontal flat lay of an isolated clothing product on a plain background with no visible human body",
    ),
}
SUBCATEGORY_PROMPTS = {
    "T-shirt": "a t-shirt with short sleeves and a jersey body",
    "Shirt": "a button-down shirt with a collar",
    "Blouse": "a women's blouse or dressy top",
    "Camisole": "a camisole with narrow spaghetti straps",
    "Tank Top": "a sleeveless tank top with wide shoulder straps",
    "Strapless Top": "a strapless bandeau top with bare shoulders and no shoulder straps",
    "Crop Top": "a cropped shirt ending at the waist",
    "Corset": "a fitted structured corset top",
    "Sweater": "a knitted pullover sweater",
    "Sweatshirt": "a fleece pullover sweatshirt",
    "Jeans": "a pair of blue or dark denim jeans",
    "Trousers": "a pair of tailored woven trousers or chino pants",
    "Shorts": "a pair of shorts ending above the knee",
    "Skirt": "a separate skirt with a waistband",
    "Leggings": "a pair of stretchy fitted leggings or tights",
    "Mini Dress": "a short dress with a skirt ending above the knee",
    "Midi Dress": "a midi dress with a calf-length skirt",
    "Maxi Dress": "a long dress with an ankle-length skirt",
    "Slip Dress": "a slip dress with spaghetti straps and a skirt continuing below the hips",
    "Jumpsuit": "a one-piece jumpsuit with long trouser legs",
    "Romper": "a one-piece romper with short trouser legs",
    "Jacket": "a waist-length casual outer jacket with a zip or buttons",
    "Blazer": "a tailored blazer jacket with lapels",
    "Coat": "a long warm outer coat",
    "Cardigan": "a knitted cardigan sweater with an opening in front",
    "Shrug": "a short cropped bolero or shrug",
    "Vest": "a sleeveless waistcoat or outdoor vest",
}
# Encode extensions separately. Quantised text embeddings depend on
# batch composition, including the wearer and rejection prompts.
EXTRA_SUBTYPES = {
    "Button-Down Shirt": "a shirt with a button front and pointed collar",
    "Bodysuit": "a one-piece top fastening at the crotch",
    "Cargo Trousers": "long cargo trousers with thigh pockets",
    "Corset Dress": "a dress with a boned corset bodice",
    "Asymmetric Dress": "a dress with an uneven hem or asymmetric neckline",
    "Tiered Dress": "a dress with multiple gathered skirt tiers",
    "Outerwear Hoodie": "a hooded front-opening sweatshirt jacket",
    "Outerwear Vest": "a sleeveless outer gilet",
}
for families in TAXONOMY.values():
    for labels in families.values():
        for label in labels:
            if label not in EXTRA_SUBTYPES:
                SUBCATEGORY_PROMPTS.setdefault(label, f"a single {label.lower()}")

SUBCATEGORY_ALIASES = {
    "Camisole": (
        "a fitted cami top with two thin straps", "a spaghetti-strap top ending near the waist",
        "a thin-strap tank top with delicate shoulder straps", "a satin camisole top",
        "a lace-trim camisole with spaghetti straps",
    ),
    "Tank Top": ("a sleeveless jersey top with broad straps cut from the body fabric",),
    "Strapless Top": ("a tube top without sleeves or shoulder straps", "a strapless fitted top"),
    "Corset": ("a structured corset top with visible seams or boning",),
    "Slip Dress": ("a full-length satin slip dress with thin straps",),
}
REJECTION_PROMPTS = {
    "Multiple garments": (
        "a flat lay of several different garments beside each other",
        "an outfit or bundle containing several separate garments",
    ),
    "Unsupported object": (
        "a shoe or pair of shoes", "a handbag or backpack", "jewelry or a fashion accessory",
        "a bra with two distinct cups and a narrow band", "underwear briefs or panties",
        "lingerie such as a satin bustier or a sheer underwear bodysuit", "a strapless bandeau bra",
        "a household object or scenery with no clothing",
    ),
}
OBSERVED = {
    "pattern": ("Solid", "Striped", "Checked", "Polka Dot", "Floral", "Argyle", "Animal Print", "Camouflage"),
    "print": ("Plain Without a Graphic", "Graphic Print", "Printed Text or Logo"),
    "trim": ("Lace Trim", "Plain Edge", "Ribbed Edge"),
    "neckline": ("Crew Neck", "V-Neck", "Square Neck", "Scoop Neck", "Halter Neck", "Off the Shoulder", "Turtleneck"),
    "sleeveType": ("Set-in Sleeve", "Raglan Sleeve", "Cap Sleeve", "Puff Sleeve", "Bell Sleeve", "Batwing Sleeve", "Sleeveless"),
    "sleeveLength": ("Sleeveless", "Short Sleeves", "Three-quarter Sleeves", "Long Sleeves"),
    "strapType": ("Spaghetti Straps", "Wide Shoulder Straps", "Strapless"),
    "garmentLength": ("Cropped", "Hip Length", "Knee Length", "Midi Length", "Ankle Length"),
    "silhouette": ("Straight Silhouette", "A-Line Silhouette", "Fitted Silhouette", "Flared Silhouette"),
    "fit": ("Slim Fit", "Regular Fit", "Relaxed Fit", "Oversized Fit"),
    "outerwearType": CATEGORIES["Outerwear"],
    "outerwearClosure": ("Open Front", "Closed Front", "Partially Open", "Buttoned", "Zipped", "Wrap"),
}
INFERRED = {
    "style": ("Casual", "Classic", "Sporty", "Formal", "Bohemian", "Minimalist"),
    "occasion": ("Everyday Wear", "Workwear", "Evening Wear", "Sportswear"),
    "season": ("Warm-Weather Wear", "Cool-Weather Wear", "Transitional Weather Wear"),
}
UNKNOWN = "Unknown"
ATTRIBUTE_CONTEXT = {
    "pattern": "fabric pattern",
    "print": "printed detail",
    "trim": "neckline or hem trim",
    "neckline": "neckline",
    "sleeveType": "type of sleeve",
    "sleeveLength": "sleeve length",
    "strapType": "shoulder straps",
    "garmentLength": "garment length",
    "silhouette": "silhouette",
    "fit": "shape and fit",
    "outerwearType": "outerwear type",
    "outerwearClosure": "outerwear front closure",
    "style": "fashion style",
    "occasion": "likely occasion",
    "season": "likely season",
}
STRAP_PROMPTS = {
    "Spaghetti Straps": "a sleeveless garment with thin cord-like spaghetti shoulder straps",
    "Wide Shoulder Straps": "a sleeveless garment with wide fabric shoulder straps",
    "Strapless": "a sleeveless garment with a bare neckline and no shoulder straps",
}

TRIM_PROMPTS = {
    "Lace Trim": "a garment with a decorative scalloped floral lace border along the neckline or hem",
    "Plain Edge": "a garment with a simple plain-fabric neckline and hem without decorative trim",
    "Ribbed Edge": "a garment with knit ribbing or a plain fabric binding around the neckline",
}

# Keep these independent of the broad prompts and existing fitting hints.
APPEARANCE = {
    "materialAppearance": ("Denim-like", "Satin-like", "Leather-like", "Knitted", "Sheer"),
    "texture": ("Ribbed", "Quilted", "Cable knit", "Smooth", "Fuzzy", "Pleated"),
    "closure": ("Buttons", "Zipper", "Lacing", "Tie fastening"),
    "construction": ("Open front", "Closed front", "Wrap front"),
    "waistRise": ("High rise", "Mid rise", "Low rise"),
}
STYLING = {
    "formality": ("Casual", "Business casual", "Formal"),
    "warmth": ("Lightweight", "Moderately warm", "Insulated winter"),
}
ATTRIBUTE_CONTEXT.update({
    "materialAppearance": "fabric appearance", "texture": "surface texture", "closure": "visible fastening",
    "construction": "front opening", "waistRise": "waist height", "formality": "formality", "warmth": "warmth",
})
# Separate contrasts let a local decision compare like with like.
CONTRASTS = {
    "jersey": ("a casual short sleeved crew neck T-shirt, a tee", "a printed or plain cotton tee shirt"),
    "blouse": ("a dressy woven blouse with gathered sleeves", "a ruffled or buttoned blouse"),
    "cropped": ("a short crop top ending above the navel", "a cropped tee with a short torso"),
    "regular": ("a full length tee shirt down to the hips", "a loose or regular length T-shirt"),
}

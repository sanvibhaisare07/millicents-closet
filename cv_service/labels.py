"""Editable zero-shot vocabulary. Keys match the wardrobe category identifiers."""
CATEGORIES = {
    "Tops": ("T-shirt", "Shirt", "Blouse", "Camisole", "Tank Top", "Crop Top", "Corset", "Sweater", "Sweatshirt"),
    "Bottoms": ("Jeans", "Trousers", "Shorts", "Skirt", "Leggings"),
    "Dresses": ("Mini Dress", "Midi Dress", "Maxi Dress", "Jumpsuit", "Romper"),
    "Outerwear": ("Jacket", "Blazer", "Coat", "Cardigan", "Shrug", "Vest"),
}
CATEGORY_PROMPTS = {
    "Tops": "a top such as a shirt, blouse, sweater, camisole or t-shirt",
    "Bottoms": "a pair of trousers or jeans, shorts, or a skirt",
    "Dresses": "a one-piece garment such as a dress or jumpsuit",
    "Outerwear": "outerwear such as a jacket, coat, blazer or cardigan",
}
SUBCATEGORY_PROMPTS = {
    "T-shirt": "a t-shirt with short sleeves and a jersey body",
    "Shirt": "a button-down shirt with a collar",
    "Blouse": "a women's blouse or dressy top",
    "Camisole": "a camisole with narrow spaghetti straps",
    "Tank Top": "a sleeveless tank top with wide shoulder straps",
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
    "Jumpsuit": "a one-piece jumpsuit with long trouser legs",
    "Romper": "a one-piece romper with short trouser legs",
    "Jacket": "a waist-length casual outer jacket with a zip or buttons",
    "Blazer": "a tailored blazer jacket with lapels",
    "Coat": "a long warm outer coat",
    "Cardigan": "a knitted cardigan sweater with an opening in front",
    "Shrug": "a short cropped bolero or shrug",
    "Vest": "a sleeveless waistcoat or outdoor vest",
}
REJECTION_PROMPTS = {
    "Multiple garments": (
        "a flat lay of several different garments beside each other",
        "an outfit or bundle containing several separate garments",
    ),
    "Unsupported object": (
        "a shoe or pair of shoes", "a handbag or backpack", "jewelry or a fashion accessory",
        "a household object or scenery with no clothing",
    ),
}
OBSERVED = {
    "pattern": ("Solid", "Striped", "Checked", "Polka Dot", "Floral", "Argyle", "Animal Print", "Camouflage"),
    "print": ("Plain Without a Graphic", "Graphic Print", "Printed Text or Logo"),
    "neckline": ("Crew Neck", "V-Neck", "Square Neck", "Scoop Neck", "Halter Neck", "Off the Shoulder", "Turtleneck"),
    "sleeveType": ("Set-in Sleeve", "Raglan Sleeve", "Puff Sleeve", "Bell Sleeve", "Sleeveless"),
    "sleeveLength": ("Sleeveless", "Short Sleeves", "Three-quarter Sleeves", "Long Sleeves"),
    "garmentLength": ("Cropped", "Hip Length", "Knee Length", "Midi Length", "Ankle Length"),
    "silhouette": ("Straight Silhouette", "A-Line Silhouette", "Fitted Silhouette", "Flared Silhouette"),
    "fit": ("Slim Fit", "Regular Fit", "Relaxed Fit", "Oversized Fit"),
    "outerwearType": CATEGORIES["Outerwear"],
    "outerwearClosure": ("Open Front", "Closed Front"),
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
    "neckline": "neckline",
    "sleeveType": "type of sleeve",
    "sleeveLength": "sleeve length",
    "garmentLength": "garment length",
    "silhouette": "silhouette",
    "fit": "shape and fit",
    "outerwearType": "outerwear type",
    "outerwearClosure": "outerwear front closure",
    "style": "fashion style",
    "occasion": "likely occasion",
    "season": "likely season",
}

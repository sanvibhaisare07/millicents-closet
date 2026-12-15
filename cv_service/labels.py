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

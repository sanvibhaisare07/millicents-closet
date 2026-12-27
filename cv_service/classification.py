"""Zero-shot CLIP classification with explicit review and rejection outcomes."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps
from tokenizers import Tokenizer

from .labels import (
    APPEARANCE, CONTRASTS, EXTRA_SUBTYPES, STYLING, ATTRIBUTE_CONTEXT, CATEGORIES, CATEGORY_EXEMPLARS, CATEGORY_PROMPTS, FOREGROUND_PROMPTS, INFERRED, OBSERVED, REJECTION_PROMPTS,
    STRAP_PROMPTS, SUBCATEGORY_ALIASES, SUBCATEGORY_PROMPTS, TAXONOMY, TRIM_PROMPTS, UNKNOWN,
)
from .category_support import support
from .runtime import cpu_session
from .segmentation import has_short_legs, isolated_trousers, possible_wearer

CATEGORY_MIN = 0.20
CATEGORY_MARGIN = 0.016
SUBCATEGORY_MARGIN = 0.010
ATTRIBUTE_MIN = 0.22
OBSERVED_MARGIN = 0.022
INFERRED_MARGIN = 0.032
PERSON_MARGIN = 0.013
CATEGORY_REVIEW = "The garment category is ambiguous. Review the suggested category."
FOREGROUND_REVIEW = "The cutout may include the person wearing the garment. Try a photo of the garment by itself."
UNSUPPORTED_REVIEW = "This may be an unsupported object. Check the photo before assigning a category."
MULTIPLE_REVIEW = "A photo may contain multiple garments. Review it or upload each piece separately."
SLEEVELESS_TOPS = {"Camisole", "Tank Top", "Strapless Top", "Corset", "Crop Top"}
PANTS_SUBTYPES = {"Jeans", "Trousers", "Shorts", "Leggings"}


def unit(rows: np.ndarray) -> np.ndarray:
    return rows / np.maximum(np.linalg.norm(rows, axis=-1, keepdims=True), 1e-12)


def decide_category(ranked: list[tuple[str, float]], *, unsupported_votes: int = 0, multiple_votes: int = 0,
                    shoulders: str | None = None, view_margin: float = 0):
    category, similarity = ranked[0]
    if multiple_votes >= 2:
        return category, MULTIPLE_REVIEW
    if unsupported_votes >= 2:
        return None, UNSUPPORTED_REVIEW
    category_margin = CATEGORY_MARGIN
    if view_margin >= .009:
        category_margin = .009
    if shoulders and view_margin > 0:
        category_margin = .003 if shoulders == "Spaghetti Straps" else .007
    if similarity < CATEGORY_MIN or similarity - ranked[1][1] < category_margin:
        return category, CATEGORY_REVIEW
    return category, None


class GarmentClassifier:
    def __init__(self, models: Path):
        self.vision = cpu_session(models / "clip-vision.onnx")
        self.text = cpu_session(models / "clip-text.onnx")
        self.tokenizer = Tokenizer.from_file(str(models / "clip-tokenizer.json"))
        self.tokenizer.enable_truncation(max_length=77)
        self.tokenizer.enable_padding(pad_id=49407, pad_token="<|endoftext|>")
        groups = {
            **{name: [f"a photo of {prompt}" for prompt in prompts] for name, prompts in CATEGORY_PROMPTS.items()},
            **{("broad", name): [f"a catalogue photo of {prompt}" for prompt in prompts]
               for name, prompts in CATEGORY_EXEMPLARS.items()},
            **{label: [f"a catalogue photograph of {description}", f"a product photo of {label.lower()}",
                       *(f"a photo of {alias}" for alias in SUBCATEGORY_ALIASES.get(label, ()))]
               for label, description in SUBCATEGORY_PROMPTS.items()},
            **FOREGROUND_PROMPTS,
            **{name: list(prompts) for name, prompts in REJECTION_PROMPTS.items()},
        }
        legacy = len(groups) + sum(len(labels)+1 for labels in (OBSERVED | INFERRED).values())
        for key, labels in (OBSERVED | INFERRED | APPEARANCE | STYLING).items():
            for label in (*labels, UNKNOWN):
                groups[(key, label)] = [
                    f"a clothing photograph with unclear {ATTRIBUTE_CONTEXT[key]}" if label == UNKNOWN else
                    f"a clothing photograph of {STRAP_PROMPTS[label]}" if key == "strapType" else
                    f"a product photograph of {TRIM_PROMPTS[label]}" if key == "trim" else
                    f"a garment with {label.lower()} {ATTRIBUTE_CONTEXT[key]}" if key in APPEARANCE or key in STYLING else
                    f"a fashion product photo showing {label.lower()}"
                ]
        groups.update({("contrast", k): list(prompts) for k, prompts in CONTRASTS.items()})
        groups.update({k: [f"a product photograph of {v}"] for k,v in EXTRA_SUBTYPES.items()})
        prompts = list(groups.values())
        flat_vectors = np.concatenate([
            self.encode_text([text for group in batch for text in group])
            for batch in (prompts[:legacy], prompts[legacy:])
        ])
        self.vectors = {}
        offset = 0
        for key, prompts in groups.items():
            vectors = flat_vectors[offset:offset + len(prompts)]
            keep_individual = key in REJECTION_PROMPTS or (isinstance(key, tuple) and key[0] == "broad")
            self.vectors[key] = vectors if keep_individual else unit(vectors.mean(axis=0, keepdims=True))
            offset += len(prompts)

    def encode_text(self, prompts: list[str]) -> np.ndarray:
        embeddings = []
        input_names = {node.name for node in self.text.get_inputs()}
        for first in range(0, len(prompts), 12):
            batch = self.tokenizer.encode_batch(prompts[first:first + 12])
            tensors = {
                "input_ids": np.array([value.ids for value in batch], dtype=np.int64),
                "attention_mask": np.array([value.attention_mask for value in batch], dtype=np.int64),
            }
            output = self.text.run(["text_embeds"], {key: tensors[key] for key in input_names})[0]
            embeddings.append(output)
        return unit(np.concatenate(embeddings))

    def embed(self, image: Image.Image, neutral: int = 238) -> np.ndarray:
        item = ImageOps.contain(image, (216, 216), Image.Resampling.BICUBIC)
        canvas = Image.new("RGB", (224, 224), (neutral,) * 3)
        canvas.paste(item.convert("RGB"), ((224 - item.width) // 2, (224 - item.height) // 2),
                     item.getchannel("A") if item.mode == "RGBA" else None)
        pixels = np.asarray(canvas, dtype=np.float32) / 255
        pixels = (pixels - np.array((0.48145466, 0.4578275, 0.40821073), dtype=np.float32)) / np.array(
            (0.26862954, 0.26130258, 0.27577711), dtype=np.float32,
        )
        tensor = np.ascontiguousarray(pixels.transpose(2, 0, 1)[None])
        return unit(self.vision.run(["image_embeds"], {"pixel_values": tensor})[0])[0]

    def rank(self, embedding: np.ndarray, labels) -> list[tuple]:
        return sorted(((label, float(np.max(self.vectors[label] @ embedding))) for label in labels),
                      key=lambda pair: pair[1], reverse=True)

    def category_rank(self, embedding: np.ndarray) -> list[tuple[str, float]]:
        broad = dict(self.rank(embedding, CATEGORIES))
        return sorted(((category, .55 * score + .45 * float(np.max(self.vectors[("broad", category)] @ embedding)))
                       for category, score in broad.items()), key=lambda pair: pair[1], reverse=True)

    def classify(self, photo: Image.Image, cutout: Image.Image, separate_foregrounds: bool = False,
                 comparison: dict | None = None, shoulders: str | None = None) -> tuple[dict, dict]:
        cropped = cutout.crop(cutout.getbbox())
        padding = max(1, round(max(cropped.size) * .08))
        views = {
            "original": self.embed(photo),
            "cutout": self.embed(cutout),
            "paddedCrop": self.embed(ImageOps.expand(cropped, border=padding, fill=(0, 0, 0, 0))),
        }
        scene, cutout_embedding, subject = views.values()
        view_ranks = {name: self.category_rank(embedding) for name, embedding in views.items()}
        # Coarse prompts are scored independently of garment subtypes.
        coarse = unit(.35 * scene + .20 * cutout_embedding + .45 * subject)
        ranked = self.category_rank(coarse)
        fine = unit(.20 * scene + .15 * cutout_embedding + .65 * subject)
        subtypes = self.rank(fine, CATEGORIES[ranked[0][0]])
        view_subtypes = {name: self.rank(embedding, CATEGORIES[view_ranks[name][0][0]])[0]
                         for name, embedding in views.items()}
        has_neckline_evidence = shoulders is not None and ranked[0][0] == "Tops" and subtypes[0][0] in SLEEVELESS_TOPS
        views_agree = all(order[0][0] == ranked[0][0] for order in view_ranks.values())
        category, reason, diagnostics = self.validate(views, view_ranks, view_subtypes, ranked,
                                                      shoulders if has_neckline_evidence else None, views_agree)
        # CLIP sometimes mistakes the shape of tapered denim for legs.
        # Keep review unless every view agrees and no feet, angled hems,
        # cropped edges or asymmetry are visible in a full-size silhouette.
        if (diagnostics["containsWearer"] and category == "Bottoms" and reason is None and views_agree
                and all(label == "Jeans" for label, _ in view_subtypes.values())
                and isolated_trousers(cutout.getchannel("A"))):
            diagnostics["containsWearer"] = False
        wearing = diagnostics["containsWearer"]
        if separate_foregrounds and reason in (None, CATEGORY_REVIEW):
            reason = "More than one distinct foreground was detected. Check that the photo contains one garment."
        subcategory, similarity = subtypes[0]
        subtype_agrees = views_agree and all(label == subcategory for label, _ in view_subtypes.values())
        subtype_margin = .0045 if subtype_agrees else SUBCATEGORY_MARGIN
        if similarity < CATEGORY_MIN or similarity - subtypes[1][1] < subtype_margin:
            subcategory = None
        # A close category needs a separate structural witness and
        # agreement from at least two independently framed views.
        mask = cutout.getchannel("A")
        combined = False
        if (reason == CATEGORY_REVIEW and not wearing and ranked[0][1] >= CATEGORY_MIN
                and not possible_wearer(mask) and support(mask, category, subtypes[0][0])):
            votes = sum(view_ranks[k][0][0] == category and choice == subtypes[0][0]
                        and score >= CATEGORY_MIN for k,(choice,score) in view_subtypes.items())
            if votes >= 2:
                combined = True
                reason = None
        voted = subcategory
        if wearing:
            subcategory = None
        if has_neckline_evidence and not wearing:
            if shoulders == "Spaghetti Straps":
                subcategory = "Camisole"
            elif shoulders == "Strapless" and subtypes[0][0] != "Corset":
                subcategory = "Strapless Top"
        if category == "Bottoms" and not reason and not wearing and subtypes[0][0] in PANTS_SUBTYPES:
            shorts_score = dict(subtypes)["Shorts"]
            if shorts_score >= CATEGORY_MIN and similarity - shorts_score <= .018 and has_short_legs(cutout.getchannel("A")):
                subcategory = "Shorts"
        # Compare fine labels independently so nearby synonyms cannot erase a
        # confident broad result. Require agreement across the input views.
        if category and not reason and not wearing and not has_neckline_evidence:
            labels = [label for family in TAXONOMY[category].values() for label in family]
            detail = self.rank(fine, labels)
            label, score = detail[0]
            if (score >= CATEGORY_MIN and score - detail[1][1] >= SUBCATEGORY_MARGIN
                    and all(self.rank(view, labels)[0][0] == label for view in views.values())):
                subcategory = label
                subtypes = detail
                voted = label
        if category is None:
            subcategory = None
        fine_scores = subtypes[:3]
        if subcategory and subcategory not in dict(fine_scores):
            fine_scores = [*fine_scores, (subcategory, dict(subtypes)[subcategory])]
        # The shape check concerns the surface, not the catalogue label.
        # Preserve any category review, and never use the person's pixels
        # for palette, attribute analysis or fitting.
        if possible_wearer(cutout.getchannel("A")):
            diagnostics["containsWearer"] = wearing = True
        prediction = {
            "category": category,
            "categorySource": "combined" if combined else "model",
            "subcategory": subcategory,
            **({"subtypeSource": "model" if voted == subcategory else "combined"} if subcategory else {}),
            "reviewReason": reason,
            **({"containsWearer": True} if wearing else {}),
            "scores": [{"label": label, "similarity": round(value, 5)}
                       for label, value in (*ranked, *fine_scores, *self.rank(coarse, REJECTION_PROMPTS))],
        }
        if comparison is not None:
            for name in views:
                view_category, view_score = view_ranks[name][0]
                view_subcategory, subcategory_score = view_subtypes[name]
                comparison[name] = {"category": view_category, "subcategory": view_subcategory,
                                    "categorySimilarity": round(view_score, 5),
                                    "subcategorySimilarity": round(subcategory_score, 5)}
            comparison["shoulderStructure"] = shoulders
            comparison.update(diagnostics)
            for name, embedding in (("foreground", self.embed(cropped)), ("neutralCrop", self.embed(cropped, neutral=192))):
                view_category, view_score = self.category_rank(embedding)[0]
                view_subcategory, subtype_score = self.rank(embedding, CATEGORIES[view_category])[0]
                comparison[name] = {"category": view_category, "subcategory": view_subcategory,
                                    "categorySimilarity": round(view_score, 5), "subcategorySimilarity": round(subtype_score, 5)}
        if reason or wearing:
            return prediction, {}
        attributes = self.attributes(fine, category)
        if category == "Tops" and subcategory in (None, "Blouse", "T-shirt", "Crop Top"):
            self.short_sleeve_detail(prediction, mask, (subject, fine), attributes)
        if category in {"Tops", "Dresses"}:
            trim_scores = [self.rank(view, [("trim", label) for label in (*OBSERVED["trim"], UNKNOWN)])
                           for view in (fine, subject)]
            if all(order[0][0][1] == "Lace Trim" and order[0][1] - order[1][1] >= .011 for order in trim_scores):
                attributes["trim"] = {"value": "Lace Trim", "kind": "observable", "similarity": round(trim_scores[0][0][1], 5)}
        if shoulders and (has_neckline_evidence or (category == "Dresses" and shoulders != "Strapless")):
            score = float(np.max(self.vectors[("strapType", shoulders)] @ fine))
            attributes["strapType"] = {"value": shoulders, "kind": "observable",
                                       "source": "geometry", "similarity": round(score, 5)}
        return prediction, attributes

    def short_sleeve_detail(self, prediction, mask, embeddings, attributes):
        from .fitting.profiles import FitError
        from .fitting.sleeves import extract_sleeves
        try:
            shape = extract_sleeves(mask)
        except FitError:
            return
        if not all(s.short for s in shape.sleeves) or attributes.get("sleeveType", {}).get("value") == "Puff Sleeve":
            return
        def agrees(key, alternative):
            a, b = self.vectors["contrast", key], self.vectors["contrast", alternative]
            return all((a @ e).max() >= CATEGORY_MIN and
                       (a @ e).max() - (b @ e).max() >= SUBCATEGORY_MARGIN for e in embeddings)
        rows = shape.rows
        height = rows["hem"][:, 1].mean() - rows["shoulder"][:, 1].mean()
        width = np.ptp(rows["bust"][:, 0])
        # A straight, ungathered tee block is evidence against a
        # generic blouse vote. Keep draped and puff constructions open.
        straight = all(.90*width <= np.ptp(rows[k][:, 0]) <= 1.10*width for k in ("shoulder", "hem"))
        if agrees("blouse", "jersey") or not (straight or agrees("jersey", "blouse")):
            return
        if height < width and agrees("cropped", "regular"):
            prediction.update(subcategory="Crop Top", subtypeSource="combined")
        elif prediction["subcategory"] != "Crop Top":
            prediction.update(subcategory="T-shirt", subtypeSource="combined")

    def validate(self, views, view_ranks, view_subtypes, ranked, shoulders, views_agree):
        evidence = {}
        for name, embedding in views.items():
            category_score = view_ranks[name][0][1]
            subtype_score = view_subtypes[name][1]
            negatives = dict(self.rank(embedding, REJECTION_PROMPTS))
            foreground = dict(self.rank(embedding, FOREGROUND_PROMPTS))
            evidence[name] = {
                "unsupported": negatives["Unsupported object"] - max(category_score, subtype_score),
                "multiple": negatives["Multiple garments"] - category_score,
                "person": foreground["Person in foreground"] - foreground["Garment alone"],
                "bodyDetails": foreground["Visible body details"] - foreground["Isolated flat lay"],
            }
        unsupported = sum(item["unsupported"] >= (.009 if shoulders else .004) for item in evidence.values())
        multiple = sum(item["multiple"] >= .010 for item in evidence.values())
        view_margin = min(rank[0][1] - rank[1][1] for rank in view_ranks.values()) if views_agree else 0
        category, reason = decide_category(ranked, unsupported_votes=unsupported, multiple_votes=multiple,
                                           shoulders=shoulders, view_margin=view_margin)
        person_votes = sum(item["bodyDetails"] >= PERSON_MARGIN for item in evidence.values())
        context_votes = sum(item["person"] >= .009 for item in evidence.values())
        subject = evidence["paddedCrop"]
        wearing = ((person_votes >= 2 and subject["bodyDetails"] >= PERSON_MARGIN) or
                   (context_votes >= 2 and subject["person"] >= .012 and subject["bodyDetails"] >= -.012))
        consistent_worn_category = (reason is None and category in {"Bottoms", "Outerwear"} and views_agree
                                    and not unsupported and not multiple)
        if wearing and reason in (None, CATEGORY_REVIEW) and not consistent_worn_category:
            reason = FOREGROUND_REVIEW
        return category, reason, {
            "containsWearer": wearing,
            "viewEvidence": {name: {key: round(score, 5) for key, score in signals.items()} for name, signals in evidence.items()},
        }

    def attributes(self, embedding: np.ndarray, category: str) -> dict:
        result = {}
        for key, labels in (OBSERVED | INFERRED | APPEARANCE | STYLING).items():
            if key == "waistRise" and category != "Bottoms":
                continue
            if key == "construction" and category == "Bottoms":
                continue
            if key == "trim":
                continue
            if key in {"neckline", "sleeveType", "sleeveLength"} and category == "Bottoms":
                continue
            if key == "strapType" and category not in {"Tops", "Dresses"}:
                continue
            if key in {"outerwearType", "outerwearClosure"} and category != "Outerwear":
                continue
            ranked = self.rank(embedding, [(key, label) for label in (*labels, UNKNOWN)])
            (_, label), score = ranked[0]
            inferred = key in INFERRED or key in STYLING
            threshold = INFERRED_MARGIN if inferred else OBSERVED_MARGIN
            if label == UNKNOWN or score < ATTRIBUTE_MIN or score - ranked[1][1] < threshold:
                continue
            result[key] = {"value": label, "kind": "inferred" if inferred else "observable",
                           "similarity": round(score, 5)}
        return result

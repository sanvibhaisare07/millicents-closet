"""Build private evidence pages from the catalogue and frozen S1 and S7 runs."""
import argparse
from collections import Counter
from html import escape
import json
from pathlib import Path
from statistics import median

from PIL import Image, ImageChops

from .calibration import avatar_photo
from .cohort import group_cases
from .diagnose import annotated, outfit_views
from .engine import fit_garment
from .proportions import fitting_hints
from .regression import compare

PAGE = """<!doctype html><meta charset="utf-8"><title>Millicent’s Closet · Structural fitting</title>
<style>body{font:16px system-ui;color:#463535;background:#f8eee3;margin:auto;padding:2rem;max-width:1350px}
article,details{background:#fffbf6;border-radius:14px;padding:1rem;margin:1rem 0}h1,h2{font-family:Georgia}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px}
figure{margin:0}figure img{width:100%;background:#ecd6c4;object-fit:contain;height:275px}
section{display:grid;grid-template-columns:repeat(auto-fit,minmax(225px,1fr));gap:10px}
section img{height:210px}a{color:#864456}summary{cursor:pointer}</style>"""


def rows(folder):
    return json.loads((folder/"results.json").read_text(encoding="utf-8"))


def summary(previous, current):
    index = {r["id"]: r for r in current}
    matched = [index[r["id"]] for r in previous if r["id"] in index]
    def metrics(group):
        ms = [r["fit"]["elapsedMs"] for r in group if r["status"] == "ready"]
        return dict(outcomes=Counter(r["outcome"] for r in group), medianFitMs=median(ms) if ms else None)
    return dict(before=metrics(previous), after=metrics(matched), **compare(current, previous))


def figure(label, path):
    if not path.exists():
        return f"<figure>{escape(label)}<p>No image</p></figure>"
    src = escape(path.parent.name+"/"+path.name)
    return (f'<figure><figcaption>{escape(label)}</figcaption><a href="{src}">'
            f'<img loading="lazy" src="{src}" alt="{escape(label)}"></a></figure>')


def details(directory, row, before):
    """Recreate only the inspected panels. Refuse to annotate a different rendering."""
    result = fit_garment((directory/"processed.png").read_bytes(), (directory/"mask.png").read_bytes(),
                         row["profile"], hints=fitting_hints(row))
    with Image.open(directory/"fitted.png") as fitted:
        if fitted.tobytes() != result.image.tobytes():
            raise ValueError("Snapshot and current engine differ. Rerun the evaluation.")
    mesh = result.mesh
    annotated(result.wearable.image, mesh.source_landmarks, mesh.source, mesh.triangles,
              mesh.region_lengths).save(directory/"source.png")
    annotated(avatar_photo(), mesh.target_landmarks, mesh.target, mesh.triangles,
              mesh.region_lengths).save(directory/"mesh.png")
    ImageChops.subtract(result.wearable.image.getchannel("A"), result.wearable.interior).save(directory/"front.png")
    if before.is_file():
        with Image.open(before) as old:
            old.save(directory/"prior.png")
    hem = row["fit"]["validation"]["alphaBounds"][-1]
    locations = {"Shoulders and bust": (166,276,596,555), "Waist": (156,520,600,785),
                 "Hips and cuffs": (86,698,686,1015), "Hem": (60,hem-236,700,hem+40)}
    with Image.open(directory/"preview.png") as avatar:
        for i, box in enumerate(locations.values()):
            avatar.crop(box).save(directory/f"crop{i}.png")
    media = [("Original","original"), ("Segmented","processed.png"), ("Front mask","front.png"),
             ("Landmarks","source.png"), ("Mesh","mesh.png"), ("Layer","fitted.png"),
             ("S1","prior.png"), ("Current","preview.png")]
    views = "".join(figure(label, directory/name) for label,name in media)
    crops = "".join(figure(label, directory/f"crop{i}.png") for i,label in enumerate(locations))
    return result, f"<main>{views}</main><section>{crops}</section>"


def report(snapshot, baseline, history, observations=None):
    current, prior, older = rows(snapshot), rows(baseline), rows(history)
    index = {r["id"]:r for r in current}
    report = {name:summary(group, current) for name,group in [
        ("S1", prior), ("wardrobe", [r for r in prior if r["origin"] == "wardrobe"]), ("history", older)]}
    (snapshot/"changes.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    page = [PAGE, "<h1>Structural fitting · Phase 6</h1><p>Automated checks only. No human sign-off. "
            "Choose an image to inspect it at full size.</p>"
            '<a href="changes.json">Before and after counts</a> · <a href="index.html">Full collection</a>'
            ' · <a href="#overlap">Outfit comparisons</a> · <a href="#prior">Historical stops</a>']
    for name, counts in report.items():
        old, new = [counts[k]["outcomes"]["Automated validation passed"] for k in ("before", "after")]
        page.append(f"<p>{escape(name)} · {old} → {new} automated passes · {len(counts['regressions'])} regressions</p>")
    cases = group_cases(snapshot)
    selected = {case["case"]: (case["wardrobe"] or [case["digest"]])[0] for case in cases}
    tops = {}
    # Also inspect an earlier control for each represented category.
    for category in ("Tops", "Bottoms", "Outerwear", "Dresses"):
        control = next((r for r in older if r.get("category") == category and r["status"] == "ready"), None)
        if control:
            selected["prior_control_"+category] = control["id"]
    for name, key in selected.items():
        row = index[key]
        folder = snapshot/key
        title = escape(name.replace("_"," ").title())
        page.append(f'<article><h2>{title}</h2><a href="{key}/result.json">{escape(row["outcome"])}</a>')
        if row["status"] != "ready":
            page.append("<p>"+escape(row["reason"])+"</p>"+figure("Input", folder/"original")+"</article>")
            continue
        result, media = details(folder, row, (history if name.startswith('prior_control_') else baseline)/key/'preview.png')
        fields = row["fit"]["constructionEvidence"]
        cues = [f'{k} · {v["value"]} ({v["confidence"]})' for k,v in fields.items() if v["value"]]
        strategy = row["fit"].get("panelKind") or row["profile"]
        page.append("<p>"+escape(" / ".join([strategy, *cues]))+"</p>"+media+"</article>")
        if name in {"floral_tie","dark_floral","burgundy_bow","puff_peplum","ruched_long_sleeve"}:
            tops[name] = result
    page.append('<h2 id="overlap">Independent layers at the waistband</h2><section>')
    for name,top in tops.items():
        for base in ("denim_shorts", "asymmetric_ruffle"):
            for mode in ([False, "front", True] if name == "floral_tie" else [False]):
                directory = snapshot/f"{name}-{base}-{mode}"
                directory.mkdir(exist_ok=True)
                outfit_views(directory, top, snapshot/selected[base], mode)
                with Image.open(directory/"outfit.png") as image:
                    image.crop((90,520,670,1020)).save(directory/"waist.png")
                label = (name+" / "+base).replace("_"," ")+" / "+("front" if mode == "front" else "tucked" if mode else "auto")
                page.append(figure(label,directory/"waist.png"))
    page.append('</section><h2 id="prior">Historical stops</h2>')
    observations = json.loads(observations.read_text(encoding="utf-8")) if observations else {}
    for r in older:
        if r["status"] == "ready":
            continue
        now = index[r["id"]]
        reason = escape(now.get("reason") or now["outcome"])
        note = escape(observations.get(r["id"], "No separate inspection note"))
        page.append(f'<details><summary>{note} · {escape(r["stage"])} → {reason}</summary><main>'+
                    figure("Input",snapshot/r["id"]/"original")+figure("Cutout",snapshot/r["id"]/"processed.png")+
                    f'</main><a href="{r["id"]}/result.json">Evidence</a></details>')
    (snapshot/"structure.html").write_text("".join(page), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for argument in ("snapshot", "baseline", "history"):
        parser.add_argument(argument, type=Path)
    parser.add_argument("--observations", type=Path, help="Local source inspection notes by case ID")
    args = parser.parse_args()
    report(args.snapshot, args.baseline, args.history, args.observations)

"""Produce a soft mask and a cutout using original garment pixels."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from .runtime import cpu_session


class ExtractionError(ValueError):
    pass


def has_separate_foregrounds(mask: Image.Image) -> bool:
    """Flag two sizeable disconnected foregrounds, using only the smaller support map."""
    small = mask.copy()
    small.thumbnail((80, 80), Image.Resampling.BILINEAR)
    visible = set(zip(*np.nonzero(np.asarray(small) >= 180)))
    minimum = max(35, len(visible) * 0.18)
    sizable = 0
    while visible:
        stack = [visible.pop()]
        count = 0
        while stack:
            y, x = stack.pop()
            count += 1
            for point in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if point in visible:
                    visible.remove(point)
                    stack.append(point)
        sizable += count >= minimum
        if sizable >= 2:
            return True
    return False


def shoulder_structure(mask: Image.Image) -> str | None:
    """Read repeated shoulder bands on a full, front-view cutout."""
    solid = np.asarray(mask) >= 155
    rows, columns = np.where(solid)
    if rows.size == 0:
        return None
    shape = solid[rows.min():rows.max() + 1, columns.min():columns.max() + 1]
    height, width = shape.shape
    if min(height, width) < 28:
        return None

    thin_pairs = 0
    broad_pairs = 0
    uninterrupted = 0
    for fraction in (.06, .09, .12, .15, .18, .21):
        row = shape[round(fraction * (height - 1))]
        edges = np.flatnonzero(np.diff(np.r_[False, row, False]))
        if len(edges) >= 4:
            spans = edges.reshape(-1, 2)
            centre_gap = int(np.argmax(spans[1:, 0] - spans[:-1, 1])) + 1
            bands = (spans[:centre_gap], spans[centre_gap:])
            bounds = np.array([(band[0, 0], band[-1, 1]) for band in bands]) / width
            if np.diff(bounds.mean(axis=1))[0] >= .46:
                widths = bounds[:, 1] - bounds[:, 0]
                material = np.array([sum(band[:, 1] - band[:, 0]) for band in bands]) / width
                thin_pairs += bool(np.all((material >= .012) & (widths <= .13)))
                broad_pairs += len(edges) == 4 and bool(np.all((.15 <= widths) & (widths <= .33)))
        if len(edges) == 2 and (edges[1] - edges[0]) / width >= .76:
            uninterrupted += 1
    if thin_pairs >= 5:
        return "Spaghetti Straps"
    if broad_pairs >= 5:
        return "Wide Shoulder Straps"
    if uninterrupted >= 5 and .62 <= height / width <= 1.6 and shape[round(.06 * (height - 1))].mean() >= .75:
        return "Strapless"
    return None


def has_short_legs(mask: Image.Image) -> bool:
    """Detect a connected waist above two short legs in a frontal cutout."""
    solid = np.asarray(mask) >= 155
    rows, columns = np.nonzero(solid)
    if not rows.size:
        return False
    shape = solid[rows.min():rows.max() + 1, columns.min():columns.max() + 1]
    height, width = shape.shape
    if min(height, width) < 28 or height > 1.06 * width:
        return False
    waist = shape[round(.25 * (height - 1))]
    if waist.sum() < .55 * width or not waist[width // 2]:
        return False
    split = 0
    for fraction in (.78, .84, .89, .92, .95, .97):
        row = shape[round(fraction * (height - 1))]
        edges = np.flatnonzero(np.diff(np.r_[False, row, False]))
        if len(edges) == 4:
            a, b, c, d = edges
            split += min(b - a, d - c) >= .16 * width and c - b >= .018 * width and b <= .60 * width and c >= .40 * width
    return split >= 3


def box_mean(values: np.ndarray, radius: int) -> np.ndarray:
    width = 2 * radius + 1
    extended = np.pad(values, radius, mode="edge")
    summed = np.pad(extended, ((1, 0), (1, 0))).cumsum(axis=0, dtype=np.float64).cumsum(axis=1)
    windows = summed[width:, width:] - summed[:-width, width:] - summed[width:, :-width] + summed[:-width, :-width]
    return (windows / (width * width)).astype(np.float32)


def refine_matte(photo: Image.Image, saliency: np.ndarray) -> np.ndarray:
    # Guide soft model edges with image luminance. Keep unsupported areas and solid interiors intact.
    guide = np.asarray(photo.convert("L"), dtype=np.float32) / 255
    radius = max(2, round(max(photo.size) / 260))
    mean_guide = box_mean(guide, radius)
    mean_mask = box_mean(saliency, radius)
    variance = box_mean(guide * guide, radius) - mean_guide ** 2
    covariance = box_mean(guide * saliency, radius) - mean_guide * mean_mask
    slope = covariance / (np.maximum(variance, 0) + .001)
    intercept = mean_mask - slope * mean_guide
    guided = box_mean(slope, radius) * guide + box_mean(intercept, radius)
    guided = np.clip(guided, saliency - .18, saliency + .18)
    # Protect narrow ridges (ties, lace and straps) that a local mean would
    # erode. Only retain opacity already supported by the model at this pixel.
    narrow = (saliency > mean_mask + .12) & (saliency > .25)
    refined = np.where(saliency < .06, 0, np.where((saliency > .90) | narrow, saliency, guided))
    return np.rint(np.clip((refined - .075) / .855, 0, 1) * 255).astype(np.uint8)


def clear_sleeve_gaps(photo: Image.Image, matte: np.ndarray) -> np.ndarray:
    """Open filled-in background wedges between contrasting hanging sleeves and torso."""
    solid = matte >= 128
    rows = np.flatnonzero(solid.any(axis=1))
    cols = np.flatnonzero(solid.any(axis=0))
    h, w = len(rows), len(cols)
    # Restrict this step to compact silhouettes. Taller hanging sleeves
    # already use their own edge cleanup when deriving the wearable.
    if min(h, w) < 50 or not .65 < h/w <= .93:
        return matte
    l, t = cols[0], rows[0]
    box = np.s_[t:rows[-1]+1, l:cols[-1]+1]
    patch = solid[box]
    if patch.shape != (h, w) or patch[round(h*.62):round(h*.86)].mean() < .64:
        return matte
    rgb = np.asarray(photo)[:, :, :3]
    rim = np.vstack((rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1])).astype(np.float32)
    bg = np.median(rim, axis=0)
    noise = np.quantile(np.linalg.norm(rim-bg, axis=1), .90)
    if noise > 15:
        return matte
    distance = np.linalg.norm(rgb[box].astype(np.float32)-bg, axis=2)
    torso = distance[round(.42*h):round(.68*h), round(.3*w):round(.7*w)]
    contrast = np.median(torso)
    faint = contrast < 85
    if faint:
        # On a pale full-length garment require a stable backdrop,
        # visible central hem and stronger seam shadows on both sides.
        hem = distance[round(.89*h):round(.94*h), round(.4*w):round(.6*w)]
        if noise > 6 or contrast < 3*noise or np.median(hem) < .5*contrast:
            return matte
        threshold = min(.5*contrast, 10)
    else:
        threshold = min(.34*contrast, 82)
    # Restrict edits to background connected to the bottom edge. Do not
    # cut through enclosed prints, highlights, straps or pale fabric.
    gap = np.minimum.accumulate(((distance < threshold) | ~patch)[::-1], axis=0)[::-1]
    gap[:round(.32*h)] = False
    cloth = (distance > (3 if faint else 2)*threshold) & patch
    for side, fabric in ((gap, cloth), (gap[:, ::-1], cloth[:, ::-1])):
        band = np.s_[round(.50*h):round(.91*h), :w//2]
        between = side[band] & np.maximum.accumulate(fabric[band], axis=1)
        between &= np.maximum.accumulate(fabric[band][:, ::-1], axis=1)[:, ::-1]
        if (between.sum(axis=1) >= max(2, .02*w)).sum() < .04*h:
            return matte
    if (gap & patch).sum() < (.012 if faint else .03)*h*w:
        return matte
    result = matte.copy()
    result[box][gap] = np.minimum(result[box][gap], np.rint(255*(distance[gap]/threshold)**2))
    return result


def isolated_surface(mask):
    """Exclude only small, remote border fragments across a clear strip of air."""
    alpha = np.array(mask)
    solid = alpha >= 128
    total = solid.sum()
    if total < 400:
        return mask
    for side in (alpha, alpha.T):
        columns = np.flatnonzero((side >= 16).any(axis=0))
        if not len(columns):
            continue
        for j in np.flatnonzero(np.diff(columns) > max(4, .08*np.ptp(columns))):
            for patch in (side[:, :columns[j]+1], side[:, columns[j+1]:]):
                if patch.shape[1] < .16*side.shape[1] and (patch >= 128).sum() < .005*total:
                    patch[:] = 0
    return Image.fromarray(alpha)


class Segmenter:
    def __init__(self, model: Path):
        self.session = cpu_session(model)
        self.input = self.session.get_inputs()[0].name
        self.output = self.session.get_outputs()[0].name

    def extract(self, photo: Image.Image) -> tuple[Image.Image, Image.Image, str]:
        alpha = np.asarray(photo.getchannel("A"))
        if np.mean(alpha < 16) > 0.01:
            matte = alpha.copy()
            source = "existing alpha"
        else:
            matte = clear_sleeve_gaps(photo, self.predict(photo.convert("RGB")))
            source = "U²-Net-p with guided alpha refinement v4"

        coverage = np.mean(matte > 127)
        if not 0.015 <= coverage <= 0.995:
            raise ExtractionError("A distinct foreground could not be separated. Try a photo with a clearer background.")

        matte_image = Image.fromarray(matte)
        if source != "existing alpha":
            matte_image = isolated_surface(matte_image)
        cutout = photo.copy()
        cutout.putalpha(matte_image)
        return cutout, matte_image, source

    def predict(self, photo: Image.Image) -> np.ndarray:
        resized = ImageOps.contain(photo, (320, 320), Image.Resampling.BILINEAR)
        left, top = (320 - resized.width) // 2, (320 - resized.height) // 2
        frame = Image.new("RGB", (320, 320), (240, 240, 240))
        frame.paste(resized, (left, top))
        pixels = np.asarray(frame, dtype=np.float32) / 255
        pixels = (pixels - np.array([0.485, 0.456, 0.406], dtype=np.float32)) / np.array(
            [0.229, 0.224, 0.225], dtype=np.float32,
        )
        tensor = np.ascontiguousarray(pixels.transpose(2, 0, 1)[None])
        mask = self.session.run([self.output], {self.input: tensor})[0][0, 0]
        mask = mask[top:top + resized.height, left:left + resized.width]
        low, high = float(mask.min()), float(mask.max())
        if not np.isfinite([low, high]).all() or high - low < 0.1:
            raise ExtractionError("The model did not find a usable foreground mask.")
        scaled = (mask - low) / (high - low)
        resized_mask = Image.fromarray(scaled).resize(photo.size, Image.Resampling.BILINEAR)
        return refine_matte(photo, np.asarray(resized_mask))


def possible_wearer(mask: Image.Image) -> bool:
    """A single solid head above shoulders on a tall subject, unlike straps or a collar."""
    solid = np.asarray(mask) >= 128
    rows = np.flatnonzero(solid.any(axis=1))
    cols = np.flatnonzero(solid.any(axis=0))
    if not len(rows):
        return False
    shape = solid[rows[0]:rows[-1]+1, cols[0]:cols[-1]+1]
    h, w = shape.shape
    if w < 16 or h < 1.55*w:
        return False
    # A continuous expanding knit collar over a solid waist and level
    # band is not a separated head. Independent classifier vetoes remain.
    if h < 2*w and shape[round(.93*h):round(.97*h)].mean() > .8:
        from .structure import features
        if features(mask).get("shoulder") in {"neck band", "halter"}:
            return False
    # Measure the span as well as occupancy so two thin straps, deep V
    # necks and open hood outlines cannot count as a head.
    cap = shape[round(.10*w):round(.30*w)]
    left, right = cap.argmax(axis=1), w-cap[:, ::-1].argmax(axis=1)
    span = right-left
    single = (cap.sum(axis=1) >= .85*span) & (span >= .18*w) & (span <= .63*w)
    inset = (left >= .08*w) & (right <= .92*w)
    shoulders = shape[round(.55*w):round(.78*w)]
    return bool((single & inset).mean() >= .8 and shoulders.mean() > .65
                and shoulders.mean() > 1.45*cap.mean())


def isolated_trousers(mask: Image.Image) -> bool:
    """Require a full waistband, mirrored leg runs and two flat, level cuffs."""
    solid = np.asarray(mask) >= 128
    rows = np.flatnonzero(solid.any(axis=1))
    cols = np.flatnonzero(solid.any(axis=0))
    if not len(rows):
        return False
    t, b, l, r = rows[0], rows[-1], cols[0], cols[-1]
    shape = solid[t:b+1, l:r+1]
    h, w = shape.shape
    if min(t, l, mask.width-1-r, mask.height-1-b) < 3 or w < 70 or not 1.8 < h/w < 3.6:
        return False
    if not shape[round(.02*h):round(.12*h), round(.20*w):round(.80*w)].all():
        return False
    if shape[:round(.025*h)].mean() < .50:
        return False
    for fraction in (.36, .5, .7, .86, .92, .98, .99):
        row = shape[round(fraction*(h-1))]
        edges = np.flatnonzero(np.diff(np.r_[False, row, False]))
        if len(edges) != 4:
            return False
        a, b, c, d = edges
        if min(b-a, d-c) < .14*w or max(abs(w-a-d), abs(w-b-c)) > .08*w:
            return False
        if fraction == .92:
            cuffs = edges
        if fraction > .92 and np.max(abs(edges-cuffs)) > .05*w:
            return False
    return True

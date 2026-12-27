"""Front views where the cuffs fall beside the hem instead of spreading out."""
from dataclasses import replace

import numpy as np
from PIL import Image

from .calibration import body_landmarks
from .construction import ease_profile
from .mesh import Mesh, pair
from .panels import rail_mesh
from .profiles import FitError
from .proportions import measure, torso_extent


def outline(alpha, off=False):
    mask = np.asarray(alpha) >= 128
    y, x = np.nonzero(mask)
    if not len(x):
        return
    l, r, t, b = map(int, (x.min(), x.max(), y.min(), y.max()))
    w, h = r-l, b-t
    if (min(w, h) < 75 or t < 2 or
            w < .42*alpha.width or not .74 < h/w < 1.78):
        return
    patch = mask[t:b+1, l:r+1]
    # A flared cuff can touch a side border. Require the entire
    # shoulder, elbow and forearm above it, plus both cuff ends below.
    if (l < 2 or alpha.width-r-1 < 2) and (
            h <= .93*w or patch[:round(.9*h), :2].any() or patch[:round(.9*h), -2:].any()):
        return
    # A continuous shoulder yoke narrows towards the neck. Below it
    # require two real cuff ends, separated from the central hem.
    shoulder = patch[round(.10*h)]
    mid = patch[round(.4*h):round(.7*h), round(.3*w):round(.7*w)]
    # For a deep square opening require two substantial shoulder
    # blocks, an empty centre and a continuous yoke beneath the cut.
    square = (h > w and not shoulder[round(.35*w):round(.65*w)].any()
              and min(shoulder[:w//2].sum(), shoulder[w//2:].sum()) > .12*w
              and patch[round(.18*h), round(.22*w):round(.78*w)].all())
    if mid.mean() < .93 or (not off and not square and not .31 < shoulder.mean() < .91):
        return
    ends = h-np.argmax(patch[::-1], axis=0)
    hem = np.median(ends[round(.39*w):round(.61*w)])
    if not .62*h < hem <= h:
        return
    if h <= .93*w:
        # A wide silhouette requires two distinct cuff ends.
        ends_row = patch[round((hem+h)/2)]
        if hem > .90*h:
            # A shirt hem can reach the cuffs. Require clear gaps
            # separating the centre and both sleeve ends above the hem.
            for side in (patch, patch[:, ::-1]):
                zone = side[round(.84*h):round(.94*h)]
                separated = ((~zone[:, round(.14*w):round(.32*w)]).any(axis=1)
                             & zone[:, :round(.14*w)].any(axis=1) & zone[:, w//2])
                if separated.mean() < .65:
                    return
        elif ends_row[round(.34*w):round(.66*w)].any():
            return
    elif alpha.height-b-1 < 2:
        return
    for side in (patch, patch[:, ::-1]):
        zone = side[round(.69*h):, :round(.37*w)]
        extent = h-np.argmax(side[::-1], axis=0)
        if np.median(extent[round(.08*w):round(.14*w)]) < .87*h:
            return
        gap = np.minimum.accumulate((~zone)[::-1], axis=0).sum(axis=0)
        if np.count_nonzero(gap[round(.14*w):round(.34*w)] > .024*h) < max(2, .009*w):
            return
    return l, t, w, h, float(hem)


def sleeve_surface(image, off=False):
    """Remove only mirrored, bottom-connected background wedges between panels."""
    box = outline(image.getchannel("A"), off)
    if box is None:
        return image, {}
    l, t, w, h, _ = box
    pixels = np.array(image)
    patch = pixels[t:t+h+1, l:l+w+1]
    face = patch[round(.6*h):round(.8*h), round(.38*w):round(.62*w), :3]
    # Compact layouts already have isolated cuffs and may reach the frame edge.
    if h <= .93*w:
        return image, {"shoulder": pair(l+.19*w, l+.81*w, t+.08*h), "hanging": True}
    backdrop = np.median(pixels[t+h+1:, l:l+w, :3], axis=(0, 1))
    if np.linalg.norm(backdrop-np.median(face, axis=(0, 1))) > 105:
        gaps = []
        for side in (patch, patch[:, ::-1]):
            strip = side[round(.4*h):, round(.10*w):round(.29*w)]
            match = np.linalg.norm(strip[:, :, :3]-backdrop, axis=2) < 140
            connected = np.minimum.accumulate((match | (strip[:, :, 3] < 128))[::-1], axis=0)[::-1]
            if connected.sum(axis=1).max() >= .018*w and connected[round(.62*len(strip))].any():
                gaps.append((strip, connected & match))
        if len(gaps) == 2:
            for strip, gap in gaps:
                # Anti-aliased edges retain some of the surrounding background.
                distance = np.linalg.norm(strip[:, :, :3]-backdrop, axis=2)
                # Follow a slanting gap out to both cloth edges. Never
                # detach a highlight elsewhere on the same scanline.
                for row, line in enumerate(gap):
                    for column in np.flatnonzero(np.diff(np.r_[False, line, False])):
                        for direction in (-1, 1):
                            x = column if direction == 1 else column-1
                            while 0 <= x < len(line) and not line[x] and distance[row, x] < 254:
                                line[x] = True
                                x += direction
                strip[gap, 3] = 0
    return Image.fromarray(pixels), {"shoulder": pair(l+.19*w, l+.81*w, t+.08*h), "hanging": True}


def hanging_mesh(alpha, family, hints):
    off = family == "off-shoulder"
    box = outline(alpha, off)
    if box is None:
        raise FitError("Show both cuffs, the complete shoulders and the lower edge of the garment.")
    l, t, w, h, hem = box
    patch = np.asarray(alpha)[t:t+h+1, l:l+w+1] >= 128
    # Project the sustained gap towards the armpit. When the sleeve
    # touches the torso, use the cuff's inner edge as a low-confidence seam.
    seams, cuffs = [], []
    for side in (patch, patch[:, ::-1]):
        section = side[round(.65*h):round(.83*h), round(.12*w):round(.29*w)]
        gap = np.flatnonzero((~section).mean(axis=0) > .50)
        edge = np.flatnonzero(~side[round(.92*h), round(.1*w):round(.36*w)])
        seam = (.12 + np.median(gap)/w if len(gap) else
                .10 + edge[0]/w if len(edge) else .20)
        seams.append(float(np.clip(seam, .16, .245)))
        cuffs.append(float(np.median(h-np.argmax(side[::-1, round(.06*w):round(.13*w)], axis=0))))
    left, right = l+w*seams[0], l+w*(1-seams[1])
    levels = {"shoulder": .08, "armpit": .32, "bust": .40, "waist": .72, "hem": .975}
    src = {key: pair(left, right, t+f*hem) for key, f in levels.items()}
    # A broad cuff in front of the hem must remain on its own panel.
    bottom = patch[round((h+hem)/2)]
    if hem < .9*h:
        for index, side in enumerate((bottom, bottom[::-1])):
            occupied = np.flatnonzero(side[:round(.36*w)])
            if len(occupied) and occupied[-1] > seams[index]*w:
                src["hem"][index, 0] = l+occupied[-1]+2 if not index else l+w-occupied[-1]-2
    if not off:
        # With a sloping yoke some of the visible upper-body width
        # belongs to the arm. Follow the outer contour to its bend.
        src["shoulder"] = pair(l+.305*w, l+.695*w, t+.135*hem)
        for key in ("armpit", "bust"):
            y = round(src[key][0, 1]-t)
            for index, side in enumerate((patch, patch[:, ::-1])):
                inset = max(seams[index]*w, np.argmax(side[y])+.108*w)
                src[key][index, 0] = l+inset if index == 0 else l+w-inset
    # Vertically hanging sleeves conceal part of the torso. The yoke
    # and cuff overlap would otherwise bias length towards a tunic.
    measurement_rows = {**src, "bust": pair(left, right, src["bust"][0, 1]),
                        "shoulder": pair(l+.14*w, l+.86*w, src["shoulder"][0, 1])}
    plan = measure(alpha, family, measurement_rows, hints=hints)
    plan.measurements["shoulderWidth"] = float(np.ptp(src["shoulder"][:, 0]))
    body = body_landmarks()
    style = str(hints.get("subcategory") or "").lower().split()
    default = "relaxed" if max(seams) > .21 else "regular"
    fit = ease_profile(hints.get("fit") or (style[0] if style else None), default)
    ease = fit["ease"]
    centre = body["bustCenter"][0]
    seat = body["neckBase"][1] + (49 if off else -11)
    width = (body["bustRight"][0]-body["bustLeft"][0]) * (1+ease["bust"])
    scale = width/(right-left)
    pit = body["armpitLeft"][1]+(24 if off else 4)
    bust = max(pit+23, body["bustCenter"][1])
    if plan.target < bust+55:
        raise FitError("The torso is too short to separate from the hanging sleeves.")
    heights = [seat+(pit-seat)*.25, pit, bust, bust+.55*(plan.target-bust),
               plan.target-.025*(plan.target-bust)/.60]
    dst = {}
    for key, y in zip(levels, heights):
        span = max(width, np.ptp(torso_extent(y))+12)
        if off:
            span = max(span, np.interp(y, [bust, plan.target], [width, np.ptp(torso_extent(plan.target))+12]))
        if key == "shoulder":
            span = width*(.91 if off else .80)
        if key == "waist":
            span = max(span*(1 if off else .98), np.ptp(torso_extent(y))+12)
        dst[key] = pair(centre-span/2, centre+span/2, y)
    rows = [(pair(*src["shoulder"][:, 0], t-.02*hem), pair(*dst["shoulder"][:, 0], seat-.02*(pit-seat)/.32)),
            *zip(src.values(), dst.values()),
            (pair(*src["hem"][:, 0], t+1.03*h), pair(*dst["hem"][:, 0], plan.target+(1.03*h-hem)*(plan.target-bust)/(.6*hem)))]
    if hem < .90*h:
        # If the cuffs extend below the hem, reach their inner edges
        # before the torso runs out, so no cuff pixels follow the hips.
        front, _ = rows[-3]
        front[:, 0] += .86*(src["hem"][:, 0]-front[:, 0])
    # Keep folds and plackets near the centre vertical even as the
    # side panels widen over the hips. Distribute shear symmetrically.
    torso_rows = [(np.linspace(*a, 5), np.linspace(*b, 5)) for a, b in rows]
    torso = rail_mesh(torso_rows, src, dst, scale, "upper")
    panels, tips, ends = [], [], []
    for index, (name, sign) in enumerate((("Left", -1), ("Right", 1))):
        stations = []
        side = patch if not index else patch[:, ::-1]
        for j, (a, b) in enumerate(rows[:3]):
            # Measure where the sloping shoulder meets each rail. The
            # outer padding is transparent and has no effect on sleeve width.
            inner = b[index]
            u = min(h, max(0, round(a[index, 1]-t)))
            outside = np.argmax(side[u])
            seam = abs(a[index, 0]-(l if not index else l+w))
            distance = max(.09*w, seam-outside)
            outer = body["shoulderEdge"+name][0] + sign*(4 if j == 1 else 15)
            radius = (outer-inner[0])*sign
            width_here = min(seam*1.04, distance+.07*w)
            if j < 2 and not off:
                bound = min(np.argmax(row) for row in side[:round(.14*hem)+1])
                width_here = max(.125*w, seam-bound+.025*w)
                distance = max(.09*w, seam-bound)
            stretch = min(scale*1.96, radius/distance) if j else min(scale*1.15, 92/width_here)
            stations.append((np.array([a[index], a[index]+[sign*width_here, 0]]),
                             np.array([inner, inner+[sign*width_here*stretch, 0]])))
        elbow, wrist = (np.array(body[joint+name]) for joint in ("elbow", "wrist"))
        for fraction, point, radius in ((.59, elbow, 38*(1+ease["upperArm"])),
                                        (.985, wrist, 30*(1+ease["forearm"]))):
            y = t+fraction*cuffs[index]
            tangent = wrist-elbow if fraction > .8 else elbow-np.array(body["shoulder"+name])
            normal = sign*np.array([tangent[1], -tangent[0]])/np.linalg.norm(tangent)
            outer = point + radius*normal
            inner = point - radius*normal
            edge = np.interp(y, [a[index, 1] for a, _ in rows], [a[index, 0] for a, _ in rows])
            band = abs(edge-(l if not index else l+w))
            # Make the arm axis pass through visible fabric. Do not
            # include the empty margin around a tapering cuff in its width.
            row = min(h, round(y-t))
            margin = min(.28*band, np.argmax(side[row]))
            ratio = band*1.08/(band-margin)
            if fraction > .8 and h <= .93*w:
                # Locate the actual cuff inside its panel, excluding
                # empty space between the narrow cuff and the hem.
                end = side[round(.88*cuffs[index]):round(.96*cuffs[index]), :round(band)]
                support = np.flatnonzero(end.mean(axis=0) >= .5)
                if len(support) > .08*w:
                    offset = band-(support[0]+support[-1])/2
                    sleeve_width = max(.6*band, len(support))
                    inner = point-normal*(2*radius*offset/sleeve_width)
                    outer = inner+normal*2*radius
                    ratio = band*1.08/sleeve_width
            stations.append((np.array([[edge, y], [edge+sign*band*1.08, y]]),
                             np.array([inner, inner+ratio*(outer-inner)])))
        tips.append(np.array([edge+sign*band*.5, y]))
        ends.append(point)
        stations.append((stations[-1][0]+[0, t+1.03*h-y],
                         stations[-1][1]+(wrist-elbow)*(t+1.03*h-y)/(.425*cuffs[index])))
        if sign < 0:
            stations = [(a[::-1], b[::-1]) for a, b in stations]
        panels.append(rail_mesh(stations, {}, {}, scale, "upper"))
    src["sleeve"], dst["sleeve"] = np.array(tips), np.array(ends)
    panels.append(torso)
    triangles, lengths, offset = [], [], 0
    for panel in panels:
        triangles.extend(tuple(i+offset for i in triangle) for triangle in panel.triangles)
        lengths.append(len(panel.triangles))
        offset += len(panel.source)
    plan = replace(plan, structure={**plan.structure, "fit": fit["style"], "sleeveLength": "long",
                                   "sleeveLayout": "hanging", "structuralConfidence": "low"})
    return Mesh(np.vstack([p.source for p in panels]), np.vstack([p.target for p in panels]),
                triangles, src, dst, scale, tuple(lengths), proportions=plan)

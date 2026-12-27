"""Shared fabric stations for garments without conventional sleeve seams."""
from dataclasses import replace

import numpy as np

from ..structure import features
from .calibration import body_landmarks, torso_extent
from .panels import rail, rail_mesh
from .profiles import FitError


def upper_kind(mask):
    cues = features(mask)
    shoulder = cues.get("shoulder")
    if cues.get("torso") in {"structured corset", "peplum"}:
        return cues["torso"]
    if shoulder in {"neck band", "halter", "one shoulder", "cold shoulder", "off shoulder"}:
        return shoulder


class Stations:
    """Sample both edges, but keep the fabric centre fixed through asymmetric cuts."""

    def __init__(self, mask):
        a = np.asarray(mask) >= 128
        y, x = np.where(a)
        self.x, self.y = x.min(), y.min()
        self.w, self.h = np.ptp(x)+1, np.ptp(y)+1
        self.a = a[self.y:self.y+self.h, self.x:self.x+self.w]
        self.c = self.x+(self.w-1)/2
        self.body = body_landmarks()
        self.center = self.body["waistCenter"][0]
        self.rows, self.source, self.target = [], {}, {}

    def edges(self, pos):
        row = round(pos*(self.h-1))
        for r in sorted(range(max(0, row-4), min(self.h, row+5)), key=lambda r: abs(row-r)):
            x = np.flatnonzero(self.a[r])
            if len(x) >= 2:
                return self.x+x[[0,-1]]
        raise FitError("No continuous edge at a bodice support.")

    def span(self, pos):
        return np.median([np.ptp(self.edges(np.clip(pos+d, 0, 1)))+1 for d in (-.015, 0, .015)])

    def add(self, name, pos, height, width, bend=0):
        # Width is the full projected fabric plane. Leave cutaways and gaps empty.
        y = self.y+pos*(self.h-1)
        x = np.linspace(-.55, .55, 9)
        def project(u):
            return np.column_stack((self.center+u*width, height+bend*(1-(u/.55)**2)))
        self.rows.append((rail(self.c+x*self.w, y), project(x)))
        if name:
            limits = self.edges(np.clip(pos, .025, .975))
            self.source[name] = rail(limits, y)
            self.target[name] = project((limits-self.c)/self.w)

    def build(self, kind, coverage="upper"):
        rows = list(self.rows)
        scale = (np.ptp(self.target["bust"][:, 0])/np.ptp(self.source["bust"][:, 0]))
        for index, sign in ((0,-1), (-1,1)):
            src, dst = self.rows[index]
            rows.insert(0 if sign < 0 else len(rows), (src+[0,sign*4], dst+[0,sign*4*scale]))
        mesh = rail_mesh(rows, self.source, self.target, scale, coverage)
        return replace(mesh, panel_kind=kind)


def upper_mesh(mask, kind):
    p = Stations(mask)
    body = p.body
    bust, under, waist, hip = [body[k][1] for k in ("bustCenter","underbust","waistCenter","upperHipLeft")]
    collar, arm = body["neckBase"][1], body["armpitLeft"][1]
    shoulders = body["sleeveOuterRight"][0]-body["sleeveOuterLeft"][0]

    def contact(name, pos, y, ease=7, sample=None):
        left, right = torso_extent(y)
        span = p.span(pos if sample is None else sample)
        p.add(name, pos, y, (right-left+ease)*p.w/span)

    if kind == "structured corset":
        # Anchor cups independently of the depth of the central notch.
        depth = p.a[:, p.w//2].argmax()/p.h
        peak = arm-np.clip(25+depth*p.h*250/p.w, 48, 83)
        p.add("neckline", 0, peak, 249)
        contact("bust", .29, bust)
        contact("underbust", .43, under)
        contact("waist", .69, waist)
        contact(None, .85, (waist+hip)/2, 10)
        # Stop measuring width before the side seams end. Never expand the point.
        contact("hem", 1, hip+10, 8, .84)
    elif kind in {"neck band", "halter", "one shoulder"}:
        single = kind == "one shoulder"
        p.add("neckline", 0, collar if single else (body["neckLeft"][1]+5), 250)
        p.add(None, .19, collar+57 if single else collar+30, 252)
        contact("bust", .43, bust)
        contact("underbust", .54, under)
        contact("waist", .79, waist)
        contact("hem", 1, hip, 12, .94)
    elif kind == "cold shoulder":
        # Lateral ties and the front straps share the fabric plane. Infer
        # torso scale beneath the ties, never from their outer endpoints.
        trunk = p.span(.64)
        p.add("shoulder", 0, collar, 206*p.w/p.span(.06))
        p.add("neckline", .26, arm-30, .93*shoulders)
        p.add("bust", .43, bust, 249*p.w/trunk)
        p.add("underbust", .55, under, 226*p.w/trunk)
        contact("waist", .79, waist, 14)
        contact("hem", 1, hip, 12, .94)
    elif kind == "off shoulder":
        p.add("neckline", 0, body["shoulderEdgeLeft"][1], shoulders, 20)
        p.add(None, .25, arm, shoulders, 16)
        contact("bust", .36, bust)
        contact("underbust", .50, under)
        contact("waist", .78, waist)
        contact("hem", 1, hip, 10, .94)
    else:
        # Preserve both sleeve caps and the gathered skirt below the seam.
        p.add("shoulder", 0, collar, shoulders+25)
        p.add("neckline", .22, arm-28, shoulders+55)
        p.add("bust", .36, bust, shoulders+65)
        contact("underbust", .47, under, 15)
        contact("waist", .66, waist, 12)
        p.add("hem", 1, body["hipLeft"][1], shoulders+25)
    return p.build(kind)

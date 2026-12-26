"""Ordered seam rails shared by the lower and full-length meshes."""
import numpy as np

from .mesh import Mesh
from .profiles import FitError


def rail_mesh(rows, source_marks, target_marks, scale, coverage):
    """Each station contains corresponding source and target rails in left-to-right order."""
    source = np.array([row[0] for row in rows], dtype=float)
    target = np.array([row[1] for row in rows], dtype=float)
    for rails in (source, target):
        if np.any(np.diff(rails[:, :, 0], axis=1) <= 0) or np.any(np.diff(rails[:, :, 1], axis=0) <= 0):
            raise FitError("The visible seams cross or overlap. Try a flat, front-facing photograph.")
    columns = source.shape[1]
    flat_source, flat_target = source.reshape(-1, 2), target.reshape(-1, 2)

    def worst(faces):
        # Compare both diagonals with the renderer's exact limits. Never
        # change a shared edge, control position or material sample.
        result = 0.
        for face in faces:
            a, b = flat_source[list(face)], flat_target[list(face)]
            u, v = (a[1:]-a[0]).T, (b[1:]-b[0]).T
            if min(np.linalg.det(u), np.linalg.det(v)) < 1:
                return float("inf")
            hi, lo = np.linalg.svd(v @ np.linalg.inv(u), compute_uv=False)
            result = max(result, hi/(4.2*lo), hi/(3.6*scale), .25*scale/lo)
        return result

    triangles = []
    for row in range(len(rows) - 1):
        for column in range(columns - 1):
            a = row * columns + column
            b = a + columns
            primary = ((a, a+1, b), (b, a+1, b+1))
            alternative = ((a, a+1, b+1), (a, b+1, b))
            triangles.extend(min((primary, alternative), key=worst))
    return Mesh(source.reshape(-1, 2), target.reshape(-1, 2), triangles, source_marks, target_marks,
                scale, coverage=coverage)


def rail(xs, y):
    return np.column_stack((xs, np.full(len(xs), y)))


def padded(xs, pad):
    return [xs[0] - pad, *xs, xs[-1] + pad]


def connected_mesh(parts, scale, coverage):
    """Weld identical control vertices, including the two halves of a crotch rail.

    Require agreement in both spaces. A shared texture point alone is not a
    seam if the panels intentionally separate on the body.
    """
    indices, source, target, triangles = {}, [], [], []
    src, dst = {}, {}
    for part in parts:
        src.update(part.source_landmarks)
        dst.update(part.target_landmarks)
        mapping = []
        for a, b in zip(part.source, part.target, strict=True):
            key = (*a, *b)
            if key not in indices:
                indices[key] = len(source)
                source.append(a)
                target.append(b)
            mapping.append(indices[key])
        triangles.extend(tuple(mapping[i] for i in face) for face in part.triangles)
    return Mesh(np.array(source), np.array(target), triangles, src, dst, float(scale), coverage=coverage)

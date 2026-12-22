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
    triangles = []
    for row in range(len(rows) - 1):
        for column in range(columns - 1):
            a = row * columns + column
            b = a + columns
            triangles.extend(((a, a + 1, b), (b, a + 1, b + 1)))
    return Mesh(source.reshape(-1, 2), target.reshape(-1, 2), triangles, source_marks, target_marks,
                scale, coverage=coverage)


def rail(xs, y):
    return np.column_stack((xs, np.full(len(xs), y)))


def padded(xs, pad):
    return [xs[0] - pad, *xs, xs[-1] + pad]

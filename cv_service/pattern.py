"""Use repetitive foreground colour bands to corroborate a striped pattern."""
import numpy as np
from PIL import Image

from .colour import lab


def band_signal(image: Image.Image, axis: int) -> float:
    values = np.asarray(image)
    if axis == 1:
        values = values.transpose(1, 0, 2)
    height, width = values.shape[:2]
    centre = values[round(height * .24):round(height * .88), round(width * .27):round(width * .73)]
    if min(centre.shape[:2]) < 12 or np.mean(centre[:, :, 3] >= 225) < .94:
        return 0.0
    lightness = lab(centre[:, :, :3])[:, :, 0]
    first, second = np.array_split(lightness, 2, axis=1)
    profiles = [band.mean(axis=1) for band in (first, second)]
    if min(profile.std() for profile in profiles) < 4 or np.corrcoef(profiles)[0, 1] < .67:
        return 0.0
    profile = np.mean(profiles, axis=0)
    x = np.arange(len(profile))
    profile -= np.polyval(np.polyfit(x, profile, 1), x)
    energy = float(profile @ profile)
    if energy < 18 * len(profile):
        return 0.0
    last = len(profile) // 3
    correlations = [float(profile @ profile) / energy]
    correlations.extend(float(profile[:-lag] @ profile[lag:]) / energy for lag in range(1, last + 1))
    return max((correlations[lag] for lag in range(4, last)
                if correlations[lag - 1] < correlations[lag] >= correlations[lag + 1]
                and min(correlations[1:lag]) <= -.22), default=0.0)


def stripe_evidence(cutout: Image.Image) -> float:
    bounds = cutout.getchannel("A").point(lambda value: 255 if value >= 128 else 0).getbbox()
    if bounds is None:
        return 0.0
    sample = cutout.crop(bounds)
    sample.thumbnail((144, 144), Image.Resampling.BILINEAR)
    signals = sorted((band_signal(sample, 0), band_signal(sample, 1)))
    if signals[0] >= .40 or signals[1] < .43:
        return 0.0
    return round(signals[1], 5)

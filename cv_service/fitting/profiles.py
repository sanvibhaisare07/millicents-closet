"""Profile-specific constraints and the shared sleeved-top entry points."""
from contextlib import contextmanager
from dataclasses import dataclass


@dataclass(frozen=True)
class Profile:
    required: tuple[str, ...]
    optional: tuple[str, ...]
    upper_target: tuple[str, str]
    ease: float
    body_blend: float
    min_aspect: float
    max_aspect: float


SLEEVED_PROFILES = {"tee", "off-shoulder"}

PROFILES = {
    "camisole": Profile(("shoulder", "neckline", "bust", "waist", "hem"), ("strapAttachment",),
                        ("strapSeatLeft", "strapSeatRight"), 1.01, .32, .60, 2.25),
    "tank": Profile(("shoulder", "neckline", "bust", "waist", "hem"), ("strapAttachment",),
                    ("strapSeatLeft", "strapSeatRight"), 1.04, .31, .59, 2.25),
    "strapless": Profile(("neckline", "bust", "waist", "hem"), (),
                         ("bustLeft", "bustRight"), 1.00, .45, .38, 1.65),
    "tee": Profile(("shoulder", "sleeve", "armpit", "bust", "waist", "hem"), ("neckline",),
                   ("shoulderLeft", "shoulderRight"), 1.06, .25, .41, 1.65),
}
PROFILES["off-shoulder"] = PROFILES["tee"]


class FitError(ValueError):
    """The input or requested deformation cannot produce a reliable preview."""

    def __init__(self, message: str, kind: str = "landmarks"):
        super().__init__(message)
        self.kind = kind


@contextmanager
def fitting_stage(stage):
    """Keep the queue's failure kind stable and expose a finer diagnostic stage."""
    try:
        yield
    except FitError as error:
        error.stage = getattr(error, "stage", stage)
        raise

"""CPU session creation shared by the segmentation and CLIP models."""
from pathlib import Path

import onnxruntime as ort

from .config import cpu_threads


def cpu_session(model: Path) -> ort.InferenceSession:
    options = ort.SessionOptions()
    options.intra_op_num_threads = cpu_threads()
    options.inter_op_num_threads = 1
    return ort.InferenceSession(str(model), sess_options=options, providers=["CPUExecutionProvider"])

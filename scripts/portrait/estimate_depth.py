"""Estimate relative inverse depth with Depth Anything V2 Small (float32 ONNX).

Run prepare.py first, then: python scripts/portrait/estimate_depth.py
Requires onnxruntime, NumPy, SciPy and Pillow. Weights are cached outside
the shipped assets. Each 16-bit output matches its source image exactly.
"""

import hashlib
import json
import sys
import time
import urllib.request

import numpy as np
from PIL import Image

from prepare import PROOFS, SOURCES, WORK, contact_sheet


# The ordinary environment can also supply ORT with pip install onnxruntime.
sys.path.append(str(WORK / "depth-libs"))
import onnxruntime as ort


WEIGHTS = WORK / "depth-v2-small.onnx"
MODEL_URL = "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model.onnx"
MODEL_SHA256 = "afb6a5c28f3b6bf1618c6e43f02073ef9dfdc70e937502d51603e57b0a1df10c"
MEAN = np.array([0.485, 0.456, 0.406], np.float32)
STD = np.array([0.229, 0.224, 0.225], np.float32)


def model_path():
    if not WEIGHTS.is_file():
        partial = WEIGHTS.with_suffix(".part")
        urllib.request.urlretrieve(MODEL_URL, partial)
        partial.replace(WEIGHTS)
    with WEIGHTS.open("rb") as file:
        digest = hashlib.file_digest(file, "sha256").hexdigest()
    if digest != MODEL_SHA256:
        raise ValueError(f"Unexpected model SHA-256: {digest}")
    return WEIGHTS


def input_tensor(rgb, shape):
    # DPT uses bicubic RGB input, unit rescale and ImageNet mean/std.
    # The dynamic export accepts the aspect-preserving lower-bound scale;
    # both spatial axes must be divisible by the ViT's 14-pixel patch size.
    width, height = rgb.size
    ratio = 518 / min(width, height)
    dimensions = (max(14, round(width * ratio / 14) * 14),
                  max(14, round(height * ratio / 14) * 14))
    if isinstance(shape[-2], int) and isinstance(shape[-1], int):
        target = (shape[-1], shape[-2])
        ratio = min(target[0] / width, target[1] / height)
        dimensions = (round(width * ratio), round(height * ratio))
        x, y = (target[0] - dimensions[0]) // 2, (target[1] - dimensions[1]) // 2
        array = np.asarray(rgb.resize(dimensions, Image.Resampling.BICUBIC))
        array = np.pad(array, ((y, target[1] - dimensions[1] - y),
                               (x, target[0] - dimensions[0] - x), (0, 0)),
                       mode="edge")
        bounds = (x, y, x + dimensions[0], y + dimensions[1])
    else:
        array = np.asarray(rgb.resize(dimensions, Image.Resampling.BICUBIC))
        bounds = (0, 0, *dimensions)
    normalized = (array.astype(np.float32) / 255 - MEAN) / STD
    return np.ascontiguousarray(normalized.transpose(2, 0, 1)[None]), bounds


def main():
    WORK.mkdir(parents=True, exist_ok=True)
    PROOFS.mkdir(parents=True, exist_ok=True)
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    options.inter_op_num_threads = 1
    session = ort.InferenceSession(str(model_path()), options,
                                   providers=["CPUExecutionProvider"])
    input_info = session.get_inputs()[0]
    proof_items = {}
    report = {"model": MODEL_URL, "sha256": MODEL_SHA256,
              "runtime": ort.__version__, "provider": session.get_providers()[0],
              "input": input_info.name, "output": session.get_outputs()[0].name,
              "encoding": "per-image min-max relative inverse depth, high = near",
              "images": {}}
    for name in ("front", "side", "photo"):
        source = SOURCES[name] if name == "photo" else WORK / f"{name}.png"
        rgb = Image.open(source).convert("RGB")
        tensor, bounds = input_tensor(rgb, input_info.shape)
        started = time.perf_counter()
        result = np.squeeze(session.run(None, {input_info.name: tensor})[0])
        runtime = round(time.perf_counter() - started, 3)
        assert result.ndim == 2 and np.isfinite(result).all()
        depth = Image.fromarray(result.astype(np.float32))
        depth = depth.resize((tensor.shape[-1], tensor.shape[-2]), Image.Resampling.BICUBIC)
        depth = np.asarray(depth.crop(bounds).resize(rgb.size, Image.Resampling.BICUBIC))
        minimum, maximum = float(depth.min()), float(depth.max())
        if maximum <= minimum:
            raise ValueError(f"Constant depth for {name}")
        normalized = (depth - minimum) / (maximum - minimum)
        Image.fromarray(np.rint(normalized * 65535).astype("uint16")).save(WORK / f"{name}-depth.png")
        proof_view = Image.fromarray(np.rint(normalized * 255).astype("uint8")).convert("RGB")
        proof_items[name] = (proof_view, Image.open(WORK / f"{name}-mask.png"))
        report["images"][name] = {"input_shape": list(tensor.shape), "size": list(rgb.size),
                                  "raw_min": minimum, "raw_max": maximum, "seconds": runtime}
        print(name, report["images"][name], flush=True)
    (WORK / "depth-inference.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    contact_sheet([(*proof_items["photo"], "Studio portrait"),
                   (*proof_items["front"], "Front clay"),
                   (*proof_items["side"], "Left profile clay")],
                  "Depth Anything V2 Small  /  inverse depth", "02-depth.jpg", is_depth=True)


if __name__ == "__main__":
    main()

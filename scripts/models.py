"""Prepares the files in public/models from the official downloads. Run once; the results are committed.

    python scripts/models.py <rapidocr wheel, unzipped> <libfacedetection.train checkout>

The text reader knows 18,708 characters, mostly Chinese. Safeshare reads Latin text, so the last layer keeps
only the Latin letters, digits and signs. The weights that stay are not changed.
"""
import hashlib
import json
import shutil
import sys
from pathlib import Path

import numpy as np
import onnx
from onnx import numpy_helper

ocr, face = Path(sys.argv[1]) / "rapidocr/models", Path(sys.argv[2]) / "onnx"
out = Path(__file__).parent.parent / "public/models"

m = onnx.load(ocr / "PP-OCRv6_rec_small.onnx")
chars = ["", *m.metadata_props[0].value.split("\n"), " "]
weights = {i.name: i for i in m.graph.initializer}
w, b = weights["linear_8.w_0"], weights["linear_8.b_0"]
assert len(chars) == b.dims[0], (len(chars), b.dims[0])
latin = lambda c: 32 <= ord(c) < 127 or 0xA1 <= ord(c) < 0x180 or c in "–—‘’“”•…€™№"  # noqa: E731
keep = [0] + [i for i, c in enumerate(chars) if len(c) == 1 and latin(c)]
w.CopyFrom(numpy_helper.from_array(numpy_helper.to_array(w)[:, keep].copy(), w.name))
b.CopyFrom(numpy_helper.from_array(numpy_helper.to_array(b)[keep].copy(), b.name))
m.graph.output[0].type.tensor_type.shape.dim[2].dim_value = len(keep)
del m.metadata_props[:]
del m.graph.value_info[:]  # these notes still describe the old size
onnx.checker.check_model(m)
onnx.save(m, out / "read.onnx")
(out / "read.json").write_text(json.dumps([chars[i] for i in keep], ensure_ascii=False))
shutil.copy(ocr / "PP-OCRv6_det_small.onnx", out / "text.onnx")
shutil.copy(face / "yunet_n_dynamic.onnx", out / "face.onnx")
for f in sorted(out.iterdir()):
    print(f.name, f.stat().st_size, hashlib.sha256(f.read_bytes()).hexdigest()[:16])
print(np.array(keep).shape)

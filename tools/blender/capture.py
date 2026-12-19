"""Extract the short sections we need from CMU optical trials 144_13 and 144_09."""
import json
from pathlib import Path
import c3d
import numpy as np

cache = Path(__file__).resolve().parents[2] / ".cache/mocap"


def sample(trial, start, impact, end):
    with (cache / f"{trial}.c3d").open("rb") as source:
        reader = c3d.Reader(source)
        names = [label.strip().split(":")[-1] for label in reader.point_labels]
        frames = np.stack([p for _, p, _ in reader.read_frames()])[start:end + 1]
    # Different marker sets can number the points differently.
    def average(*labels):
        points = frames[:, [names.index(x) for x in labels]]
        assert (points[:, :, 3] >= 0).all(), labels
        return points[:, :, :3].mean(axis=1)

    joints = dict(hip=average("LFWT", "RFWT", "LBWT", "RBWT"),
                  chest=average("LSHO", "RSHO"), crown=average("LFHD", "RFHD", "LBHD", "RBHD"))
    for side in "LR":
        for name in ["SHO", "ELB", "KNE", "ANK", "TOE", "FIN"]:
            joints[name + side] = average(side + name)
        joints["WR" + side] = average(side + "WRA", side + "WRB")
        joints["hip" + side] = average(side + "FWT", side + "BWT")
    # Resample each half independently so the contact key lands exactly on
    # the authoritative impact tick, even when the clip changes duration.
    times = np.r_[np.linspace(start, impact, 13), np.linspace(impact, end, 13)[1:]]
    return [{k: (p[round(t) - start] / 1000).round(5).tolist()
             for k, p in joints.items()} for t in times]


clips = {"punch": sample("13", 200, 234, 266), "kick": sample("09", 322, 394, 470)}
(cache / "clips.json").write_text(json.dumps(clips))

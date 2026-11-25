"""Build the registered point bust from the masks and depth produced by prepare.py.

Run from any directory with Python, numpy, scipy, scikit-image and Pillow.
Use --stage mesh to inspect the clay surface before writing the point asset.
"""

import argparse
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator
from scipy.optimize import differential_evolution
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / ".hero-work"
PROOFS = ROOT / "proofs" / "hero"
OUTPUT = ROOT / "public" / "hero"
if (WORK / "geom-py").is_dir():
    sys.path.insert(0, str(WORK / "geom-py"))
from skimage.measure import marching_cubes

STEP = 2.5
COUNT = 78_000
SEED = 41987


def smoothstep(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def profile(at, xs, values):
    xs = np.asarray(xs)
    return PchipInterpolator(xs, values)(np.clip(at, xs[0], xs[-1]))


def row_limits(mask):
    available = mask.any(axis=1)
    rows = np.flatnonzero(available)
    ys = np.arange(mask.shape[0])
    left = np.interp(ys, rows, mask[available].argmax(axis=1) - 0.5)
    right = np.interp(ys, rows, mask.shape[1] - mask[available, ::-1].argmax(axis=1) - 0.5)
    return left, right, rows[0], rows[-1]


def masked_blur(a, mask, sigma):
    return nd.gaussian_filter(a * mask, sigma) / np.maximum(0.00001, nd.gaussian_filter(mask, sigma))


def sample(a, y, x):
    return nd.map_coordinates(a, [y, x], order=1, mode="nearest", prefilter=False)


def soft_union(a, b, radius):
    h = np.maximum(radius - np.abs(a - b), 0) / radius
    return np.minimum(a, b) - h * h * radius * 0.25


def section(x, u, center_x, radius_x, front, back):
    radius_x = max(0.35, radius_x)
    radius_u = max(0.35, (back - front) * 0.5)
    return (np.hypot((x - center_x) / radius_x, (u - (front + back) * 0.5) / radius_u)
            - 1.0) * min(radius_x, radius_u)


def read_clay(which):
    mask = np.array(Image.open(WORK / f"{which}-mask.png")) > 127
    m = mask.astype("f4")
    light = np.asarray(Image.open(WORK / f"{which}.png").convert("L"), dtype="f4") / 255
    depth = np.asarray(Image.open(WORK / f"{which}-depth.png"), dtype="f4") / 65535
    inside = nd.distance_transform_edt(mask).astype("f4") - nd.distance_transform_edt(~mask).astype("f4")
    # Extend the surface colors across the antialiased outline before convolution.
    # Otherwise the white studio backdrop becomes a bright ring on every tangent.
    inner = nd.binary_erosion(mask, iterations=2)
    indices = nd.distance_transform_edt(~inner, return_distances=False, return_indices=True)
    light = light[tuple(indices)]
    mid = nd.gaussian_filter(light, 5)
    broad = nd.gaussian_filter(light, 22)
    fine = light - nd.gaussian_filter(light, 1.65)
    local = mid - broad
    gx = nd.sobel(nd.gaussian_filter(light, 0.75), axis=1) / 8
    gy = nd.sobel(nd.gaussian_filter(light, 0.75), axis=0) / 8
    edges = np.hypot(gx, gy)
    ink = np.clip(0.51 + (light - 0.54) * 0.96 + 2.1 * fine
                  + 1.55 * (light - mid) + 1.65 * local + 0.95 * edges, 0.15, 1.0)
    # Centimetre-scale depth relief, with a little original clay relief for cloth
    # and curls. The planar studio background never contributes to the offsets.
    depth_residual = np.clip(depth - masked_blur(depth, m, 26), -0.12, 0.12)
    relief = 58 * depth_residual + 3.2 * np.clip(light - broad, -0.20, 0.20)
    return mask, inside, ink.astype("f4"), relief.astype("f4")


def face_front(x, y):
    # A smooth mask that follows the curved hairline and top of the beard.
    # Its opaque core covers both clay lenses and their thin temples.
    ax = np.abs(x - 598)
    top = 126 + 64 * np.minimum(ax / 170, 1.0) ** 2.4
    bottom = 504 - 157 * np.minimum(ax / 177, 1.0) ** 2.65
    radius = 153 + 29 * np.exp(-((y - 300) / 79) ** 2)
    return (smoothstep(top - 7, top + 11, y) * (1 - smoothstep(bottom - 12, bottom + 10, y))
            * (1 - smoothstep(radius - 3, radius + 10, ax)))


def face_side(u, y):
    hairline = 124 + 155 * smoothstep(446, 550, u)
    beard = 487 - 145 * smoothstep(375, 526, u)
    forehead = 1 - smoothstep(515, 550, u)
    main = smoothstep(hairline - 8, hairline + 10, y) * (1 - smoothstep(beard - 12, beard + 12, y))
    temple = (1 - smoothstep(13, 27, np.abs(y - (269 + 0.13 * (u - 365)))))
    return np.maximum(main * forehead, temple * (1 - smoothstep(552, 571, u)))


def build_surface(front, side):
    fm, fd, _, frelief = front
    sm, sd, _, srelief = side
    fl, fr, _, _ = row_limits(fm)
    sl, sr, _, _ = row_limits(sm)
    # The two clay camera frames have equal scale; the crowns differ by three pixels.
    # Use the common physical y coordinates and carve against both original masks.
    row = np.arange(fm.shape[0])
    fle, fre, sle, sre = (nd.gaussian_filter1d(a, 7.5) for a in [fl, fr, sl, sr])
    common_x = nd.gaussian_filter1d((fle + fre) / 2, 11)
    full_radius = (fre - fle) / 2
    # Sculpt the sides of the skull underneath the ears. Keeping the ear outline
    # around an entire elliptical slice produces a ledge visible at 30 degrees.
    quiet_skull = profile(row, [249, 273, 301, 347, 384, 405, 427],
                          [181, 175, 168, 162, 162, 166, 167])
    skull_mix = smoothstep(242, 270, row) * (1 - smoothstep(396, 427, row))
    head_rx = np.minimum(full_radius, quiet_skull * skull_mix + full_radius * (1 - skull_mix))
    # The detached beard has its own round underside. It joins the neck in the
    # back and leaves the air pocket beneath the chin visible in the profile.
    beard_rx = 148 * np.sqrt(np.maximum(0, 1 - ((np.maximum(row, 534) - 534) / 100) ** 2))
    head_rx = np.minimum(head_rx, np.where(row > 525, beard_rx, 1e4))
    head_center = np.where(row < 545, common_x, 598 + (common_x - 598) * (1 - smoothstep(535, 567, row)))
    jaw_back = profile(row, [365, 396, 430, 464, 503, 540, 574, 598, 618, 628, 634],
                       [773, 747, 708, 662, 616, 575, 541, 513, 475, 451, 418])
    head_back = np.where(row < 365, sre, np.minimum(sre, jaw_back))
    # Interpolate the underlying blank facial profile from brow to chin with a
    # monotone cubic. The projecting frames and lens edges stay out of the mesh.
    clean_face = profile(row, [92, 125, 157, 195, 242, 295, 350, 420, 490, 545, 575, 605, 624, 633],
                         [442, 424, 411, 397, 387, 379, 374, 370.5, 370.5, 371, 373, 379, 392, 415])
    head_front = np.where(row < 92, sle, np.maximum(clean_face, sle))
    neck_rx = profile(row, [340, 374, 411, 454, 498, 528, 545, 555],
                      [1, 70, 104, 115, 124, 131, 139, 157])
    torso_rx = np.minimum(full_radius, np.where(row < 555, neck_rx, 1e4))
    neck_front = profile(row, [340, 370, 404, 446, 480, 516, 552, 583, 612, 636, 650],
                         [698, 620, 582, 552, 533, 519, 503, 492, 493, 501, 494])
    torso_front = np.where(row < 650, np.maximum(sle, neck_front), sle)
    ear_rx = 34 * np.sqrt(np.maximum(0, 1 - ((row - 335) / 59.5) ** 2))

    ys = np.arange(12.5, 883, STEP, dtype="f4")
    xs = np.arange(99, 1099, STEP, dtype="f4")
    us = np.arange(330, 879, STEP, dtype="f4")
    x, u = xs[:, None], us[None, :]
    # Interpolate at the true 2.5 px slice positions. Rounding alternating
    # slices to integer image rows imprints parallel bands on the normal field.
    profiles = [head_center, head_rx, head_front, head_back, common_x, torso_rx,
                torso_front, sre, ear_rx, fle, fre, full_radius]
    values = np.stack([np.interp(ys, row, prop) for prop in profiles], axis=-1)
    fx = np.broadcast_to(xs, (len(ys), len(xs)))
    su = np.broadcast_to(us, (len(ys), len(us)))
    f_y = np.broadcast_to(ys[:, None], fx.shape)
    s_y = np.broadcast_to(ys[:, None], su.shape)
    front_limits, side_limits = sample(fd, f_y, fx), sample(sd, s_y, su)
    front_relief, side_relief = sample(frelief, f_y, fx), sample(srelief, s_y, su)
    volume = np.empty((len(ys), len(xs), len(us)), dtype="f4")
    for yi, y in enumerate(ys):
        hc, hr, hf, hb, center, br, bf, sb, er, left, right, radius = values[yi]
        if y < 634:
            shape = section(x, u, hc, hr, hf, hb)
        else:
            shape = np.full((len(xs), len(us)), 1000, dtype="f4")
        if y > 340:
            body = section(x, u, center, br, bf, sb)
            shape = soft_union(shape, body, 10.0)
        if er > 0:
            center_u = 568 + (y - 315) * 0.18
            for ear_x in [left + er, right - er]:
                ear = section(x, u, ear_x, er, center_u - 1.24 * er, center_u + 1.24 * er)
                shape = soft_union(shape, ear, 6.5)
        df, ds = front_limits[yi, :, None], side_limits[yi, None, :]
        rf, rs = front_relief[yi, :, None], side_relief[yi, None, :]
        # Taper displacement towards both measured outlines and away from the
        # face. The mid-depth flank takes its relief from the left profile.
        wf = (1 - smoothstep(430, 593, u)) * (1 - face_front(x, y))
        ws = smoothstep(0.42, 0.92, np.abs(x - center) / max(1, radius)) * (1 - face_side(u, y))
        relief = (rf * wf + rs * ws) * smoothstep(4, 23, df) * smoothstep(4, 23, ds)
        relief *= 0.5 + 0.5 * smoothstep(490, 665, y)
        volume[yi] = np.minimum(np.minimum(-shape + relief, df), ds)
    volume = nd.gaussian_filter(volume, sigma=(2.1, 1.32, 1.32), output=volume)
    # Re-intersect the filtered field to enforce both measured silhouettes.
    for yi in range(len(ys)):
        volume[yi] = np.minimum(volume[yi], np.minimum(front_limits[yi, :, None], side_limits[yi, None, :]))
    vertices, faces, _, _ = marching_cubes(volume, level=0, spacing=(STEP, STEP, STEP), allow_degenerate=False)
    vertices += np.array([ys[0], xs[0], us[0]], dtype="f4")
    return vertices[:, [1, 0, 2]].copy(), faces.copy()


def project_mask(projected, faces, size):
    image = Image.new("L", size)
    draw = ImageDraw.Draw(image)
    for tri in np.rint(projected[faces]).astype("i4").reshape(-1, 6).tolist():
        draw.polygon(tri, fill=255)
    return np.asarray(image) > 0


def normals_and_areas(vertices, faces):
    tri = vertices[faces]
    flat = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    if np.sum(np.einsum("ij,ij->i", flat, tri[:, 0] - vertices.mean(axis=0)), dtype="f8") < 0:
        faces = faces[:, [0, 2, 1]].copy()
        flat *= -1
    areas = np.linalg.norm(flat, axis=1) / 2
    vertex_normals = np.zeros_like(vertices)
    for i in range(3):
        np.add.at(vertex_normals, faces[:, i], flat)
    vertex_normals /= np.maximum(0.00001, np.linalg.norm(vertex_normals, axis=1, keepdims=True))
    return faces, vertex_normals, areas


def fit_photo(raw, faces):
    clay_size = Image.open(WORK / "front-mask.png").size
    mask = project_mask(raw[:, :2], faces, clay_size)
    photo = np.asarray(Image.open(WORK / "photo-mask.png")) >= 128
    h, w = photo.shape
    l, r, lo, hi = row_limits(mask)
    pl, pr, plo, phi = row_limits(photo)
    sy = np.arange(len(l))
    py = np.arange(h)
    head_end = int(h * 0.66)

    def loss(args):
        scale, tx, ty = args
        yy = (py[:head_end] - ty) / scale
        left, right = (np.interp(yy, sy, v) * scale + tx for v in [l, r])
        exists_a = (yy >= lo) & (yy <= hi)
        exists_b = py[:head_end] >= plo
        a = (right - left) * exists_a
        b = (pr - pl)[:head_end] * exists_b
        overlap = np.maximum(0, np.minimum(right, pr[:head_end]) - np.maximum(left, pl[:head_end]))
        overlap = (overlap * exists_a * exists_b).sum()
        return 1 - overlap / (a.sum() + b.sum() - overlap)

    opt = differential_evolution(loss, [(0.92, 1.12), (185, 310), (48, 104)], seed=SEED,
                                 tol=0.00002, popsize=12, maxiter=100)
    scale, tx, ty = opt.x
    # Keep the optimized uniform fit through the face. Correct the crown and
    # extend the lower shirt so the final crop ends at the photograph's border.
    dest_y = scale * sy + ty
    dest_y += (plo - dest_y[lo]) * (1 - smoothstep(lo, lo + 118, sy))
    dest_y += (phi + 1 - dest_y[hi]) * smoothstep(535, hi, sy)
    ty_photo = np.interp(raw[:, 1], sy, dest_y)
    target_l = np.interp(dest_y, py, nd.gaussian_filter1d(pl, 1.6))
    target_r = np.interp(dest_y, py, nd.gaussian_filter1d(pr, 1.6))
    # Apply the broad width corrections across the bust. Only lateral tangent
    # vertices receive residual strand-level corrections, so an outlying hair
    # in the matte cannot make a ridge around the skull or a shelf on the face.
    old_center = nd.gaussian_filter1d((l + r) / 2, 7)
    old_half = np.maximum(1, nd.gaussian_filter1d((r - l) / 2, 4.0))
    c_new = (target_l + target_r) * 0.5
    vy = raw[:, 1]
    lateral = (raw[:, 0] - np.interp(vy, sy, old_center)) / np.interp(vy, sy, old_half)
    outward = np.clip(np.abs(lateral), 0, 1.04)
    left_delta, right_delta = target_l - (scale * l + tx), target_r - (scale * r + tx)
    broad_l = nd.gaussian_filter1d(left_delta, 16)
    broad_r = nd.gaussian_filter1d(right_delta, 16)
    shoulder = smoothstep(528, 636, vy)
    broad = np.where(lateral < 0, np.interp(vy, sy, broad_l), np.interp(vy, sy, broad_r))
    residual = np.where(lateral < 0, np.interp(vy, sy, left_delta - broad_l), np.interp(vy, sy, right_delta - broad_r))
    x_new = scale * raw[:, 0] + tx + broad * outward ** (3.2 - 1.85 * shoulder)
    x_new += residual * outward ** 18 * (0.34 + 0.56 * shoulder)
    depth = (596 - raw[:, 2]) * scale
    aligned = np.column_stack([x_new, -ty_photo, depth]).astype("f4")
    after = project_mask(aligned[:, :2] * np.array([1, -1]), faces, (w, h))
    region = py[:, None] < head_end
    iou = lambda a, b: float(np.count_nonzero(a & b) / np.count_nonzero(a | b))
    pivot = (float(np.interp(538, sy, c_new)), float(dest_y[538]), float((596 - 589) * scale))
    stats = {"uniform_head_iou": round(float(1 - opt.fun), 5), "head_iou": round(iou(after & region, photo & region), 5),
             "entire_iou": round(iou(after, photo), 5), "head_end_y": head_end, "uniform_scale": float(scale),
             "translation": [float(tx), float(ty)], "pivot": list(pivot),
             "neck_blend": [round(float(dest_y[481] / h), 5), round(float(dest_y[663] / h), 5)],
             "photo_width": w, "photo_height": h}
    return aligned, stats, photo, after


def font(size):
    for path in ["C:/Windows/Fonts/segoeui.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default(size=size)


def mesh_proof(vertices, faces, normals):
    panel_w, panel_h = 460, 407
    result = Image.new("RGB", (panel_w * 3, panel_h + 66), (24, 25, 29))
    draw = ImageDraw.Draw(result)
    draw.text((28, 16), "Clay surface", fill=(239, 237, 236), font=font(26))
    draw.text((panel_w * 3 - 280, 24), "2.5 px voxels  /  marching cubes", fill=(164, 163, 167), font=font(15))
    color = np.array([0.86, 0.81, 0.78], dtype="f4")
    center = (vertices.max(axis=0) + vertices.min(axis=0)) / 2
    centered = vertices - center
    scale = min((panel_w - 38) / np.ptp(vertices[:, 0]), (panel_h - 60) / np.ptp(vertices[:, 1]))
    for column, angle in enumerate([0, 30, 90]):
        theta = np.deg2rad(angle)
        rot = np.array([[np.cos(theta), 0, -np.sin(theta)], [0, 1, 0], [np.sin(theta), 0, np.cos(theta)]])
        p = centered @ rot.T
        ns = normals @ rot.T
        # Face-normal lighting is averaged from the three smooth vertex normals.
        key = np.maximum(0, ns @ np.array([-0.49, 0.65, 0.58]))
        fill = np.maximum(0, ns @ np.array([0.57, 0.29, 0.47]))
        rim = np.maximum(0, ns @ np.array([0.58, 0.30, -0.75])) ** 2
        rad = 0.20 + 0.63 * key + 0.20 * fill + 0.12 * rim
        rgb = np.rint(np.clip(rad[:, None] * color, 0, 1) ** (1 / 1.35) * 255).astype("u1")
        light = np.round(rgb[faces].mean(axis=1)).astype("u1")
        order = np.argsort(p[faces, 2].mean(axis=1), kind="stable")
        uv = np.column_stack([(p[:, 0] - (p[:, 0].min() + p[:, 0].max()) * 0.5) * scale + panel_w / 2,
                              (p[:, 1].max() - p[:, 1]) * scale + 17])
        panel = Image.new("RGB", (panel_w * 2, (panel_h - 27) * 2), (32, 33, 37))
        pd = ImageDraw.Draw(panel)
        for xy, col in zip(np.rint(uv[faces[order]] * 2).astype("i4").reshape(-1, 6).tolist(), light[order].tolist()):
            pd.polygon(xy, fill=tuple(col))
        panel = panel.resize((panel_w, panel_h - 27), Image.Resampling.LANCZOS)
        result.paste(panel, (column * panel_w, 62))
        label = ["Front", "30 degrees", "Left profile"][column]
        draw.text((column * panel_w + 22, panel_h + 39), label, fill=(222, 218, 216), font=font(16), anchor="lm")
    result.save(PROOFS / "03-mesh.jpg", quality=92)


def alignment_proof(photo_mask, fitted, stats):
    original = next(ROOT.glob("Black-and-White Studio Portrait with Sunglasses.*"))
    rgb = np.asarray(Image.open(original).convert("RGB"), dtype="f4")
    pe = photo_mask ^ nd.binary_erosion(photo_mask, iterations=2)
    me = fitted ^ nd.binary_erosion(fitted, iterations=2)
    rgb[me] = [248, 72, 92]
    rgb[pe] = [86, 225, 222]
    rgb[me & pe] = [246, 243, 213]
    view = Image.fromarray(np.uint8(rgb)).crop((245, 53, 1415, 941))
    output = Image.new("RGB", (1000, 836), (24, 25, 29))
    output.paste(view.resize((1000, 759), Image.Resampling.LANCZOS), (0, 68))
    d = ImageDraw.Draw(output)
    d.text((24, 18), "Outline alignment", fill=(242, 237, 236), font=font(23))
    d.text((365, 21), "Photo", fill=(86, 225, 222), font=font(18))
    d.text((447, 21), "Mesh", fill=(248, 100, 111), font=font(18))
    d.text((532, 21), "Overlap", fill=(246, 243, 213), font=font(18))
    d.text((972, 21), f"Head IoU  {stats['head_iou']:.1%}", fill=(215, 214, 216), font=font(18), anchor="ra")
    output.save(PROOFS / "04-alignment.jpg", quality=93)


def sample_points(raw, world, faces, normals, areas, front_ink, side_ink):
    rng = np.random.default_rng(SEED)
    total = COUNT * 7
    area = areas.sum(dtype="f8")
    cdf = np.cumsum(areas, dtype="f8")
    idx = np.searchsorted(cdf, rng.random(total) * cdf[-1])
    tri = faces[idx]
    unit = rng.random((total, 2), dtype="f4")
    radial = np.sqrt(unit[:, 0])
    bary = np.column_stack([1 - radial, radial * (1 - unit[:, 1]), radial * unit[:, 1]])
    interp = lambda v: np.einsum("ij,ijk->ik", bary, v[tri], optimize=True)
    position = interp(world)
    normal = interp(normals)
    normal /= np.maximum(0.00001, np.linalg.norm(normal, axis=1, keepdims=True))
    x, y, u = interp(raw).T
    nx, ny, nz = normal.T
    f = sample(front_ink, y, x)
    s = sample(side_ink, y, u)
    blank = 0.51 + 0.058 * np.maximum(0, -0.32 * nx + 0.27 * ny + 0.66 * nz)
    f += (blank - f) * face_front(x, y)
    s += (blank - s) * face_side(u, y)
    # Blend the two orthographic texture projections by view incidence. The
    # far side uses the observed profile, reflected across the sagittal plane.
    front_w = np.maximum(nz, 0) ** 2.2
    side_w = np.abs(nx) ** 2.2 + 0.025
    back_w = np.maximum(-nz, 0) ** 2
    # A side photograph has no observations of the center back. Keep a soft,
    # low-frequency continuation there instead of dragging profile edges across.
    side_coarse = sample(nd.gaussian_filter(side_ink, 7), y, u)
    ink = (f * front_w + s * side_w + side_coarse * back_w) / (front_w + side_w + back_w)
    ink *= 1 - 0.43 * smoothstep(0.68, 0.96, ny)
    ink = np.clip(ink, 0.09, 1)

    # A random sequential adsorption process on oversampled area-weighted
    # candidates. A symmetric, brightness-dependent exclusion radius enforces
    # a physical minimum spacing in 3D, including across adjacent triangles.
    radius_factor = (1.11 - 0.21 * ink).astype("f4")
    nominal = np.sqrt(area / COUNT)
    high, low = 0.91 * nominal, 0.57 * nominal
    pairs = cKDTree(position).query_pairs(high * radius_factor.max(), output_type="ndarray").astype("i4")
    pair_factors = (radius_factor[pairs[:, 0]] + radius_factor[pairs[:, 1]]) / 2
    d2 = np.empty(len(pairs), dtype="f4")
    for start in range(0, len(pairs), 300_000):
        batch = pairs[start:start + 300_000]
        delta = position[batch[:, 1]] - position[batch[:, 0]]
        d2[start:start + len(batch)] = np.einsum("ij,ij->i", delta, delta)
    d2 /= pair_factors ** 2

    def accept(radius):
        edges = pairs[d2 < radius ** 2]
        # query_pairs stores i < j. Visit in random proposal order and veto
        # future neighbors according to the precomputed conflict graph.
        graph = csr_matrix((np.ones(len(edges), dtype="u1"), (edges[:, 0], edges[:, 1])), shape=(total, total))
        alive = np.ones(total, dtype=bool)
        for i in range(total):
            if alive[i]:
                alive[graph.indices[graph.indptr[i]:graph.indptr[i + 1]]] = False
        return np.flatnonzero(alive)

    best = None
    for _ in range(6):
        radius = (high + low) / 2
        selected = accept(radius)
        if len(selected) < COUNT:
            high = radius
        else:
            best = selected
            low = radius
            if len(selected) <= COUNT * 1.007:
                break
    if best is None:
        best = accept(low)
    if len(best) < COUNT:
        raise RuntimeError(f"Only {len(best)} independent points; widen the sampling bracket")
    chosen = rng.choice(best, size=COUNT, replace=False)
    return (position[chosen], normal[chosen], ink[chosen], rng.integers(0, 256, size=COUNT, dtype="u1"),
            {"nominal_poisson_radius": round(float(low), 4),
             "minimum_distance": round(float(cKDTree(position[chosen]).query(position[chosen], k=2)[0][:, 1].min()), 4),
             "brightness_percentiles": np.round(np.percentile(ink[chosen], [2, 25, 50, 75, 98]), 3).tolist()})


def write_points(pos, normals, ink, seeds, stats):
    width, height = stats["photo_width"], stats["photo_height"]
    zscale = float(np.ceil(np.max(np.abs(pos[:, 2]))))
    header = struct.pack("<4sHHIHHffff", b"XKDP", 1, 12, len(pos), width, height, zscale, *stats["pivot"])
    record = np.dtype([("x", "<u2"), ("y", "<u2"), ("z", "<i2"), ("normal", "i1", 3),
                       ("seed", "u1"), ("brightness", "u1"), ("reserved", "u1")])
    data = np.zeros(len(pos), dtype=record)
    data["x"] = np.rint(np.clip(pos[:, 0] / width, 0, 1) * 65535)
    data["y"] = np.rint(np.clip(-pos[:, 1] / height, 0, 1) * 65535)
    data["z"] = np.rint(pos[:, 2] / zscale * 32767)
    data["normal"] = np.rint(np.clip(normals, -1, 1) * 127)
    data["seed"] = seeds
    data["brightness"] = np.rint(255 * ink)
    with (OUTPUT / "bust.bin").open("wb") as out:
        out.write(header)
        out.write(data.tobytes())
    return zscale


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", choices=["mesh", "points", "all"], default="all")
    args = parser.parse_args()
    PROOFS.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    front, side = read_clay("front"), read_clay("side")
    cache = WORK / "registered-mesh.npz"
    stats_path = WORK / "mesh-metrics.json"
    if args.stage != "points":
        raw, faces = build_surface(front, side)
        print(f"Carved {len(faces):,} triangles", flush=True)
        world, stats, photo, fitted = fit_photo(raw, faces)
        faces, normals, areas = normals_and_areas(world, faces)
        stats.update({"vertices": len(raw), "triangles": len(faces), "voxel_pitch": STEP})
        mesh_proof(world, faces, normals)
        alignment_proof(photo, fitted, stats)
        np.savez(cache, raw=raw, world=world, faces=faces, normals=normals, areas=areas)
        stats_path.write_text(json.dumps(stats, indent=2), encoding="utf-8")
        print(json.dumps(stats), flush=True)
    else:
        cached = np.load(cache)
        raw, world, faces, normals, areas = [cached[key] for key in ["raw", "world", "faces", "normals", "areas"]]
        stats = json.loads(stats_path.read_text(encoding="utf-8"))
    if args.stage != "mesh":
        pos, norm, ink, seeds, sampling = sample_points(raw, world, faces, normals, areas, front[2], side[2])
        stats.update(sampling)
        stats.update({"points": len(pos), "depth_scale": write_points(pos, norm, ink, seeds, stats)})
        stats_path.write_text(json.dumps(stats, indent=2), encoding="utf-8")
        print(json.dumps(stats), flush=True)


if __name__ == "__main__":
    main()

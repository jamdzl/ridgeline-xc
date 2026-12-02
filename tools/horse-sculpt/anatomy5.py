"""Horse shape, pass 2: lofted from silhouette profiles, then detailed.

The trunk, neck and head are one loft along z (nose to tail): at each z the cross-section is a
superellipse spanning the side-view bottom line to the top line, as wide as the top-view outline.
Each leg is a loft along y with its own front-to-back depth and side-to-side width at every height.
Bones and tendons that show under the skin are added on top with small blends.
Coordinates as in the game: metres, x left/right, y up, z forward, hooves at y = 0.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator as P
import anatomy as A

# ---- side view: top and bottom lines (z -> y); top view: half-width (z -> x)
# side profile measured from the reference model's silhouette (scaled to a 1.6 m croup)
TOP = [(-.95, 1.47), (-.90, 1.53), (-.80, 1.567), (-.70, 1.592), (-.60, 1.607), (-.50, 1.612), (-.45, 1.60), (-.35, 1.567),
       (-.25, 1.542), (-.15, 1.527), (-.05, 1.527), (.05, 1.557), (.15, 1.607), (.25, 1.667), (.35, 1.721), (.45, 1.81),
       (.55, 1.89), (.65, 1.965), (.75, 2.03), (.85, 2.08), (.95, 2.125), (1.0, 2.14), (1.05, 2.145), (1.10, 2.10), (1.15, 2.03),
       (1.20, 1.94), (1.25, 1.846), (1.29, 1.77), (1.32, 1.70), (1.335, 1.65)]
BOT = [(-.95, 1.33), (-.90, 1.12), (-.84, 1.03), (-.74, .99), (-.60, .965), (-.50, .945), (-.42, .985), (-.30, .945),
       (-.20, .905), (-.10, .871), (0., .856), (.10, .856), (.20, .871), (.30, .886), (.40, .89), (.50, .895), (.58, .92),
       (.64, .975), (.70, 1.08), (.75, 1.30), (.80, 1.45), (.85, 1.585), (.90, 1.70), (.95, 1.75), (1.0, 1.73), (1.05, 1.70),
       (1.10, 1.675), (1.15, 1.645), (1.20, 1.60), (1.25, 1.582), (1.29, 1.595), (1.32, 1.62), (1.335, 1.64)]
WID = [(-.95, .08), (-.91, .17), (-.84, .235), (-.70, .28), (-.50, .285), (-.30, .265), (-.10, .285), (.10, .30), (.25, .29),
       (.38, .26), (.48, .24), (.56, .22), (.64, .19), (.72, .16), (.82, .115), (.92, .10), (.98, .10), (1.03, .108),
       (1.07, .112), (1.12, .10), (1.17, .083), (1.22, .066), (1.27, .06), (1.30, .068), (1.325, .06), (1.335, .03)]
# superellipse exponent (boxier trunk and flat-sided head, rounder neck) and taper (+ = wider at the top)
EXP = [(-.95, 2.2), (-.6, 2.4), (-.05, 2.4), (.25, 2.1), (.5, 2.05), (.8, 2.0), (.97, 2.3), (1.08, 2.7), (1.27, 2.7), (1.335, 2.2)]
NT = [(-.95, .1), (-.5, .15), (-.15, .18), (.0, .35), (.12, .5), (.25, .45), (.4, .3), (.6, .1), (.9, 0.), (1.335, 0.)]
TAP = [(-.95, -.10), (-.75, -.12), (-.55, -.06), (-.2, .02), (.0, -.08), (.2, -.24), (.35, -.28), (.5, -.2), (.7, -.1), (.9, -.05), (.97, .12), (1.07, .28), (1.25, .30), (1.335, .1)]


def prof(tab):
    t = np.array(tab)
    return P(t[:, 0], t[:, 1], extrapolate=True)


# ---- legs: y -> (x, z, depth, width) at the centre of the cross-section
FRONT = [(1.15, .15, 0.38, 0.200, 0.120), (1.00, .155, 0.41, 0.26, 0.175), (.86, .16, 0.44, 0.221, 0.163), (.70, .163, 0.46, 0.156, 0.124),
         (.56, .165, 0.465, 0.125, 0.105), (.50, .165, 0.463, 0.137, 0.120), (.44, .165, 0.464, 0.116, 0.108), (.39, .165, 0.465, 0.092, 0.076),
         (.30, .165, 0.465, 0.087, 0.067), (.24, .165, 0.461, 0.093, 0.074), (.18, .165, 0.455, 0.121, 0.099), (.14, .165, 0.46, 0.103, 0.090),
         (.10, .165, 0.475, 0.090, 0.083), (.07, .165, 0.49, 0.090, 0.090)]
HIND = [(1.28, .16, -.64, 0.300, 0.140), (1.10, .18, -.61, 0.40, 0.185), (.98, .18, -.625, 0.425, 0.215), (.86, .18, -.665, 0.275, 0.158),
        # gaskin narrows into a lean hock (about 15 cm deep with its point, 9 cm across), then the cannon
        (.74, .18, -.70, 0.195, 0.118), (.64, .18, -.722, 0.170, 0.098), (.57, .18, -.72, 0.155, 0.090), (.50, .18, -.71, 0.118, 0.082),
        (.36, .18, -.706, 0.106, 0.081), (.24, .18, -.706, 0.111, 0.085), (.18, .18, -.71, 0.136, 0.111), (.14, .18, -.702, 0.115, 0.101),
        (.10, .18, -.69, 0.101, 0.093), (.07, .18, -.68, 0.101, 0.101)]


def legprof(tab):
    t = np.array(tab)[::-1]
    return [P(t[:, 0], t[:, i]) for i in range(1, 5)]


def superellipse(u, v, a, b, n):
    """Approximate signed distance to |u/a|^n + |v/b|^n = 1."""
    r = (np.abs(u / a) ** n + np.abs(v / b) ** n) ** (1 / n)
    return (r - 1) * np.minimum(a, b) * .9


def details():
    A.PRIMS.clear()
    ell, eseg, cap, both = A.ell, A.eseg, A.cap, A.both
    # bones and tendons that show through
    both(ell, (.105, 1.30, -.89), (.04, .045, .035), .08, 'body')                  # point of buttock
    both(ell, (.165, 1.0, .335), (.04, .05, .045), .035, 'leg0')                    # point of elbow
    both(ell, (.165, .485, .418), (.022, .03, .022), .015, 'leg0')                   # accessory carpal (back of knee)
    both(cap, (.165, .41, .426), (.165, .215, .427), .019, .019, .012, 'leg0', sx=.8)  # front flexor tendons
    both(cap, (.18, .615, -.758), (.18, .655, -.782), .027, .024, .02, 'leg2')       # point of hock: one compact knob
    both(cap, (.18, .55, -.745), (.18, .215, -.738), .017, .019, .016, 'leg2', sx=.8)  # hind flexor tendons, blending up into it
    # hooves
    both(cap, (.165, .072, .491), (.165, .012, .513), .043, .062, .008, 'hoof0')
    both(cap, (.18, .072, -.678), (.18, .012, -.66), .043, .062, .008, 'hoof2')
    # head: cheek (jaw) plates, jaw edge, brow over the eye, facial crest, chin; ears
    both(eseg, (.058, 2.11, 1.03), (.072, 2.21, 1.035), .038, .027, .02, 'ear', side=(1, 0, 0))    # ear, broad part (thick enough to mesh cleanly)
    both(cap, (.068, 2.18, 1.035), (.075, 2.25, 1.04), .024, .011, .012, 'ear', sx=.62)            # ear tip: rounded, not a spike
    cap((0, 1.50, -.86), (0, 1.455, -.94), .048, .036, .05, 'tail')   # a short, flush tail root: the hair covers the rest of the dock


# Muscle and bone relief as smooth bumps (+) and grooves (-) on the surface: (a, b, along/across/thick radii, height).
# A Gaussian offset never creases, so masses read through the skin without looking glued on.
BUMPS = [
    ((.20, 1.26, -.64), None, (.15, .16, .16), .030),               # the rounded quarter (seen from behind and the side)
    ((.07, 1.10, .58), None, (.07, .085, .06), .026),               # pectorals (breast)
    ((.105, 2.0, 1.085), None, (.03, .02, .035), .008),             # brow over the eye
    ((.088, 2.05, 1.045), None, (.03, .03, .03), -.008),              # hollow above the eye
    ((.0, 1.60, 1.27), None, (.035, .025, .03), .006),             # chin (mirrored, so doubled)
    ((.0, 1.625, 1.322), (.05, 1.63, 1.30), (.03, .007, .02), -.006), # mouth line
    ((.066, 2.15, 1.045), None, (.012, .025, .012), -.009),             # cup of the ear
    ((.19, 1.20, .56), (.15, 1.48, .24), (.17, .06, .10), .012),     # shoulder blade
    ((.17, 1.18, .58), None, (.05, .05, .05), .012),                  # point of shoulder
    ((.21, 1.06, .36), (.19, 1.30, .33), (.14, .08, .10), .026),     # triceps
    ((.21, 1.08, .47), (.17, 1.42, .30), (.15, .022, .08), -.008),   # groove between shoulder and triceps
    ((.24, 1.39, -.40), None, (.04, .035, .04), .016),               # point of hip
    ((.24, 1.32, -.44), (.235, 1.05, -.47), (.15, .05, .09), .010),  # hip to stifle
    ((.21, 1.33, -.68), (.215, 1.0, -.63), (.2, .12, .15), .034),   # hindquarter / biceps femoris mass
    ((.245, 1.36, -.52), (.24, 1.02, -.53), (.17, .025, .08), -.016), # groove in front of it
    ((.11, 1.31, -.90), None, (.05, .05, .045), .012),               # point of buttock
    ((.19, .96, -.62), (.185, .82, -.67), (.10, .045, .045), .008),   # gaskin
    ((.18, .96, .44), (.17, .66, .46), (.15, .05, .05), .010),       # forearm
    ((.30, 1.24, -.30), None, (.10, .09, .10), -.018),               # hollow of the flank
    ((.07, 1.22, .64), (.05, 1.62, .86), (.14, .025, .05), -.007),   # jugular groove
    ((.10, 1.83, 1.03), None, (.075, .075, .06), .016),             # cheek (masseter): the big round jaw muscle
    ((.098, 2.02, .985), (.092, 1.76, .975), (.15, .022, .04), -.013),  # groove behind the jaw: the shadow line between head and neck
    ((.104, 1.93, 1.10), (.088, 1.81, 1.17), (.06, .012, .02), .006),   # facial crest, from below the eye down the cheek
]


def bumps(F, lo, h, n, xs, ys, zs):
    for a, b, r, amp in BUMPS:
        for sx in (1, -1):
            A0 = np.array([a[0] * sx, a[1], a[2]]); B0 = A0 if b is None else np.array([b[0] * sx, b[1], b[2]])
            c = (A0 + B0) / 2
            e1 = B0 - A0; L = np.linalg.norm(e1)
            if L < 1e-6:
                R = np.eye(3)
            else:
                e1 /= L; e2 = np.array([sx, 0, 0.]) - e1 * e1[0] * sx; e2 /= np.linalg.norm(e2); R = np.array([e1, e2, np.cross(e1, e2)])
            rr = np.array([r[0] + L / 2, r[1], r[2]])
            m = 3 * rr.max()
            i0 = np.maximum(((c - m - lo) / h).astype(int), 0); i1 = np.minimum(((c + m - lo) / h).astype(int) + 2, n)
            Z, Y, X = np.meshgrid(zs[i0[2]:i1[2]], ys[i0[1]:i1[1]], xs[i0[0]:i1[0]], indexing='ij')
            q = (np.stack([X, Y, Z], -1) - c) @ R.T
            g = np.exp(-((q / rr) ** 2).sum(-1)).astype(np.float32)
            sl = (slice(i0[2], i1[2]), slice(i0[1], i1[1]), slice(i0[0], i1[0]))
            F[sl] -= amp * g


def field(h=.006, pad=.05):
    top, bot, wid, ex, tap, nt = (prof(t) for t in (TOP, BOT, WID, EXP, TAP, NT))
    fr, hd = legprof(FRONT), legprof(HIND)
    lo = np.array([-.42, -.02, -1.06])
    hi = np.array([.42, 2.32, 1.62])
    n = np.ceil((hi - lo) / h).astype(int) + 1
    xs, ys, zs = (lo[i] + np.arange(n[i]) * h for i in range(3))
    F = np.full((n[2], n[1], n[0]), 1.0, dtype=np.float32)
    Y2, X2 = np.meshgrid(ys, xs, indexing='ij')
    # trunk / neck / head loft
    for k, z in enumerate(zs):
        if z < -.95 or z > 1.335:
            continue
        t, b, w, e, tp, nn = top(z), bot(z), wid(z), ex(z), tap(z), nt(z)
        yc, hb = (t + b) / 2, (t - b) / 2
        s = np.clip((Y2 - yc) / hb, -1, 1)
        a = w * (1 + tp * s) * (1 - nn * np.clip(s, 0, 1) ** 2)   # narrow over the top: withers and back are a ridge, not a dome
        d = superellipse(X2, Y2 - yc, a, hb, e)
        # close the ends smoothly
        cz = max(-.95 - z, z - 1.335, 0)
        F[k] = np.minimum(F[k], d + cz)
    # legs: lofts along y, both sides
    Z2, X3 = np.meshgrid(zs, xs, indexing='ij')
    L = np.full_like(F, 1.0)
    for j, y in enumerate(ys):
        for prf, top_y in ((fr, 1.15), (hd, 1.28)):
            if y > top_y + .2 or y < .065:
                continue
            x, z, dep, wd = (f(min(y, top_y)) for f in prf)
            fade = (max(0., y - top_y) / .2) ** 2 * .5          # sink smoothly into the body instead of stopping
            for sx in (1, -1):
                d = superellipse(X3 - sx * x, Z2 - z, wd / 2, dep / 2, 2.2) + fade
                L[:, j, :] = np.minimum(L[:, j, :], d)
    F = A.smin(F, L, .06)
    # details
    details()
    for kd, p, k, _ in A.PRIMS:
        blo, bhi = A.prim_box(kd, p, k)
        i0 = np.maximum(((blo - lo) / h).astype(int), 0)
        i1 = np.minimum(((bhi - lo) / h).astype(int) + 2, n)
        Z, Y, X = np.meshgrid(zs[i0[2]:i1[2]], ys[i0[1]:i1[1]], xs[i0[0]:i1[0]], indexing='ij')
        d = A.prim_dist(np.stack([X, Y, Z], -1), kd, p).astype(np.float32)
        sl = (slice(i0[2], i1[2]), slice(i0[1], i1[1]), slice(i0[0], i1[0]))
        F[sl] = A.smin(F[sl], d, k)
    for c, r in (((.047, 1.70, 1.318), (.011, .024, .013)), ((-.047, 1.70, 1.318), (.011, .024, .013))):
        c, r = np.array(c), np.array(r)
        i0 = np.maximum(((c - r - .02 - lo) / h).astype(int), 0); i1 = np.minimum(((c + r + .02 - lo) / h).astype(int) + 2, n)
        Z, Y, X = np.meshgrid(zs[i0[2]:i1[2]], ys[i0[1]:i1[1]], xs[i0[0]:i1[0]], indexing='ij')
        d = A.prim_dist(np.stack([X, Y, Z], -1), 'ell', (c, r, np.eye(3)))
        sl = (slice(i0[2], i1[2]), slice(i0[1], i1[1]), slice(i0[0], i1[0]))
        F[sl] = -A.smin(-F[sl], d, .014)
    bumps(F, lo, h, n, xs, ys, zs)
    F = np.maximum(F, -(ys - .0)[None, :, None].astype(np.float32))
    return F, lo, h


if __name__ == '__main__':
    import json, time
    t = time.time()
    F, lo, h = field()
    F.tofile('field.bin')
    json.dump({'x0': lo[0], 'y0': lo[1], 'z0': lo[2], 'nx': F.shape[2], 'ny': F.shape[1], 'nz': F.shape[0], 'H': h}, open('field.json', 'w'))
    print('field', F.shape, round(time.time() - t, 1), 's')

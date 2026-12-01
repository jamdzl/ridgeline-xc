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
TOP = [(-.95, 1.42), (-.90, 1.51), (-.80, 1.56), (-.62, 1.60), (-.45, 1.585), (-.28, 1.55), (-.10, 1.51), (.08, 1.52),
       (.22, 1.555), (.32, 1.57), (.44, 1.565), (.56, 1.595), (.68, 1.665), (.80, 1.745), (.90, 1.815), (.97, 1.865),
       (1.02, 1.875), (1.08, 1.835), (1.15, 1.76), (1.23, 1.66), (1.30, 1.565), (1.35, 1.49), (1.385, 1.43), (1.405, 1.37)]
BOT = [(-.95, 1.33), (-.90, 1.22), (-.84, 1.09), (-.74, 1.01), (-.58, .97), (-.42, .935), (-.22, .86), (0., .82),
       (.18, .825), (.34, .85), (.48, .92), (.60, 1.02), (.68, 1.13), (.74, 1.22), (.82, 1.33), (.90, 1.45), (.96, 1.53),
       (.985, 1.56), (1.0, 1.48), (1.04, 1.42), (1.09, 1.385), (1.15, 1.365), (1.22, 1.34), (1.28, 1.315), (1.33, 1.30),
       (1.37, 1.305), (1.395, 1.32), (1.405, 1.34)]
WID = [(-.95, .08), (-.91, .17), (-.84, .235), (-.70, .265), (-.50, .272), (-.30, .265), (-.10, .285), (.10, .30), (.28, .285),
       (.42, .245), (.54, .22), (.64, .20), (.72, .165), (.80, .135), (.90, .105), (.96, .088), (1.0, .098), (1.05, .108),
       (1.09, .112), (1.14, .098), (1.20, .077), (1.27, .059), (1.32, .056), (1.36, .067), (1.39, .062), (1.405, .03)]
# superellipse exponent (boxier trunk and flat-sided head, rounder neck) and taper (+ = wider at the top)
EXP = [(-.95, 2.2), (-.6, 2.4), (.05, 2.4), (.35, 2.1), (.6, 2.05), (.8, 2.0), (.98, 2.3), (1.1, 2.7), (1.3, 2.7), (1.405, 2.2)]
NT = [(-.95, .1), (-.5, .15), (-.1, .18), (.15, .35), (.3, .5), (.45, .5), (.6, .32), (.8, .1), (1.0, 0.), (1.405, 0.)]
TAP = [(-.95, -.10), (-.75, -.12), (-.55, -.06), (-.2, .02), (.1, -.08), (.3, -.24), (.5, -.30), (.66, -.22), (.85, -.08), (1.0, .12), (1.25, .15), (1.405, .0)]


def prof(tab):
    t = np.array(tab)
    return P(t[:, 0], t[:, 1], extrapolate=True)


# ---- legs: y -> (x, z, depth, width) at the centre of the cross-section
FRONT = [(1.15, .15, .30, .20, .12), (1.00, .155, .33, .22, .15), (.86, .16, .36, .17, .125), (.70, .163, .38, .12, .095),
         (.56, .165, .385, .100, .084), (.50, .165, .383, .116, .102), (.44, .165, .384, .104, .096), (.39, .165, .385, .082, .068),
         (.30, .165, .385, .078, .060), (.24, .165, .381, .083, .066), (.18, .165, .375, .108, .088), (.14, .165, .38, .092, .080),
         (.10, .165, .395, .080, .074), (.07, .165, .41, .080, .080)]
HIND = [(1.28, .16, -.64, .30, .14), (1.10, .18, -.61, .33, .16), (.98, .18, -.625, .27, .14), (.86, .18, -.665, .19, .11),
        (.74, .18, -.70, .14, .088), (.64, .18, -.722, .15, .09), (.57, .18, -.72, .135, .088), (.50, .18, -.71, .095, .074),
        (.36, .18, -.706, .085, .064), (.24, .18, -.706, .088, .068), (.18, .18, -.71, .108, .088), (.14, .18, -.702, .092, .080),
        (.10, .18, -.69, .080, .074), (.07, .18, -.68, .080, .080)]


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
    both(ell, (.105, 1.315, -.905), (.05, .055, .04), .07, 'body')                  # point of buttock
    both(ell, (.165, 1.0, .255), (.04, .05, .045), .035, 'leg0')                    # point of elbow
    both(ell, (.165, .485, .338), (.022, .03, .022), .015, 'leg0')                   # accessory carpal (back of knee)
    both(cap, (.165, .41, .346), (.165, .215, .347), .019, .019, .012, 'leg0', sx=.8)  # front flexor tendons
    both(cap, (.18, .58, -.745), (.18, .685, -.80), .028, .024, .02, 'leg2')         # point of hock
    both(cap, (.18, .52, -.742), (.18, .215, -.738), .019, .019, .012, 'leg2', sx=.8)  # hind flexor tendons
    # hooves
    both(cap, (.165, .072, .411), (.165, .012, .433), .043, .062, .008, 'hoof0')
    both(cap, (.18, .072, -.678), (.18, .012, -.66), .043, .062, .008, 'hoof2')
    # head: cheek (jaw) plates, jaw edge, brow over the eye, facial crest, chin; ears
    both(cap, (.09, 1.73, 1.08), (.072, 1.61, 1.15), .012, .01, .015, 'head')
    both(eseg, (.06, 1.86, .995), (.078, 1.97, .978), .038, .02, .018, 'ear', side=(1, 0, 0))   # ear, broad part
    both(cap, (.074, 1.94, .982), (.085, 2.005, .972), .024, .004, .01, 'ear', sx=.55)             # ear tip
    cap((0, 1.50, -.86), (0, 1.43, -.98), .055, .042, .04, 'tail')


# Muscle and bone relief as smooth bumps (+) and grooves (-) on the surface: (a, b, along/across/thick radii, height).
# A Gaussian offset never creases, so masses read through the skin without looking glued on.
BUMPS = [
    ((.07, 1.13, .69), None, (.06, .075, .05), .015),               # pectorals (breast)
    ((.105, 1.76, 1.085), None, (.03, .02, .035), .008),             # brow over the eye
    ((.085, 1.81, 1.03), None, (.03, .03, .03), -.008),              # hollow above the eye
    ((.0, 1.315, 1.355), None, (.035, .025, .03), .006),             # chin (mirrored, so doubled)
    ((.0, 1.338, 1.39), (.05, 1.342, 1.37), (.03, .007, .02), -.006), # mouth line
    ((.072, 1.93, .99), None, (.012, .03, .015), -.009),             # cup of the ear
    ((.19, 1.17, .60), (.15, 1.42, .40), (.17, .06, .10), .012),     # shoulder blade
    ((.17, 1.16, .62), None, (.05, .05, .05), .012),                  # point of shoulder
    ((.21, 1.05, .34), (.19, 1.28, .32), (.13, .07, .10), .016),     # triceps
    ((.21, 1.07, .45), (.17, 1.37, .36), (.15, .022, .08), -.008),   # groove between shoulder and triceps
    ((.24, 1.39, -.40), None, (.04, .035, .04), .016),               # point of hip
    ((.24, 1.32, -.44), (.235, 1.05, -.47), (.15, .05, .09), .010),  # hip to stifle
    ((.21, 1.33, -.68), (.215, 1.0, -.63), (.18, .10, .14), .020),   # hindquarter / biceps femoris mass
    ((.23, 1.33, -.56), (.23, 1.02, -.55), (.16, .022, .08), -.009), # groove in front of it
    ((.11, 1.31, -.90), None, (.05, .05, .045), .012),               # point of buttock
    ((.19, .96, -.62), (.185, .75, -.69), (.11, .05, .05), .012),    # gaskin
    ((.18, .96, .36), (.17, .66, .38), (.15, .05, .05), .010),       # forearm
    ((.30, 1.24, -.30), None, (.10, .09, .10), -.018),               # hollow of the flank
    ((.07, 1.30, .74), (.05, 1.50, .92), (.14, .025, .05), -.007),   # jugular groove
    ((.09, 1.66, 1.0), (.08, 1.52, 1.06), (.09, .07, .06), .010),    # cheek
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
        if z < -.95 or z > 1.405:
            continue
        t, b, w, e, tp, nn = top(z), bot(z), wid(z), ex(z), tap(z), nt(z)
        yc, hb = (t + b) / 2, (t - b) / 2
        s = np.clip((Y2 - yc) / hb, -1, 1)
        a = w * (1 + tp * s) * (1 - nn * np.clip(s, 0, 1) ** 2)   # narrow over the top: withers and back are a ridge, not a dome
        d = superellipse(X2, Y2 - yc, a, hb, e)
        # close the ends smoothly
        cz = max(-.95 - z, z - 1.405, 0)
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
    for c, r in (((.047, 1.395, 1.385), (.011, .024, .013)), ((-.047, 1.395, 1.385), (.011, .024, .013))):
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

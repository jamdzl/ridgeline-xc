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
TOP = [(-.95, 1.40), (-.90, 1.49), (-.80, 1.535), (-.62, 1.56), (-.45, 1.545), (-.28, 1.52), (-.10, 1.485), (.08, 1.50),
       (.22, 1.58), (.32, 1.60), (.44, 1.575), (.56, 1.62), (.68, 1.74), (.80, 1.87), (.90, 1.96), (.97, 2.02),
       (1.03, 2.03), (1.10, 1.98), (1.19, 1.89), (1.29, 1.77), (1.38, 1.665), (1.45, 1.60), (1.49, 1.55), (1.51, 1.50)]
BOT = [(-.95, 1.33), (-.90, 1.22), (-.84, 1.09), (-.74, 1.01), (-.58, .97), (-.42, .935), (-.22, .87), (0., .84),
       (.18, .84), (.34, .865), (.48, .93), (.60, 1.02), (.68, 1.14), (.74, 1.26), (.82, 1.39), (.92, 1.55), (.99, 1.68),
       (1.03, 1.58), (1.07, 1.53), (1.12, 1.505), (1.18, 1.495), (1.25, 1.48), (1.33, 1.455), (1.40, 1.43), (1.45, 1.42), (1.49, 1.43), (1.51, 1.46)]
WID = [(-.95, .07), (-.91, .15), (-.84, .21), (-.70, .245), (-.50, .262), (-.30, .262), (-.10, .285), (.10, .30), (.28, .285),
       (.42, .245), (.54, .215), (.64, .19), (.72, .165), (.80, .13), (.90, .10), (.97, .085), (1.02, .095), (1.08, .108),
       (1.14, .102), (1.22, .085), (1.30, .07), (1.38, .064), (1.45, .07), (1.49, .062), (1.51, .03)]
# superellipse exponent (boxier trunk and flat-sided head, rounder neck) and taper (+ = wider at the top)
EXP = [(-.95, 2.2), (-.6, 2.4), (.2, 2.4), (.6, 2.2), (.8, 2.0), (1.0, 2.3), (1.3, 2.4), (1.51, 2.1)]
TAP = [(-.95, .05), (-.6, .10), (0., .02), (.4, .0), (.7, -.15), (.9, -.05), (1.05, .12), (1.3, .15), (1.51, .0)]


def prof(tab):
    t = np.array(tab)
    return P(t[:, 0], t[:, 1], extrapolate=True)


# ---- legs: y -> (x, z, depth, width) at the centre of the cross-section
FRONT = [(1.15, .15, .45, .20, .12), (1.00, .155, .49, .22, .15), (.86, .16, .525, .17, .125), (.72, .163, .545, .12, .095),
         (.62, .165, .55, .100, .084), (.56, .165, .548, .116, .102), (.50, .165, .549, .104, .096), (.45, .165, .55, .082, .068),
         (.33, .165, .55, .078, .060), (.24, .165, .546, .083, .066), (.18, .165, .54, .108, .088), (.14, .165, .545, .092, .080),
         (.10, .165, .56, .080, .074), (.07, .165, .575, .080, .080)]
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
    both(ell, (.24, 1.40, -.40), (.03, .03, .04), .07, 'body')                    # point of hip
    both(ell, (.105, 1.315, -.905), (.05, .055, .04), .07, 'body')                  # point of buttock
    both(ell, (.175, 1.20, .645), (.06, .065, .055), .05, 'body')                    # point of shoulder
    both(eseg, (.21, 1.20, .60), (.15, 1.50, .33), .06, .14, .10, 'body')            # shoulder (scapula and its muscles)
    both(eseg, (.215, 1.10, .45), (.19, 1.33, .36), .06, .12, .10, 'body')           # triceps
    both(eseg, (.255, 1.36, -.43), (.24, 1.04, -.47), .04, .10, .10, 'leg2')        # hip to stifle (tensor fasciae latae)
    both(eseg, (.20, 1.40, -.66), (.225, 1.0, -.63), .06, .15, .10, 'leg2')          # biceps femoris
    both(ell, (.165, 1.005, .42), (.04, .05, .045), .035, 'leg0')                    # point of elbow
    both(ell, (.165, .545, .505), (.022, .03, .022), .015, 'leg0')                   # accessory carpal (back of knee)
    both(cap, (.165, .47, .513), (.165, .215, .512), .019, .019, .012, 'leg0', sx=.8)  # front flexor tendons
    both(cap, (.18, .58, -.745), (.18, .685, -.80), .028, .024, .02, 'leg2')         # point of hock
    both(cap, (.18, .52, -.742), (.18, .215, -.738), .019, .019, .012, 'leg2', sx=.8)  # hind flexor tendons
    both(eseg, (.205, 1.22, -.44), (.215, 1.0, -.47), .045, .06, .06, 'leg2')        # stifle
    both(eseg, (.19, .97, -.62), (.185, .74, -.70), .045, .05, .05, 'leg2')          # gaskin muscle
    both(eseg, (.19, .97, .53), (.17, .70, .545), .04, .05, .05, 'leg0')             # forearm muscle (front)
    both(eseg, (.15, 1.40, -.74), (.19, 1.02, -.62), .1, .17, .12, 'leg2')            # thigh / hindquarter mass
    both(eseg, (.12, 1.42, -.82), (.13, 1.08, -.80), .09, .11, .10, 'leg2')           # hamstring curve seen from behind
    # hooves
    both(cap, (.165, .072, .576), (.165, .012, .598), .043, .062, .008, 'hoof0')
    both(cap, (.18, .072, -.678), (.18, .012, -.66), .043, .062, .008, 'hoof2')
    # head: cheek (jaw) plates, jaw edge, brow over the eye, facial crest, chin; ears
    both(eseg, (.08, 1.88, 1.01), (.075, 1.69, 1.05), .02, .09, .05, 'head')
    both(cap, (.09, 1.87, 1.10), (.072, 1.75, 1.19), .012, .01, .015, 'head')
    both(cap, (.058, 2.0, .995), (.08, 2.17, .975), .05, .012, .03, 'ear', sx=.62)
    cap((0, 1.50, -.86), (0, 1.43, -.98), .055, .042, .04, 'tail')


def field(h=.006, pad=.05):
    top, bot, wid, ex, tap = (prof(t) for t in (TOP, BOT, WID, EXP, TAP))
    fr, hd = legprof(FRONT), legprof(HIND)
    lo = np.array([-.42, -.02, -1.06])
    hi = np.array([.42, 2.32, 1.62])
    n = np.ceil((hi - lo) / h).astype(int) + 1
    xs, ys, zs = (lo[i] + np.arange(n[i]) * h for i in range(3))
    F = np.full((n[2], n[1], n[0]), 1.0, dtype=np.float32)
    Y2, X2 = np.meshgrid(ys, xs, indexing='ij')
    # trunk / neck / head loft
    for k, z in enumerate(zs):
        if z < -.95 or z > 1.51:
            continue
        t, b, w, e, tp = top(z), bot(z), wid(z), ex(z), tap(z)
        yc, hb = (t + b) / 2, (t - b) / 2
        s = np.clip((Y2 - yc) / hb, -1, 1)
        a = w * (1 + tp * s)
        d = superellipse(X2, Y2 - yc, a, hb, e)
        # close the ends smoothly
        cz = max(-.95 - z, z - 1.51, 0)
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
    for c, r, kk in (((.31, 1.24, -.30), (.05, .09, .10), .10), ((-.31, 1.24, -.30), (.05, .09, .10), .10)):
        c, r = np.array(c), np.array(r)
        i0 = np.maximum(((c - r - .12 - lo) / h).astype(int), 0); i1 = np.minimum(((c + r + .12 - lo) / h).astype(int) + 2, n)
        Z, Y, X = np.meshgrid(zs[i0[2]:i1[2]], ys[i0[1]:i1[1]], xs[i0[0]:i1[0]], indexing='ij')
        d = A.prim_dist(np.stack([X, Y, Z], -1), 'ell', (c, r, np.eye(3)))
        sl = (slice(i0[2], i1[2]), slice(i0[1], i1[1]), slice(i0[0], i1[0]))
        F[sl] = -A.smin(-F[sl], d, kk)
    for c, r in A.NOSTRILS:
        c, r = np.array(c), np.array(r)
        i0 = np.maximum(((c - r - .02 - lo) / h).astype(int), 0); i1 = np.minimum(((c + r + .02 - lo) / h).astype(int) + 2, n)
        Z, Y, X = np.meshgrid(zs[i0[2]:i1[2]], ys[i0[1]:i1[1]], xs[i0[0]:i1[0]], indexing='ij')
        d = A.prim_dist(np.stack([X, Y, Z], -1), 'ell', (c, r, np.eye(3)))
        sl = (slice(i0[2], i1[2]), slice(i0[1], i1[1]), slice(i0[0], i1[0]))
        F[sl] = -A.smin(-F[sl], d, .008)
    F = np.maximum(F, -(ys - .0)[None, :, None].astype(np.float32))
    return F, lo, h


if __name__ == '__main__':
    import json, time
    t = time.time()
    F, lo, h = field()
    F.tofile('field.bin')
    json.dump({'x0': lo[0], 'y0': lo[1], 'z0': lo[2], 'nx': F.shape[2], 'ny': F.shape[1], 'nz': F.shape[0], 'H': h}, open('field.json', 'w'))
    print('field', F.shape, round(time.time() - t, 1), 's')

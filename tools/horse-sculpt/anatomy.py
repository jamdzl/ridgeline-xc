"""Horse anatomy as a signed distance field, built from oriented muscles and bones.

Coordinates match the game's base horse: metres, x = left/right, y = up, z = forward (head at +z),
hooves at y = 0. Joint positions match the game's rig (LEGJ0, BW) so the skeleton carries over.

Each primitive has its own blend radius k: big soft blends for muscle masses, small ones where
bone sits under the skin (hip point, hock, knee, jaw edge), so the shape is firm where a horse is firm.
"""
import numpy as np

PRIMS = []   # (kind, params, k, part, side)


def V(*a):
    return np.array(a, dtype=np.float64)


def frame(a, b, side=V(1, 0, 0)):
    e1 = b - a
    L = np.linalg.norm(e1)
    e1 = e1 / L
    e2 = side - e1 * np.dot(side, e1)
    e2 /= np.linalg.norm(e2)
    e3 = np.cross(e1, e2)
    return e1, e2, e3, L


def ell(c, r, k, part, axes=None):
    """Ellipsoid at c with radii r along axes (default x, y, z)."""
    PRIMS.append(('ell', (V(*c), V(*r), np.eye(3) if axes is None else np.array(axes)), k, part))


def eseg(a, b, rw, rt, k, part, side=(1, 0, 0), extra=0.0):
    """Ellipsoid spanning a->b (a muscle belly): rw across (towards `side`), rt the third axis."""
    a, b = V(*a), V(*b)
    e1, e2, e3, L = frame(a, b, V(*side))
    PRIMS.append(('ell', ((a + b) / 2, V(L / 2 + extra, rw, rt), np.array([e1, e2, e3])), k, part))


def cap(a, b, r1, r2, k, part, sx=1.0):
    """Tapered capsule a->b; sx squashes it side to side."""
    PRIMS.append(('cap', (V(*a), V(*b), r1, r2, sx), k, part))


def both(fn, *args, **kw):
    """Add a primitive and its mirror image (x -> -x)."""
    def flip(v):
        if isinstance(v, (tuple, list)) and len(v) == 3 and all(isinstance(t, (int, float)) for t in v):
            return (-v[0], v[1], v[2])
        return v
    fn(*args, **kw)
    fn(*[flip(a) for a in args], **{k: flip(v) for k, v in kw.items()})


# ------------------------------------------------------------------ anatomy (thoroughbred-ish, ~1.62 m)
def build():
    PRIMS.clear()
    # --- trunk: ribcage, belly, chest
    eseg((0, 1.16, .62), (0, 1.22, -.42), .29, .355, .10, 'body')            # ribcage, deepest at the girth
    eseg((0, 1.00, .30), (0, 1.07, -.48), .27, .17, .12, 'body')             # belly, rising to the flank
    both(eseg, (.085, 1.26, .70), (.09, 1.00, .56), .085, .1, .05, 'body', side=(1, 0, 0))   # pectorals
    cap((0, 1.50, .40), (0, 1.47, .06), .075, .10, .07, 'body', sx=.75)      # withers
    cap((0, 1.45, .06), (0, 1.47, -.44), .15, .15, .08, 'body', sx=1.35)     # back and loin
    # --- shoulder: scapula slab angled back from the point of shoulder to the withers, triceps behind it
    both(eseg, (.13, 1.19, .62), (.10, 1.53, .36), .055, .13, .05, 'body', side=(1, 0, 0))
    both(eseg, (.16, 1.15, .42), (.13, 1.38, .30), .085, .12, .06, 'body')   # triceps mass
    both(ell, (.135, 1.21, .635), (.065, .07, .065), .03, 'body')            # point of shoulder
    both(cap, (.13, 1.20, .62), (.155, 1.0, .45), .08, .075, .05, 'body')    # humerus
    # --- hindquarters: hip points, croup, gluteals, thigh, hamstrings, buttock
    both(ell, (.215, 1.44, -.40), (.05, .045, .05), .025, 'body')            # point of hip (tuber coxae)
    both(eseg, (.14, 1.52, -.42), (.12, 1.40, -.86), .12, .14, .07, 'body', side=(1, 0, 0))  # gluteals / croup
    cap((0, 1.52, -.42), (0, 1.47, -.84), .1, .08, .05, 'body', sx=1.2)      # croup line, tail set
    both(eseg, (.19, 1.32, -.46), (.19, .92, -.58), .1, .15, .06, 'leg2', side=(1, 0, 0))   # quadriceps / stifle
    both(eseg, (.11, 1.32, -.86), (.17, .88, -.74), .09, .1, .05, 'leg2', side=(1, 0, 0))   # hamstrings
    both(ell, (.10, 1.30, -.88), (.06, .06, .05), .03, 'body')               # point of buttock
    # --- hind leg below the stifle
    both(eseg, (.18, .98, -.60), (.18, .64, -.71), .07, .07, .04, 'leg2')    # gaskin
    both(ell, (.18, .575, -.708), (.05, .055, .055), .02, 'leg2')            # hock joint
    both(cap, (.18, .58, -.72), (.18, .675, -.785), .03, .028, .015, 'leg2')  # point of hock
    both(cap, (.18, .55, -.705), (.18, .19, -.702), .034, .032, .012, 'leg2', sx=.85)   # cannon bone
    both(cap, (.18, .53, -.738), (.18, .20, -.732), .022, .022, .01, 'leg2', sx=.8)     # flexor tendons
    both(ell, (.18, .165, -.71), (.045, .05, .055), .015, 'leg2')            # fetlock
    both(cap, (.18, .15, -.712), (.18, .075, -.682), .033, .036, .012, 'leg2')   # pastern
    both(cap, (.18, .072, -.678), (.18, .012, -.66), .043, .062, .008, 'hoof2')  # hoof
    # --- foreleg below the elbow
    both(ell, (.16, 1.01, .41), (.045, .05, .05), .02, 'leg0')               # point of elbow
    both(eseg, (.16, .98, .50), (.165, .62, .55), .075, .085, .04, 'leg0')   # forearm muscles
    both(cap, (.165, .66, .55), (.165, .56, .552), .042, .045, .02, 'leg0')  # lower forearm
    both(ell, (.165, .53, .553), (.05, .062, .05), .015, 'leg0')             # knee
    both(ell, (.165, .55, .50), (.025, .035, .025), .012, 'leg0')            # accessory carpal
    both(cap, (.165, .50, .556), (.165, .19, .545), .032, .031, .012, 'leg0', sx=.85)   # cannon bone
    both(cap, (.165, .49, .52), (.165, .20, .515), .021, .022, .01, 'leg0', sx=.8)      # flexor tendons
    both(ell, (.165, .165, .54), (.045, .05, .055), .015, 'leg0')            # fetlock
    both(cap, (.165, .15, .538), (.165, .075, .572), .033, .036, .012, 'leg0')   # pastern
    both(cap, (.165, .072, .576), (.165, .012, .598), .043, .062, .008, 'hoof0')  # hoof
    # --- neck: flattened side to side, crest on top, muscle along the underside to the jaw
    cap((0, 1.30, .56), (0, 1.86, .98), .23, .105, .08, 'neck', sx=.62)
    cap((0, 1.53, .42), (0, 1.99, .92), .085, .055, .07, 'neck', sx=.7)      # crest
    both(cap, (.075, 1.22, .66), (.045, 1.78, 1.03), .065, .04, .05, 'neck')  # brachiocephalicus
    # --- head
    ell((0, 1.94, 1.02), (.095, .09, .11), .05, 'head')                      # cranium / poll
    both(eseg, (.07, 1.90, .98), (.072, 1.70, 1.06), .04, .11, .03, 'head', side=(1, 0, 0))  # cheek / jaw plate
    both(cap, (.072, 1.70, .99), (.055, 1.62, 1.25), .02, .02, .02, 'head')  # lower jaw edge
    cap((0, 1.90, 1.10), (0, 1.61, 1.40), .085, .058, .04, 'head', sx=.95)   # nasal bone / face
    both(cap, (.085, 1.88, 1.07), (.072, 1.76, 1.18), .016, .012, .012, 'head')  # facial crest
    both(ell, (.092, 1.955, 1.095), (.03, .022, .035), .015, 'head')         # brow over the eye
    ell((0, 1.565, 1.45), (.068, .074, .08), .03, 'muzzle')                  # muzzle
    ell((0, 1.50, 1.425), (.05, .038, .06), .02, 'muzzle')                   # lips and chin
    both(cap, (.06, 2.04, .99), (.085, 2.235, .965), .038, .008, .015, 'ear', sx=.6)
    # --- tail dock
    cap((0, 1.52, -.86), (0, 1.42, -.97), .06, .045, .04, 'tail')
    # nostrils are carved out afterwards (see field)


NOSTRILS = [((.048, 1.545, 1.48), (.016, .026, .022)), ((-.048, 1.545, 1.48), (.016, .026, .022))]


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def prim_dist(P, kind, prm):
    if kind == 'ell':
        c, r, R = prm
        q = (P - c) @ R.T
        k0 = np.linalg.norm(q / r, axis=-1)
        k1 = np.linalg.norm(q / (r * r), axis=-1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
    a, b, r1, r2, sx = prm
    Q = P.copy()
    Q[..., 0] = a[0] + (Q[..., 0] - a[0]) / sx
    ba = b - a
    t = np.clip(((Q - a) @ ba) / np.dot(ba, ba), 0, 1)
    return np.linalg.norm(Q - a - t[..., None] * ba, axis=-1) - (r1 + (r2 - r1) * t)


def prim_box(kind, prm, k):
    if kind == 'ell':
        c, r, R = prm
        e = np.abs(R.T * r).sum(axis=1)
        return c - e - k, c + e + k
    a, b, r1, r2, sx = prm
    m = max(r1, r2) + k
    lo, hi = np.minimum(a, b) - m, np.maximum(a, b) + m
    lo[0] = min(a[0], b[0]) - m / sx - .01; hi[0] = max(a[0], b[0]) + m / sx + .01
    return lo, hi


def field(h=.006, pad=.05):
    """Sample the field on a grid; returns (F[z,y,x], origin, spacing)."""
    build()
    boxes = [prim_box(kd, p, k) for kd, p, k, _ in PRIMS]
    lo = np.min([b[0] for b in boxes], axis=0) - pad
    hi = np.max([b[1] for b in boxes], axis=0) + pad
    lo[1] = -.02
    n = np.ceil((hi - lo) / h).astype(int) + 1
    xs, ys, zs = (lo[i] + np.arange(n[i]) * h for i in range(3))
    F = np.full((n[2], n[1], n[0]), 1.0, dtype=np.float32)
    for (kd, p, k, _), (blo, bhi) in zip(PRIMS, boxes):
        i0 = np.maximum(((blo - lo) / h).astype(int), 0)
        i1 = np.minimum(((bhi - lo) / h).astype(int) + 2, n)
        Z, Y, X = np.meshgrid(zs[i0[2]:i1[2]], ys[i0[1]:i1[1]], xs[i0[0]:i1[0]], indexing='ij')
        P = np.stack([X, Y, Z], -1)
        d = prim_dist(P, kd, p).astype(np.float32)
        sub = F[i0[2]:i1[2], i0[1]:i1[1], i0[0]:i1[0]]
        F[i0[2]:i1[2], i0[1]:i1[1], i0[0]:i1[0]] = smin(sub, d, k)
    # carve nostrils
    for c, r in NOSTRILS:
        c, r = V(*c), V(*r)
        i0 = np.maximum(((c - r - .02 - lo) / h).astype(int), 0); i1 = np.minimum(((c + r + .02 - lo) / h).astype(int) + 2, n)
        Z, Y, X = np.meshgrid(zs[i0[2]:i1[2]], ys[i0[1]:i1[1]], xs[i0[0]:i1[0]], indexing='ij')
        d = prim_dist(np.stack([X, Y, Z], -1), 'ell', (c, r, np.eye(3)))
        sub = F[i0[2]:i1[2], i0[1]:i1[1], i0[0]:i1[0]]
        F[i0[2]:i1[2], i0[1]:i1[1], i0[0]:i1[0]] = -smin(-sub, d, .008)
    F = np.maximum(F, -(np.arange(n[1]) * h + lo[1])[None, :, None].astype(np.float32))   # flat soles
    return F, lo, h


if __name__ == '__main__':
    import json, time
    t = time.time()
    F, lo, h = field()
    F.tofile('field.bin')
    json.dump({'x0': lo[0], 'y0': lo[1], 'z0': lo[2], 'nx': F.shape[2], 'ny': F.shape[1], 'nz': F.shape[0], 'H': h}, open('field.json', 'w'))
    print('field', F.shape, len(PRIMS), 'primitives', round(time.time() - t, 1), 's')

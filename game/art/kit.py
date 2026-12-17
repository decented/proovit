"""
The sculpt kit: everything the farm's models are made with.

Space is the game's own: x right, y up, z forward, metres, ground at y = 0.
A model is a function `def thing(m)` that adds parts to `m`. It is run twice,
at m.q = 1 (full) and m.q = LITE (the light version for Simple graphics and the
petting close-up), so use m.n(full, lite) wherever a count matters.

Run:  bash art/build.sh animals.py [names...]   (writes src/world/sculpt/data/<name>.json)
"""
import sys, os, re, json, math, base64, random
import numpy as np, bpy, openvdb
from mathutils.bvhtree import BVHTree
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'src/world/sculpt/data')
LITE = .30
V = lambda *a: np.array(a, float)
sin, cos, pi = math.sin, math.cos, math.pi

# ---- colour ----------------------------------------------------------------
def hexc(h):
    if not isinstance(h, str): return np.asarray(h, float)
    h = h.lstrip('#'); return np.array([int(h[i:i+2], 16)/255 for i in (0, 2, 4)])
def lin(c): c = np.asarray(c, float); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def mix(a, b, t): return hexc(a)*(1-t) + hexc(b)*t
def mixc(a, b, t): t = np.asarray(t, float)[..., None]; return hexc(a)*(1-t) + hexc(b)*t
def sh(c, f): return np.clip(hexc(c)*f, 0, 1) if f <= 1 else mix(c, '#ffffff', min(1, f-1))
def sstep(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
class _Pal:
    """feel.palette, read from the game's own tuning file: one source of truth."""
    def __init__(s):
        src = open(os.path.join(ROOT, 'src/tuning/index.ts')).read(); i = src.index('  palette: {'); body = src[i:src.index('\n  },', i)]
        s.__dict__.update(dict(re.findall(r"(\w+): '(#[0-9a-fA-F]{6})'", body)))
P = _Pal()

# ---- soft volumes (signed distance) ----------------------------------------
def rotm(rx=0, ry=0, rz=0):
    cx, sx, cy, sy, cz, sz = cos(rx), sin(rx), cos(ry), sin(ry), cos(rz), sin(rz)
    return np.array([[cy*cz, -cy*sz, sy], [cx*sz+sx*sy*cz, cx*cz-sx*sy*sz, -sx*cy], [sx*sz-cx*sy*cz, sx*cz+cx*sy*sz, cx*cy]])
def ell(c, r, rot=None):
    """Ellipsoid: centre, radii, optional (rx, ry, rz)."""
    c = V(*c); r = V(*r); R = rotm(*rot) if rot else None
    def f(p):
        q = p-c
        if R is not None: q = q@R
        k0 = np.linalg.norm(q/r, axis=-1); k1 = np.linalg.norm(q/(r*r), axis=-1)
        return np.where(k1 < 1e-9, -r.min(), k0*(k0-1)/np.maximum(k1, 1e-9))
    return f
def cone(a, b, ra, rb):
    """Round-ended taper from a (radius ra) to b (radius rb). ra == rb is a capsule."""
    a = V(*a); b = V(*b); ab = b-a; L = ab@ab
    def f(p):
        t = np.clip(((p-a)@ab)/L, 0, 1); return np.linalg.norm(p-a-t[..., None]*ab, axis=-1)-(ra+(rb-ra)*t)
    return f
def rbox(c, half, r, rot=None):
    """Rounded box volume: centre, half sizes, corner radius."""
    c = V(*c); h = V(*half)-r; R = rotm(*rot) if rot else None
    def f(p):
        q = p-c
        if R is not None: q = q@R
        d = np.abs(q)-h; return np.linalg.norm(np.maximum(d, 0), axis=-1)+np.minimum(d.max(-1), 0)-r
    return f
def smin(a, b, k): h = np.maximum(k-np.abs(a-b), 0)/k; return np.minimum(a, b)-h*h*k*.25
def un(fs, k):
    """Smooth union; k is how far the join melts, in metres."""
    def f(p):
        d = fs[0](p)
        for g in fs[1:]: d = smin(d, g(p), k)
        return d
    return f
def cut(f, g, k):
    """f with g scooped out, edge softened by k."""
    def h(p):
        a = f(p); b = -g(p); m = np.maximum(k-np.abs(a-b), 0)/k; return np.maximum(a, b)+m*m*k*.25
    return h
def inter(f, g): return lambda p: np.maximum(f(p), g(p))
def above(y): return lambda p: y-p[..., 1]      # keep what is above y, with inter()
def below(y): return lambda p: p[..., 1]-y
def chain(pts, rs, k=.004): return un([cone(pts[i], pts[i+1], rs[i], rs[i+1]) for i in range(len(pts)-1)], k)
def tufts(items, k=.02):
    """Locks of hair: (root, tip, bend, radius)."""
    return un([chain([V(*a), (V(*a)+V(*b))/2+V(*o), V(*b)], [r, r*.72, .006]) for a, b, o, r in items], k)
def both(mk): return [mk(-1), mk(1)]
def bez(pts, n):
    pts = [V(*p) for p in pts]; out = []
    for t in np.linspace(0, 1, n):
        q = list(pts)
        while len(q) > 1: q = [q[i]*(1-t)+q[i+1]*t for i in range(len(q)-1)]
        out.append(q[0])
    return out
def grad(f, p, e=.0015):
    g = np.stack([f(p+V(*(e*(np.arange(3) == i))))-f(p-V(*(e*(np.arange(3) == i)))) for i in range(3)], -1)
    return g/np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
def wob(p, f=9, s=0): return np.sin(p[:, 0]*f+s)*np.sin(p[:, 1]*f*1.3+1+s)*np.sin(p[:, 2]*f*.9+2+s)
def blob(p, c, r, w=.02, s=0):
    """A soft-edged, slightly ragged patch: 1 inside, 0 outside."""
    return sstep(w*4, -w*4, np.linalg.norm((p-V(*c))/V(*r), axis=1)-1+wob(p, 14, s)*.22)
def orient(p, n, t):
    t = np.asarray(t, int).reshape(-1, 3).copy(); fn = np.cross(p[t[:, 1]]-p[t[:, 0]], p[t[:, 2]]-p[t[:, 0]])
    bad = np.einsum('ij,ij->i', fn, n[t].sum(1)) < 0; t[bad] = t[bad][:, ::-1]; return p, n, t

# ---- paint helpers -----------------------------------------------------------
def wood(base, axis=0, seed=0, grain=.10):
    """Painted timber: streaks along the grain, each board its own shade, pale ends."""
    r = random.Random(seed); b = hexc(base)*(1+r.uniform(-grain, grain)); o = [r.uniform(0, 9) for _ in range(3)]
    def f(p, n):
        q = np.delete(p, axis, 1); s = np.sin(q[:, 0]*61+o[0])*.5+np.sin(q[:, 1]*47+o[1]+p[:, axis]*1.7)*.5
        c = b*(1+s[:, None]*grain*.6); return np.clip(mixc(c, sh(c, 1.0), 0)+(np.abs(n[:, axis]) > .8)[:, None]*.07, 0, 1)
    return f

class Model:
    def __init__(m, name, q): m.name = name; m.q = q; m.parts = []; m.coats = ['main']; m.zones = ['']; m.bone = []; m.par = []; m.piv = []; m.extra = {}; m.ground = True; m.ao_reach = .35; m.ao_strength = .62; m.shade_tint = '#7a4a3a'
    def n(m, full, lite): return full if m.q == 1 else lite
    def bones(m, spec):
        """spec: [(name, parent or None, (x, y, z)), ...] in order, parents first."""
        for b, p, at in spec: m.bone.append(b); m.par.append(-1 if p is None else m.bone.index(p)); m.piv.append(tuple(map(float, at)))
    # -- adding geometry. paint is a colour, or f(p, n) -> colours, or a list of either with one per coat.
    def raw(m, p, n, t, paint, skin=None, ao=1.0, zone=''):
        """skin: a bone name, or f(p) -> weights of shape (len(p), len(bones))."""
        p = np.asarray(p, float); n = np.asarray(n, float); p, n, t = orient(p, n, t)
        if zone not in m.zones: m.zones.append(zone)
        W = None
        if m.bone:
            if callable(skin): W = skin(p)
            else: W = np.zeros((len(p), len(m.bone))); W[:, m.bone.index(skin or m.bone[0])] = 1
        m.parts.append(dict(p=p, n=n, t=t, paint=paint, W=W, ao=ao, z=m.zones.index(zone)))
    def sdf(m, f, lo, hi, vox, tris, paint, skin=None, ao=1.0, zone='', min_tris=24):
        """Mesh a soft volume inside the box lo..hi. vox is detail (m); tris is the full budget."""
        lo = V(*lo); hi = V(*hi); k = np.ceil((hi-lo)/vox).astype(int)+1; ax = [lo[i]+np.arange(k[i])*vox for i in range(3)]
        G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
        d = np.concatenate([f(c) for c in np.array_split(G, max(1, len(G)//200000))]).reshape(k)
        g = openvdb.FloatGrid(background=float(vox*4)); g.copyFromArray(np.clip(d, -vox*4, vox*4).astype(np.float32))
        pt, T, Q = g.convertToPolygons(isovalue=0.0, adaptivity=0.0)
        if len(pt) == 0: raise SystemExit(f'{m.name}: empty volume')
        me = bpy.data.meshes.new('t'); me.from_pydata((np.asarray(pt, float)*vox+lo).tolist(), [], [tuple(map(int, q)) for q in Q]+[tuple(map(int, q)) for q in T])
        ob = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(ob); md = ob.modifiers.new('d', 'DECIMATE')
        md.ratio = min(1, max(min_tris, tris*m.q)/(len(Q)*2+len(T))); md.use_collapse_triangulate = True
        p, t = _eval(ob)
        for _ in range(3): p = p-grad(f, p)*np.clip(f(p), -vox, vox)[:, None]*.9
        m.raw(p, grad(f, p), t, paint, skin, ao, zone)
    def box(m, c, size, paint, r=.015, rot=None, skin=None, ao=1.0, zone='', seg=None, long=1, wobble=0., taper=None, seed=0):
        """Bevelled box. size is full width/height/depth; r the bevel; long splits its longest side (for grain or wobble); taper=(sx, sz) scales the top."""
        h = V(*size)/2; r = min(r, h.min()*.98); seg = m.n(1 if seg is None else seg, 0); P_, N_, T_ = [], [], []; L = int(np.argmax(h))
        def line(i):
            if seg == 0: a = [-h[i], h[i]]
            else: s = [r*(1-math.tan(pi/4*(1-j/seg))) for j in range(seg+1)]; a = [-h[i]+x for x in s]+[h[i]-x for x in s[::-1]]
            if i == L and long > 1: k = a.index(max(x for x in a if x < 0)); a = a[:k+1]+list(np.linspace(a[k], a[k+1], long+1)[1:-1])+a[k+1:]
            return a
        for ax in range(3):
            u, v = [i for i in range(3) if i != ax]; lu, lv = line(u), line(v)
            for s in (-1, 1):
                o = len(P_)
                for a in lu:
                    for b in lv:
                        q = np.zeros(3); q[ax] = s*h[ax]; q[u] = a; q[v] = b
                        if seg == 0: nn = np.zeros(3); nn[ax] = s; pp = q
                        else: inn = np.clip(q, -(h-r), h-r); d = q-inn; nn = d/np.linalg.norm(d); pp = inn+nn*r
                        P_.append(pp); N_.append(nn)
                w = len(lv)
                for i in range(len(lu)-1):
                    for j in range(w-1): a = o+i*w+j; T_ += [(a, a+1, a+w), (a+1, a+w+1, a+w)]
        p = np.array(P_); n = np.array(N_)
        if taper: f = (p[:, 1]/h[1]+1)/2; p[:, 0] *= 1+(taper[0]-1)*f; p[:, 2] *= 1+(taper[1]-1)*f
        if wobble:
            o = random.Random(seed).uniform(0, 9); x = p[:, L]
            for i in range(3):
                if i != L: p[:, i] += np.sin(x*5.3/max(h[L], .1)*.6+o+i*2)*wobble
        R = rotm(*rot) if rot else np.eye(3); m.raw(p@R.T+V(*c), n@R.T, T_, paint, skin, ao, zone)
    def beam(m, a, b, w, h, paint, r=.012, roll=0., **k):
        """A bevelled timber from a to b: w wide, h deep."""
        a = V(*a); b = V(*b); d = b-a; L = np.linalg.norm(d); d /= L; up = V(0, 1, 0) if abs(d[1]) < .95 else V(0, 0, 1)
        x = np.cross(up, d); x /= np.linalg.norm(x); y = np.cross(d, x); c_, s_ = cos(roll), sin(roll); R = np.stack([x*c_+y*s_, y*c_-x*s_, d], 1)
        q = Model('tmp', m.q); q.box((0, 0, 0), (w, h, L), '#fff', r, **{i: j for i, j in k.items() if i in ('seg', 'long', 'wobble', 'taper', 'seed')}); pt = q.parts[0]
        m.raw(pt['p']@R.T+(a+b)/2, pt['n']@R.T, pt['t'], paint, k.get('skin'), k.get('ao', 1.0), k.get('zone', ''))
    def lathe(m, prof, paint, c=(0, 0, 0), seg=20, rot=None, skin=None, ao=1.0, zone='', smooth=.6, squash=(1, 1), close=True):
        """Spin a profile [(radius, y), ...] round y. Corners sharper than `smooth` radians stay crisp."""
        seg = m.n(seg, max(6, int(seg*.45))); pr = [V(*q) for q in prof]; runs = [[pr[0]]]
        for i in range(1, len(pr)):
            runs[-1].append(pr[i])
            if i < len(pr)-1:
                a = pr[i]-pr[i-1]; b = pr[i+1]-pr[i]; ang = abs((math.atan2(b[1], b[0])-math.atan2(a[1], a[0])+pi) % (2*pi)-pi)
                if ang > smooth: runs.append([pr[i]])
        P_, N_, T_ = [], [], []
        for run in runs:
            o = len(P_); k = len(run)
            for i, q in enumerate(run):
                d = run[min(i+1, k-1)]-run[max(i-1, 0)]; nr, ny = d[1], -d[0]; l = math.hypot(nr, ny) or 1
                for j in range(seg): a = 2*pi*j/seg; P_.append((q[0]*cos(a)*squash[0], q[1], q[0]*sin(a)*squash[1])); N_.append((nr/l*cos(a), ny/l, nr/l*sin(a)))
            for i in range(k-1):
                for j in range(seg): a = o+i*seg+j; b = o+i*seg+(j+1) % seg; T_ += [(a, b, a+seg), (b, b+seg, a+seg)]
        p = np.array(P_); n = np.array(N_); t = np.array(T_); fa = np.linalg.norm(np.cross(p[t[:, 1]]-p[t[:, 0]], p[t[:, 2]]-p[t[:, 0]]), axis=1); t = t[fa > 1e-10]
        # a profile listed bottom to top on the outside faces outwards; flip n if it was listed the other way
        R = rotm(*rot) if rot else np.eye(3); m.raw(p@R.T+V(*c), n@R.T, t, paint, skin, ao, zone)
    def cyl(m, a, b, ra, rb, paint, seg=14, r=.008, **k):
        """A bevelled post, pole or disc from a to b."""
        a = V(*a); b = V(*b); d = b-a; L = np.linalg.norm(d); d /= L; e = min(r, L*.4, ra*.6 or r, rb*.6 or r)
        prof = [(0, 0), (max(ra-e, 0), 0), (ra, e), (rb, L-e), (max(rb-e, 0), L), (0, L)]
        x = np.cross(d, V(0, 0, 1) if abs(d[2]) < .9 else V(1, 0, 0)); x /= np.linalg.norm(x); R = np.stack([x, d, np.cross(x, d)], 1)
        q = Model('tmp', m.q); q.lathe(prof, '#fff', seg=seg); pt = q.parts[0]
        m.raw(pt['p']@R.T+a, pt['n']@R.T, pt['t'], paint, k.get('skin'), k.get('ao', 1.0), k.get('zone', ''))
    def ball(m, c, r, paint, nu=16, nv=10, rot=None, skin=None, ao=1.0, zone=''):
        """Ellipsoid from a plain grid (cheap). r is a radius or three."""
        r = V(*(r if hasattr(r, '__len__') else (r, r, r))); nu = m.n(nu, max(6, nu//2)); nv = m.n(nv, max(4, nv//2))
        a, b = np.meshgrid(np.arange(nu)*2*pi/nu, np.arange(nv+1)*pi/nv); d = np.stack([np.sin(b)*np.cos(a), np.cos(b), np.sin(b)*np.sin(a)], -1).reshape(-1, 3)
        T_ = [x for j in range(nv) for i in range(nu) for x in ((j*nu+i, j*nu+(i+1) % nu, (j+1)*nu+i), (j*nu+(i+1) % nu, (j+1)*nu+(i+1) % nu, (j+1)*nu+i))]
        T_ = [t for t in T_ if not (t[0] < nu and t[1] < nu) and not (t[1] >= nv*nu and t[2] >= nv*nu)]
        n = d/r; n /= np.linalg.norm(n, axis=1, keepdims=True); R = rotm(*rot) if rot else np.eye(3); m.raw((d*r)@R.T+V(*c), n@R.T, T_, paint, skin, ao, zone)
    def tube(m, path, r, paint, sides=6, taper=True, skin=None, ao=1.0, zone='', caps=True):
        """A rope, stalk or painted stroke along a path. r is a number or one per point."""
        path = [V(*q) for q in path]
        if m.q < 1 and len(path) > 6: path = path[::2]+([path[-1]] if len(path) % 2 == 0 else [])
        k = len(path); sides = m.n(sides, max(3, sides//2)); P_, N_, T_ = [], [], []; ref = None
        for i, c in enumerate(path):
            d = path[min(i+1, k-1)]-path[max(i-1, 0)]; d /= np.linalg.norm(d)
            if ref is None: ref = V(0, 0, 1) if abs(d[2]) < .8 else V(0, 1, 0)
            a = np.cross(d, ref); a /= np.linalg.norm(a); b = np.cross(d, a); ref = -b if np.dot(b, ref) < 0 else b
            rr = (r[min(i, len(r)-1)] if hasattr(r, '__len__') else r)*((.35+.65*sin(pi*(i+.5)/k)**.5) if taper else 1)
            for j in range(sides): th = 2*pi*j/sides; v = a*cos(th)+b*sin(th); P_.append(c+v*rr); N_.append(v)
        for i in range(k-1):
            for j in range(sides): a = i*sides+j; b = i*sides+(j+1) % sides; T_ += [(a, b, a+sides), (b, b+sides, a+sides)]
        if caps:
            for e, s in ((0, -1), (k-1, 1)): o = len(P_); P_.append(path[e]); d = path[min(e+1, k-1)]-path[max(e-1, 0)]; N_.append(s*d/np.linalg.norm(d)); T_ += [(o, e*sides+j, e*sides+(j+1) % sides) for j in range(sides)]
        m.raw(np.array(P_), np.array(N_), T_, paint, skin, ao, zone)
    def sheet(m, grid, paint, thick=0., **k):
        """A surface from a grid of points [rows][cols] (leaves, cloth, roofs, water). thick gives it a back and edges."""
        g = np.array(grid, float); a, b, _ = g.shape; du = np.gradient(g, axis=0); dv = np.gradient(g, axis=1); n = np.cross(du, dv); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
        T_ = [x for i in range(a-1) for j in range(b-1) for x in ((i*b+j, i*b+j+1, (i+1)*b+j), (i*b+j+1, (i+1)*b+j+1, (i+1)*b+j))]; p = g.reshape(-1, 3); n = n.reshape(-1, 3); m.raw(p+n*thick/2, n, T_, paint, **k)
        if thick:
            m.raw(p-n*thick/2, -n, T_, paint, **k); ring = [(0, j) for j in range(b)]+[(i, b-1) for i in range(1, a)]+[(a-1, j) for j in range(b-2, -1, -1)]+[(i, 0) for i in range(a-2, 0, -1)]
            c = p.mean(0); E = []; EN = []; ET = []
            for i, (u, v) in enumerate(ring): q = g[u, v]; nn = n[u*b+v]; o = q-c; o = o-nn*(o@nn); o /= np.linalg.norm(o)+1e-9; E += [q+nn*thick/2, q-nn*thick/2]; EN += [o, o]
            L = len(ring); ET = [x for i in range(L) for x in ((2*i, 2*i+1, 2*((i+1) % L)), (2*i+1, 2*((i+1) % L)+1, 2*((i+1) % L)))]; m.raw(np.array(E), np.array(EN), ET, paint, **k)
    def prism(m, poly, z0, z1, paint, rot=None, at=(0, 0, 0), **k):
        """Extrude a flat outline [(x, y), ...] from z0 to z1 (gables, signs, hearts)."""
        from mathutils.geometry import tessellate_polygon
        pl = [Vector((x, y, 0)) for x, y in poly]; T0 = tessellate_polygon([pl]); L = len(poly); P_, N_, T_ = [], [], []
        for z, s in ((z0, -1), (z1, 1)): o = len(P_); P_ += [(x, y, z) for x, y in poly]; N_ += [(0, 0, s)]*L; T_ += [tuple(o+i for i in t) for t in T0]
        area = sum(poly[i][0]*poly[(i+1) % L][1]-poly[(i+1) % L][0]*poly[i][1] for i in range(L))
        for i in range(L):
            a, b = poly[i], poly[(i+1) % L]; d = V(b[1]-a[1], a[0]-b[0], 0)*(1 if area > 0 else -1); d /= np.linalg.norm(d)+1e-9; o = len(P_); P_ += [(*a, z0), (*b, z0), (*a, z1), (*b, z1)]; N_ += [tuple(d)]*4; T_ += [(o, o+1, o+2), (o+1, o+3, o+2)]
        R = rotm(*rot) if rot else np.eye(3); m.raw(np.array(P_, float)@R.T+V(*at), np.array(N_, float)@R.T, T_, paint, **k)
    def bpy(m, ob, paint, **k):
        """Any Blender object, modifiers applied, already in the game's space. Flat unless shaded smooth."""
        p, t = _eval(ob); a = p[t].reshape(-1, 3); fn = np.cross(p[t[:, 1]]-p[t[:, 0]], p[t[:, 2]]-p[t[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9); m.raw(a, np.repeat(fn, 3, 0), np.arange(len(a)).reshape(-1, 3), paint, **k)
    # -- finishing
    def finish(m):
        off = 0; P_, N_, T_, Z_, W_, A_ = [], [], [], [], [], []; C_ = [[] for _ in m.coats]
        for q in m.parts: P_.append(q['p']); N_.append(q['n']); T_.append(q['t']+off); off += len(q['p']); Z_.append(np.full(len(q['p']), q['z'])); W_.append(q['W'])
        p, n, t = np.concatenate(P_), np.concatenate(N_), np.concatenate(T_)
        tris = t.tolist(); vs = p.tolist()
        if m.ground and p[:, 1].min() > -.05: o = len(vs); e = 9; vs += [(-e, -.001, -e), (e, -.001, -e), (e, -.001, e), (-e, -.001, e)]; tris += [(o, o+1, o+2), (o, o+2, o+3)]
        bvh = BVHTree.FromPolygons(vs, tris); rr = random.Random(4); dirs = []
        for i in range(26): u = (i+.5)/26; a = i*2.39996; s = math.sqrt(u); dirs.append((s*cos(a), math.sqrt(1-u), s*sin(a)))
        off = 0
        for q in m.parts:
            k = len(q['p']); o = np.ones(k)
            if q['ao'] > 0:
                for i in range(k):
                    nn = Vector(q['n'][i]); tn = nn.orthogonal().normalized(); bn = nn.cross(tn); at = Vector(q['p'][i])+nn*.006; hit = 0.
                    for x, y, z in dirs:
                        h = bvh.ray_cast(at, tn*x+nn*y+bn*z, m.ao_reach)
                        if h[0] is not None: hit += (1-h[3]/m.ao_reach)**.6
                    o[i] = 1-hit/len(dirs)*m.ao_strength*q['ao']
            for ci in range(len(m.coats)):
                f = q['paint'][ci] if isinstance(q['paint'], (list, tuple)) and len(q['paint']) == len(m.coats) and not (len(m.coats) == 3 and isinstance(q['paint'][0], float)) else q['paint']
                c = f(q['p'], q['n']) if callable(f) else hexc(f); c = np.tile(c, (k, 1)) if np.ndim(c) == 1 else c
                C_[ci].append(np.clip(c*(o[:, None]+(1-o[:, None])*hexc(m.shade_tint)*.9), 0, 1))
        return dict(p=p, n=n, t=t, z=np.concatenate(Z_), W=np.concatenate(W_) if m.bone else None, c=[np.concatenate(c) for c in C_])

def _eval(ob):
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); ev.calc_loop_triangles()
    p = np.array([v.co[:] for v in ev.vertices]); t = np.array([lt.vertices[:] for lt in ev.loop_triangles]); bpy.data.objects.remove(ob); return p, t

def grow(m, bone, factor, kids):
    """Scale everything under a bone about its pivot (a bigger head), bones included."""
    c = V(*m.piv[m.bone.index(bone)]); ids = [m.bone.index(k) for k in kids]
    for q in m.parts: w = q['W'][:, ids].sum(1)/q['W'].sum(1); q['p'] = q['p']+w[:, None]*(factor-1)*(q['p']-c)
    for i in ids: m.piv[i] = tuple(c+(V(*m.piv[i])-c)*factor)

def pack(g, m):
    """One level of detail as compact bytes. `decode` in src/world/sculpt/index.ts reads them back."""
    p = g['p']; lo, hi = p.min(0), p.max(0); span = np.maximum(hi-lo, 1e-6); nv = len(p); tris = g['t'].reshape(-1).astype(np.int64)
    assert nv < 65536, 'too many vertices for one model'
    # Vertices in the order the triangles meet them, so neighbours in the file are neighbours on the model.
    met, first = np.unique(tris, return_index=True); order = met[np.argsort(first)]; place = np.zeros(nv, np.int64); place[order] = np.arange(len(order)); tris = place[tris]; nv = len(order)
    step = lambda a: np.diff(a[order].astype(np.int64), axis=0, prepend=np.zeros((1, a.shape[1]), np.int64)).T
    wide = lambda a: (a & 255).astype('u1').tobytes()+(a >> 8).astype('u1').tobytes()
    small = lambda a: (step(a) & 255).astype('u1').tobytes()
    at = step(np.round((p-lo)/span*4095)); b = [wide((at << 1) ^ (at >> 63))]
    b.append(small(np.round(np.clip(g['n'], -1, 1)*63)+64))
    for c in g['c']: b.append(small(np.round(c*127)))
    if len(m.zones) > 1: b.append(g['z'][order].astype('u1').tobytes())
    if m.bone:
        W = g['W']/g['W'].sum(1, keepdims=True); top = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, top, 1); w = np.round(w/w.sum(1, keepdims=True)*15)
        if top.shape[1] < 4: top = np.pad(top, ((0, 0), (0, 4-top.shape[1]))); w = np.pad(w, ((0, 0), (0, 4-w.shape[1])))
        b.append(top[order].astype('u1').T.tobytes()); b.append(w[order, 1:].astype('u1').T.tobytes())  # the first weight is whatever is left
    b.append(wide(np.maximum.accumulate(np.concatenate([[-1], tris]))[:-1]+1-tris))
    return dict(nv=nv, nt=len(g['t']), min=lo.round(5).tolist(), max=hi.round(5).tolist(), data=base64.b64encode(b''.join(b)).decode())

def build(models):
    """models: {name: function}. Names on the command line build only those."""
    want = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []; os.makedirs(DATA, exist_ok=True)
    for name, fn in models.items():
        if want and name not in want: continue
        lods = []
        for q in (1, LITE):
            random.seed(7); m = Model(name, q); fn(m); g = m.finish(); lods.append(pack(g, m))
        out = dict(v=2, name=name, coats=m.coats, zones=m.zones, bones=m.bone, parents=m.par, pivots=[[round(x, 5) for x in q] for q in m.piv], extra=m.extra, lods=lods)
        f = os.path.join(DATA, name+'.json'); json.dump(out, open(f, 'w'), separators=(',', ':'))
        print(f"BUILT {name:22s} full {lods[0]['nt']:6d} tris  lite {lods[1]['nt']:5d}  {os.path.getsize(f)//1024:4d} KB  box {lods[0]['min']} {lods[0]['max']}")

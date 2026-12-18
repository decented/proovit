"""
Buildings, fences and farm furniture. See ART.md for the look.

Play always looks north, so a child sees the +z side of everything. The farm
turns the office, the hutch, the coop and the goat rocks to face into their
pens, which shows us their -z side: those models have a handsome back too.
"""
from kit import *
from faces import oval, onto

WHITE = P.enamel; IRON = mix(P.uiInk, P.scoopMetalDark, .30); BRASS = P.uiCoin; GLASS = mix(P.water, P.sky, .45)
DARK = mix(P.woodDark, sh(P.woodDark, .3), .62); STONE = mix(P.rabbitGrey, P.path, .42); OLDWOOD = mix(P.woodDark, P.rabbitGrey, .25)
X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)

# ---- carpentry -------------------------------------------------------------
def toned(base, c, d, half, seed, var=.07, pale=.10, dirt=0.):
    """Timber paint: every board its own shade, drifting along its length, paler where it was sawn."""
    r = random.Random(seed*7919+13); tone = 1+r.uniform(-var, var); hue = r.uniform(-.5, .5)*var; o = r.uniform(0, 9); b = hexc(base)
    def f(p, n):
        x = ((p-c)@d)/max(half, 1e-6); col = b*(tone+.035*np.sin(x*3.1+o))[:, None]*V(1+hue, 1, 1-hue*1.2)
        col = mixc(np.clip(col, 0, 1), mix(base, '#ffffff', .45), pale*np.clip(np.abs(n@d)*4-2, 0, 1)*2)
        return mixc(col, P.soil, dirt*sstep(.42, .0, p[:, 1]))
    return f
def slab(m, c, size, base, r=.02, rot=None, long=1, wobble=0., seed=0, taper=1., var=.07, pale=.10, dirt=0., B=None, axis=None, caps=True, back=None, **k):
    """
    A board with softly rounded edges for 44 triangles (12 in the light version). Corner normals belong
    to the flat faces, so the light rolls over each edge. `long` splits it for wobble and contact shading.
    `caps` is True, False or the one end (-1 or 1) that shows; `back` names the direction of a wall it lies on: that side is never seen, so it is left out.
    """
    h = V(*size)/2; L = int(np.argmax(h)) if axis is None else axis; iu, iv = [i for i in range(3) if i != L]; a, b = h[iu], h[iv]; lite = m.q < 1
    r = 0 if lite else min(r, a*.95, b*.95, h[L]*.95); long = 1 if lite else long; o = random.Random(seed).uniform(0, 9)
    ring = [((a-r, b), (0, 1)), ((r-a, b), (0, 1)), ((-a, b-r), (-1, 0)), ((-a, r-b), (-1, 0)), ((r-a, -b), (0, -1)), ((a-r, -b), (0, -1)), ((a, r-b), (1, 0)), ((a, b-r), (1, 0))]
    P_, N_, T_ = [], [], []
    def put(l, u, v, nl, nu, nv):
        f = (l/h[L]+1)/2; s = 1+(taper-1)*f; q = np.zeros(3); n = np.zeros(3); q[L] = l; q[iu] = u*s; q[iv] = v*s; n[L] = nl; n[iu] = nu; n[iv] = nv
        if wobble and not lite: q[iu] += math.sin(l*2.3/max(h[L], .3)+o)*wobble; q[iv] += math.sin(l*2.9/max(h[L], .3)+o*2)*wobble
        P_.append(q); N_.append(n); return len(P_)-1
    ends = {True: (-1, 1), False: ()}.get(caps, (caps,)); e0, e1 = (h[L]-(r if s in ends else 0) for s in (-1, 1))   # an end without a cap runs into something
    for l in np.linspace(-e0, e1, long+1):
        for (u, v), (nu, nv) in ring: put(l, u, v, 0, nu, nv)
    for i in range(long):
        for j in range(8):
            if r == 0 and j % 2: continue
            p, q = i*8+j, i*8+(j+1) % 8; T_ += [(p, q, p+8), (q, q+8, p+8)]
    if ends:
        for s in ends:
            e = [put(s*h[L], u, v, s, 0, 0) for u, v in ((a-r, b-r), (r-a, b-r), (r-a, r-b), (a-r, r-b))]; T_ += [(e[0], e[1], e[2]), (e[0], e[2], e[3])]; w = 0 if s < 0 else long*8
            if r:
                for j in range(4):
                    x, y = w+2*j, w+2*j+1; T_ += [(e[j], x, y), (e[j], y, e[(j+1) % 4]), (e[(j+1) % 4], y, w+(2*j+2) % 8)]
    R = B if B is not None else rotm(*rot) if rot else np.eye(3); c = V(*c); d = R[:, L]
    if back is not None: hid = np.array(N_)@R.T@V(*back) > .9; T_ = [t for t in T_ if not hid[list(t)].any()]
    m.raw(np.array(P_)@R.T+c, np.array(N_)@R.T, T_, toned(base, c, d, h[L], seed, var, pale, dirt) if not callable(base) else base, **k)
def basis(d, up=Y):
    """Right, up and along for a timber running in direction d."""
    d = d/np.linalg.norm(d); up = up if abs(d@up) < .96 else Z; x = np.cross(up, d); x /= np.linalg.norm(x); return np.stack([x, np.cross(d, x), d], 1)
def spar(m, a, b, w, h, base, up=Y, **k):
    """A board from a to b, w wide and h deep."""
    a, b = V(*a), V(*b); slab(m, (a+b)/2, (w, h, np.linalg.norm(b-a)), base, B=basis(b-a, up), axis=2, **k)
def bend(m, pts, w, h, base, across=Z, r=.02, seed=0, var=.04, pale=0, dirt=0, back=None, caps=True, **k):
    """One bent timber along a path: w deep (along `across`), h tall. No seams, so it suits arches and swept rails."""
    pts = [V(*p) for p in pts]; pts = pts[::2]+([pts[-1]] if len(pts) % 2 == 0 else []) if m.q < 1 and len(pts) > 4 else pts; across = V(*across); a, b = w/2, h/2; r = 0 if m.q < 1 else min(r, a*.9, b*.9); P_, N_, T_ = [], [], []; n = len(pts); L = np.linalg.norm(pts[-1]-pts[0])/2
    ring = [((a-r, b), (0, 1)), ((r-a, b), (0, 1)), ((-a, b-r), (-1, 0)), ((-a, r-b), (-1, 0)), ((r-a, -b), (0, -1)), ((a-r, -b), (0, -1)), ((a, r-b), (1, 0)), ((a, b-r), (1, 0))]
    for i, p in enumerate(pts):
        d = unit_(pts[min(i+1, n-1)]-pts[max(i-1, 0)]); up = unit_(np.cross(d, across))
        for (u, v), (nu, nv) in ring: P_.append(p+across*u+up*v); N_.append(across*nu+up*nv)
    for i in range(n-1):
        for j in range(8):
            if r or j % 2 == 0: p, q = i*8+j, i*8+(j+1) % 8; T_ += [(p, q, p+8), (q, q+8, p+8)]
    if caps:
        for i, s in ((0, -1), (n-1, 1)): d = unit_(pts[min(i+1, n-1)]-pts[max(i-1, 0)]); o = len(P_); P_ += P_[i*8:i*8+8]; N_ += [d*s]*8; T_ += [(o, o+j, o+j+1) for j in range(1, 7)]
    if back is not None: hid = np.array(N_)@V(*back) > .9; T_ = [t for t in T_ if not hid[list(t)].any()]
    m.raw(np.array(P_), np.array(N_), T_, toned(base, (pts[0]+pts[-1])/2, unit_(pts[-1]-pts[0]), L, seed, var, pale, dirt) if not callable(base) else base, **k)
def wall(m, O, U, Up, edges, lo, hi, base, g=.022, rows=2, seed=0, var=.07, dirt=.35, gap=.02, ao=.45):
    """
    Planked wall: O its origin, U across, Up up; edges are the joints between planks; lo(u), hi(u) where
    each ends. Every plank is a little proud or shy of its neighbour, with a groove between.
    """
    U, Up, O = V(*U), V(*Up), V(*O); N = np.cross(U, Up); rr = random.Random(seed)
    if m.q < 1: edges = edges[::2]+([edges[-1]] if len(edges) % 2 == 0 else [])
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        out = rr.uniform(-.006, .008); s = min(gap, (b-a)*.2)
        line = [(a, -g, -.75), (a+s, out, 0), (b-s, out, 0), (b, -g, .75)] if m.q == 1 else [(a, 0, 0), (b, 0, 0)]; rw = rows if m.q == 1 else 1; w = len(line); P_, N_, T_ = [], [], []
        for j in range(rw+1):
            for u, d, t in line: y0, y1 = lo(u), hi(u); P_.append(O+U*u+Up*(y0+(y1-y0)*(j/rw))+N*d); q = N+U*t; N_.append(q/np.linalg.norm(q))
        for j in range(rw):
            for e in range(w-1): p = j*w+e; T_ += [(p, p+1, p+w), (p+1, p+w+1, p+w)]
        mid = (a+b)/2; m.raw(np.array(P_), np.array(N_), T_, toned(base, O+U*mid+Up*(lo(mid)+hi(mid))/2, Up, (hi(mid)-lo(mid))/2, seed*31+i, var, 0, dirt), ao=ao)
def shingles(m, at, S, T, rows, cols, base, th=.045, seed=0, var=.13, tints=(), lap=.45, cut_=.22):
    """
    A roof of hand-cut shingles. at(s, t, h): the point s across and t down the slope, h above it.
    Rows run from the eave up; each is laid over the one below.
    """
    rr = random.Random(seed); lite = m.q < 1
    if lite: rows = max(2, round(rows*.55)); cols = max(2, round(cols*.4))
    e = T/rows
    for k in range(rows):
        tb = T-k*e; off = (k % 2)*.5; xs = [0.]
        for i in range(cols+(k % 2)): xs.append(min(S, (i+1-off+(0 if lite else rr.uniform(-.13, .13)))*S/cols))
        xs[-1] = S
        for a, b in zip(xs, xs[1:]):
            if b-a < .02: continue
            j = 0 if lite else rr.uniform(-.10, .10)*e; t1 = min(T*1.02, tb+j); t0 = max(0, tb-e*(1+lap)); w = b-a; c = min(cut_*w, .09); lift = th*(1+rr.uniform(-.15, .35)); s0, s1 = a+.004, b-.004
            foot = [(s0, t1), (s1, t1)] if lite else [(s0, t1-c*.8), (s0+c, t1), (s1-c, t1), (s1, t1-c*.8)]
            top = [at(s0, t0, .004), at(s1, t0, .004)]; low = [at(s, t, lift) for s, t in foot]; under = [at(s, t, -.012) for s, t in foot]; f = len(foot)
            n = np.cross(top[1]-top[0], low[-1]-top[1]); n /= np.linalg.norm(n); n = n*math.copysign(1, n@(at(a, t0, 1)-at(a, t0, 0))); dn = at(a, t1, 0)-at(a, t0, 0); dn /= np.linalg.norm(dn); bn = unit_(dn+n*.15)
            col = hexc(base)
            if tints and rr.random() < .45: col = mix(base, rr.choice(tints), rr.uniform(.25, .6))
            col = np.clip(col*(1+rr.uniform(-var, var)), 0, 1)
            m.raw(np.array(top+low), np.tile(n, (2+f, 1)), [(0, 1, 2+f-1)]+[(0, 2+i, 3+i) for i in range(f-1)], col)
            m.raw(np.array(low+under), np.tile(bn, (2*f, 1)), [x for i in range(f-1) for x in ((i, i+1, f+i), (i+1, f+i+1, f+i))], col*.80)
def pole(m, a, b, ra, rb, paint, seg=14, **k):
    """A bevelled round post. From far away the bevel cannot be seen, so the light version leaves it off."""
    if m.q == 1: m.cyl(a, b, ra, rb, paint, seg=seg, **k)
    else: m.tube([a, b], [ra, rb], paint, sides=10, taper=False, ao=k.get('ao', 1.0))
def unit_(v): return v/np.linalg.norm(v)
def joints(a, b, n, seed=0, j=.16):
    """n planks between a and b, not quite equal."""
    r = random.Random(seed); w = (b-a)/n; return [a]+[a+w*(i+r.uniform(-j, j)) for i in range(1, n)]+[b]
def window(m, c, U, w, h, frame_=WHITE, glass=GLASS, bar=.07, cross=True, sill=True, seed=0, depth=.05):
    """A framed window lying on a wall: c its centre, U across; it faces U x up."""
    c, U = V(*c), V(*U); N = np.cross(U, Y); at = lambda u, v, d: c+U*u+Y*v+N*d; B = np.stack([U, Y, N], 1)
    def pane(p, n):
        u = (p-c)@U/w; v = (p-c)[:, 1]/h; return mixc(mixc(glass, '#ffffff', .55*sstep(.1, .5, v)), P.waterDeep, .35*sstep(.1, -.5, v+u*.4))
    g = np.linspace(-.5, .5, m.n(3, 2)); m.sheet([[at(u*w, v*h, .012) for v in g] for u in g], pane, ao=.3)
    for v in (-1, 1): slab(m, at(0, v*h/2, depth/2), (w+bar*1.9, bar, depth*1.15), frame_, .012, B=B, back=-N, seed=seed+v, var=.03, pale=0)
    for u in (-1, 1): slab(m, at(u*w/2, 0, depth/2), (bar, h, depth), frame_, .012, B=B, back=-N, seed=seed+3+u, var=.03, pale=0, axis=1, caps=False)
    if cross: slab(m, at(0, 0, .022), (bar*.55, h, .03), frame_, 0, B=B, back=-N, var=.02, pale=0, axis=1, caps=False); slab(m, at(0, h*.04, .022), (w, bar*.55, .03), frame_, 0, B=B, back=-N, var=.02, pale=0, axis=0, caps=False)
    if sill: slab(m, at(0, -h/2-bar*.75, .06), (w+bar*3.4, bar*.8, .16), frame_, .015, B=B, back=-N, seed=seed+9, var=.03, pale=0)
def strap(m, a, b, w, N, col=IRON):
    """An iron strap hinge with a rounded, pointed end."""
    a, b, N = V(*a), V(*b), V(*N); d = unit_(b-a); L = np.linalg.norm(b-a); s = np.cross(N, d); R = np.stack([d, s, N], 1); out = [(0, -w/2), (L*.78, -w*.34), (L*.88, -w*.52), (L, 0), (L*.88, w*.52), (L*.78, w*.34), (0, w/2)]
    q = Model('t', 1); q.prism(out if m.q == 1 else [(0, -w/2), (L, 0), (0, w/2)], 0, .014, '#fff'); t = q.parts[0]; T = np.asarray(t['t']); T = T[(t['n'][T][:, :, 2] > -.5).all(1)]; m.raw(t['p']@R.T+a, t['n']@R.T, T, col, ao=.5)
def heart(s, n=18): return [(s*.0625*16*sin(t)**3, s*.0625*(13*cos(t)-5*cos(2*t)-2*cos(3*t)-cos(4*t))) for t in np.linspace(0, 2*pi, n, endpoint=False)]
def decal(m, outline, at, N, col, up=Y, lift=.004, ao=.5, thick=0.):
    """A painted shape on a board: no thickness unless asked for."""
    N = V(*N); U = np.cross(V(*up), N); U /= np.linalg.norm(U); B = np.stack([U, np.cross(N, U), N], 1); q = Model('t', 1); q.prism(outline, 0, 1, '#fff'); t = q.parts[0]; k = len(outline)
    f = t['n'][:, 2] > .5 if not thick else np.ones(len(t['n']), bool); p = t['p']*V(1, 1, thick)+V(0, 0, 0 if thick else lift); T = np.asarray(t['t']); T = T[f[T].all(1)]; used = np.unique(T); re_ = np.full(len(p), -1); re_[used] = np.arange(len(used))
    m.raw(p[used]@B.T+V(*at), t['n'][used]@B.T, re_[T], col, ao=ao)
def stone(m, c, size, seed=0, base=STONE, r=.4, moss=0.):
    """A rounded field stone, set in the ground (it has no underside)."""
    rr = random.Random(seed); col = mix(base, rr.choice([P.woodDark, P.rabbitGrey, P.path, P.scoopMetalDark]), rr.uniform(.05, .3))*rr.uniform(.9, 1.06); h = V(*size)/2; nu, nv = m.n(7, 5), m.n(3, 2)
    a, b = np.meshgrid(np.arange(nu)*2*pi/nu+rr.uniform(0, 1), np.arange(nv+1)*pi*.66/nv); pw = lambda x, e: np.sign(x)*np.abs(x)**e; d = np.stack([pw(np.sin(b), .7)*pw(np.cos(a), .7), pw(np.cos(b), .7), pw(np.sin(b), .7)*pw(np.sin(a), .7)], -1).reshape(-1, 3)
    T_ = [x for j in range(nv) for i in range(nu) for x in ((j*nu+i, j*nu+(i+1) % nu, (j+1)*nu+i), (j*nu+(i+1) % nu, (j+1)*nu+(i+1) % nu, (j+1)*nu+i))]; T_ = [t for t in T_ if not (t[0] < nu and t[1] < nu)]
    n = np.sign(d)*np.abs(d)**1.6/h; n /= np.linalg.norm(n, axis=1, keepdims=True); R = rotm(rr.uniform(-.08, .08), rr.uniform(0, .5), rr.uniform(-.08, .08)); p = d*h
    paint = col if not moss else (lambda p, n: mixc(col, P.meadowDark, moss*sstep(.45, .85, n[:, 1]+wob(p, 11, seed)*.3))); m.raw(p@R.T+V(*c), n@R.T, T_, paint)
def straw_wisps(m, pts, n, L=.16, r=.007, seed=0, cols=(P.straw, P.strawDark, mix(P.straw, '#ffffff', .45))):
    """Loose stalks sticking out of straw: pts is a list of (centre, spread)."""
    rr = random.Random(seed); flat = [V(*c)+V(*[rr.uniform(-1, 1) for _ in range(3)])*V(*s) for c, s in pts for _ in range(max(1, m.n(n, n//3)))]
    for c in flat:
        d = unit_(V(rr.uniform(-1, 1), rr.uniform(.1, .9), rr.uniform(-1, 1))); e = c+d*L*rr.uniform(.6, 1.2); s = unit_(np.cross(d, V(.3, .2, 1)))*r*2; t = np.cross(d, s); col = rr.choice(cols)
        m.raw(np.array([c-s, c+s*.4+t, c+s, e]), np.array([unit_(-s+d*.2), unit_(t), unit_(s), d]), [(0, 1, 3), (1, 2, 3), (0, 2, 3)], col, ao=.4)
def bale(m, c, yaw=0., s=(.92, .46, .56), seed=0):
    """A hay bale: plump, tied twice, whiskery."""
    R = rotm(0, yaw, 0); c = V(*c); slab(m, c, s, P.straw, .07, B=R, long=2, wobble=.012, seed=seed, var=.05, pale=.35)
    for x in ((-.24, .24) if m.q == 1 else ()):
        a, b = s[1]/2+.004, s[2]/2+.004; q = [R@V(x*s[0]/.92, v, u)+c for v, u in [(-a, b*.96), (a*.75, b*1.05), (a*1.05, b*.75), (a*1.05, -b*.75), (a*.75, -b*1.05), (-a, -b*.96)]]; m.tube(q, .013, P.twine, sides=3, taper=False, caps=False)
    straw_wisps(m, [(c+R@V(sx*s[0]*.46, 0, 0), (.04, s[1]*.4, s[2]*.4)) for sx in (-1, 1)]+[(c+V(0, s[1]*.45, 0), (s[0]*.35, .02, s[2]*.3))], 5, .12, seed=seed)

# ---- growing and painted things ---------------------------------------------
def skinned(m, p, t, paint, up=None, **k):
    """Raw points and triangles with smooth normals worked out from the faces."""
    p = np.asarray(p, float); t = np.asarray(t, int); fn = np.cross(p[t[:, 1]]-p[t[:, 0]], p[t[:, 2]]-p[t[:, 0]])
    if up is not None: fn *= np.where(fn@V(*up) < 0, -1, 1)[:, None]
    n = np.zeros_like(p); [np.add.at(n, t[:, i], fn) for i in range(3)]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); m.raw(p, n, t, paint, **k)
def disc(m, c, rings, seg, paint, rough=0., seed=0, **k):
    """A round patch of ground or water from rings [(radius, height), ...] outwards, its edge a little uneven."""
    o = random.Random(seed).uniform(0, 6); w = lambda a: 1+rough*(sin(a*3+o)*.5+sin(a*5+o*2)*.3+sin(a*8+o*3)*.2); A = np.linspace(0, 2*pi, seg, endpoint=False)
    p = [(0, rings[0][1], 0)]+[(r*w(a)*cos(a), y, r*w(a)*sin(a)) for r, y in rings for a in A]; t = [(0, 1+j, 1+(j+1) % seg) for j in range(seg)]
    for i in range(len(rings)-1):
        for j in range(seg): a, b = 1+i*seg+j, 1+i*seg+(j+1) % seg; t += [(a, b, a+seg), (b, b+seg, a+seg)]
    skinned(m, np.array(p)+V(*c), t, paint, up=Y, **k)
def ribbon(m, path, w, at, N, col, up=Y, lift=.006, **k):
    """A painted stroke of even width on a board: path in the board's own (x, y)."""
    N = V(*N); U = unit_(np.cross(V(*up), N)); B = np.stack([U, np.cross(N, U), N], 1); P_ = []; n = len(path)
    for i, (x, y) in enumerate(path):
        a, b = path[max(i-1, 0)], path[min(i+1, n-1)]; d = unit_(V(b[0]-a[0], b[1]-a[1], 0)); s = V(-d[1], d[0], 0)*w/2; P_ += [V(x, y, lift)-s, V(x, y, lift)+s]
    m.raw(np.array(P_)@B.T+V(*at), np.tile(N, (2*n, 1)), [q for i in range(n-1) for q in ((2*i, 2*i+1, 2*i+2), (2*i+1, 2*i+3, 2*i+2))], col, ao=k.pop('ao', .4), **k)
def bloom(m, c, N, r, petal, heart_=P.uiStar, n=5, two=False, seed=0):
    """An open flower facing N."""
    c, N = V(*c), unit_(V(*N)); U = unit_(np.cross(N, V(.3, .2, 1))); W = np.cross(N, U); o = random.Random(seed).uniform(0, 6); k = n*3; turn = lambda i: o+2*pi*(i//3+(0, .22, .78)[i % 3])/n; rim = [c+(U*cos(turn(i))+W*sin(turn(i)))*r*(.66 if i % 3 == 0 else 1)+N*r*(.06 if i % 3 == 0 else .26) for i in range(k)]
    P_ = np.array([c]+rim); T_ = [(0, 1+i, 1+(i+1) % k) for i in range(k)]; pa = lambda p, n_: mixc(mix(petal, heart_, .25), sh(petal, 1.18), np.clip(np.linalg.norm(p-c, axis=1)/r, 0, 1)); m.raw(P_, np.tile(N, (k+1, 1)), T_, pa, ao=.3)
    if two: m.raw(P_-N*.002, np.tile(-N, (k+1, 1)), T_, sh(petal, .9), ao=.3)
    h5 = [c+(U*cos(2*pi*i/5)+W*sin(2*pi*i/5))*r*.30+N*r*.10 for i in range(5)]; m.raw(np.array([c+N*r*.34]+h5), np.array([N]+[unit_(q-c) for q in h5]), [(0, 1+i, 1+(i+1) % 5) for i in range(5)], heart_, ao=0)
LEAF, LEAF2 = P.meadowDark, mix(P.meadowDark, P.meadow, .6)
PETALS = [P.chickenComb, P.uiStar, mix(P.chickenComb, '#ffffff', .55), P.enamel, mix(P.carrot, P.uiStar, .4)]
def clump(m, c, r, col=LEAF, seed=0, nu=8, nv=5):
    """A leafy cushion, knobbly as clipped box."""
    c, rr = V(*c), V(*(r if hasattr(r, '__len__') else (r, r, r))); m.ball(c, rr, lambda p, n: mixc(hexc(col)*.80, mix(col, P.meadow, .75), np.clip(n[:, 1]*.45+.35+lump(p)*.5, 0, 1)), nu, nv, ao=.6)
    lump = lambda p: np.sin(((p-c)/rr)@V(5.1, 2.3, 1.7)+seed)*np.sin(((p-c)/rr)@V(-1.9, 3.1, 5.3)+seed*2); q = m.parts[-1]; q['p'] = c+(q['p']-c)*(1+.13*lump(q['p']))[:, None]
def flower_box(m, c, U, w, seed=0, n=6, box_=WHITE):
    """A window box brimming with flowers. It hangs on a wall facing U x up."""
    c, U = V(*c), V(*U); N = np.cross(U, Y); B = np.stack([U, Y, N], 1); rr = random.Random(seed); slab(m, c, (w, .15, .17), box_, .02, B=B, back=-N, var=.03, pale=0)
    k = m.n(4, 3)
    for i in range(k): clump(m, c+U*((i+.5)/k-.5)*w*.96+Y*.10+N*rr.uniform(-.01, .02), (w/k*.66, .085, .10), LEAF2 if i % 2 else LEAF, seed+i, 7, 4)
    for i in range(m.n(n, max(2, n//2))): bloom(m, c+U*((i+.5)/m.n(n, max(2, n//2))-.5)*w*.94+Y*rr.uniform(.155, .20)+N*rr.uniform(.0, .10), N*.75+Y+U*rr.uniform(-.4, .4), rr.uniform(.052, .066), PETALS[(i+seed) % len(PETALS)], seed=i)
def gable_roof(m, S, half, ridge, eave, base, rows, cols, at=(0, 0, 0), along=Z, sag=.04, th=.035, seed=0, tints=(), under=DARK, trim=WHITE, trim_w=.11, kick=.04):
    """Two shingled slopes over a ridge running along `along`; S long, reaching `half` either side."""
    A = V(*along); C = np.cross(Y, A); at = V(*at); L = math.hypot(half, ridge-eave); dip = lambda s: sag*(1-(2*s/S-1)**2)
    for sd in (-1, 1):
        n = unit_(C*sd*(ridge-eave)+Y*half); f = lambda s, t, h, sd=sd, n=n: at+A*(s-S/2)+C*sd*half*t/L+Y*(ridge-(ridge-eave)*t/L-dip(s)+kick*(t/L)**3)+n*h
        m.sheet([[f(s, t, m.n(-.03, -.055)) for t in (0, L*.98)] for s in np.linspace(.02, S-.02, 3)], under, .045); shingles(m, f, S, L, rows, cols, base, th, seed=seed+sd, tints=tints)
        for e in (-1, 1): a, b = f(S/2+e*(S/2+.012), L*1.01, -.02), f(S/2+e*(S/2+.012), 0, .0); spar(m, a, b, trim_w*.45, trim_w, trim, up=n, var=.02, pale=0, caps=-1, r=.012, ao=.6)
        zs = np.linspace(-.015, S+.015, m.n(3, 2))
        for i, (a, b) in enumerate(zip(zs, zs[1:])): spar(m, f(a, .045, .045), f(b, .045, .045), .13, .035, mix(base, sh(P.woodDark, .45), .18), up=n, r=.01, var=.03, caps=(-1 if i == 0 else 1) if m.q == 1 else True)

# ---- the barn ----------------------------------------------------------------
def barn(m):
    """Big, red and friendly: a curved gambrel roof, hay spilling from the loft, a cockerel on top."""
    W, D = 3.0, 2.3; EX, EY, KX, KY, RY = 3.42, 2.12, 2.32, 3.50, 4.28; OZ = 2.72; RED = P.barnRed; ROOF = mix(P.woodDark, P.rabbitGrey, .42); m.ao_reach = .5
    sag = lambda z: .10*(1-(z/OZ)**2)
    def low(side):
        L = math.hypot(EX-KX, KY-EY); n = unit_(V(side*(KY-EY), EX-KX, 0))
        return lambda s, t, h: V(side*(KX+(EX-KX)*t/L+.10*(t/L)**4), KY-(KY-EY)*t/L+.07*(t/L)**4-sag(s-OZ), s-OZ)+n*h
    def high(side):
        L = math.hypot(KX, RY-KY); n = unit_(V(side*(RY-KY), KX, 0))
        return lambda s, t, h: V(side*KX*t/L*1.02, RY-(RY-KY)*t/L*1.02-sag(s-OZ), s-OZ)+n*h
    tints = [P.woodDark, mix(P.rabbitGrey, P.path, .5), mix(P.woodDark, sh(P.woodDark, .55), .5)]
    for side in (-1, 1):
        for k, (f, L, rows) in enumerate(((low(side), math.hypot(EX-KX, KY-EY), 4), (high(side), math.hypot(KX, RY-KY), 4))):
            g = [[f(s, t, m.n(-.05, -.12)) for t in np.linspace(0, L*.97, 3-k)] for s in np.linspace(.03, 2*OZ-.03, 3)]; m.sheet(g, DARK, .07)
            shingles(m, f, 2*OZ, L, rows, m.n(6, 5), ROOF, .055, seed=k+side+3, tints=tints)
    roofy = lambda x: (KY+(RY-KY)*(1-abs(x)/KX) if abs(x) < KX else EY+(KY-EY)*(EX-abs(x))/(EX-KX))-.07
    for s in (-1, 1):   # ridge boards, dipping with the roof
        zs = np.linspace(-OZ-.02, OZ+.02, m.n(4, 2))
        for i, (z0, z1) in enumerate(zip(zs, zs[1:])): spar(m, (s*.10, RY+.035-sag(z0), z0), (s*.10, RY+.035-sag(z1), z1), .25, .055, mix(ROOF, P.woodDark, .4), up=unit_(V(s*.42, 1, 0)), r=0, seed=i*2+s, var=.06, caps=i != 1)
    # walls
    fl = lambda u: .10
    wall(m, (0, 0, D), X, Y, joints(-W, W, 13, 2), fl, roofy, RED, seed=1); wall(m, (0, 0, -D), -X, Y, joints(-W, W, 8, 3), fl, roofy, RED, rows=1, seed=2)
    for s in (-1, 1): wall(m, (s*W, 0, 0), (0, 0, -s), Y, joints(-D, D, 7, 4+s), fl, lambda u: roofy(W), RED, seed=4+s)
    # stones it stands on
    rr = random.Random(5)
    for s in (-1, 1):
        for i, z in enumerate(np.linspace(-D+.4, D-.35, 3)): stone(m, (s*(W+.01), .10, z), (.30, .30+rr.uniform(-.03, .06), 1.45), i+s*9)
        for i, x in enumerate(np.linspace(1.75, W-.2, 2)): stone(m, (s*x, .10, D+.02), (.98, .30+rr.uniform(-.03, .05), .28), 30+i+s*9)
    # white trim
    for s in (-1, 1):
        for z in (-1, 1): slab(m, (s*(W-.05), 1.24, z*(D+.02)), (.20, 2.1, .07), WHITE, .018 if z > 0 else 0, var=.03, pale=0, dirt=.12, ao=.5)
        slab(m, (s*(W+.02), 1.24, D-.06), (.07, 2.1, .18), WHITE, .018, var=.03, pale=0, dirt=.12, ao=.5)
        for z in (-1, 1):
            zz = z*(OZ+.015); edge = .02 if z > 0 else 0   # the back faces the hills: plain boards do
            spar(m, (s*(EX+.06), EY-.03, zz), (s*KX, KY-.02, zz), .06, .20, WHITE, r=edge, up=V(s*.6, .8, 0), var=.02, pale=0, seed=1, caps=-1); spar(m, (s*(KX+.03), KY-.01, zz), (0, RY+.0, zz), .06, .20, WHITE, r=edge, up=V(s*.3, .95, 0), var=.02, pale=0, seed=2, caps=-1)
    slab(m, (0, 2.42, D+.03), (W*2-.1, .13, .07), WHITE, .018, long=2, var=.02, pale=0, ao=.6, back=-Z)
    # double doors
    dh = 2.02; dw = 1.16; DOOR = mix(P.woodLight, P.straw, .25)
    for s in (-1, 1):
        edges = joints(.04, dw, 5, 11+s, .08) if s > 0 else [-x for x in joints(.04, dw, 5, 11+s, .08)][::-1]
        wall(m, (0, 0, D+.085), X, Y, edges, lambda u: .12, lambda u: dh, DOOR, .02, 2, seed=20+s, var=.08, dirt=.25)
        x0, x1 = s*.10, s*(dw-.07); z = D+.115
        for x in (x0, x1): slab(m, (x, (dh+.12)/2, z), (.14, dh-.12, .06), WHITE, back=-Z, r=.018, var=.02, pale=0, dirt=.12, ao=.5)
        for y in (.20, 1.08, dh-.08): slab(m, ((x0+x1)/2, y, z), (dw-.30, .13, .055), WHITE, .018, back=-Z, var=.02, pale=0, dirt=.12, ao=.5)
        for y0, y1 in ((.26, 1.02), (1.14, dh-.14)): a, b = (x0+s*.05, y0), (x1-s*.05, y1); a, b = ((a[0], a[1]), (b[0], b[1])) if y0 < 1 else ((a[0], b[1]), (b[0], a[1])); spar(m, (*a, z-.004), (*b, z-.004), .11, .045, WHITE, up=Z, r=.015, var=.02, pale=0, ao=.3, back=-Z)
        for y in (.46, 1.72): strap(m, (s*(dw+.03), y, z+.034), (s*.46, y, z+.034), .12, Z)
        m.tube([(s*.10, .92, z+.03), (s*.10, .94, z+.09), (s*.10, 1.16, z+.09), (s*.10, 1.18, z+.03)], .018, BRASS, sides=5, taper=False)
        slab(m, (s*(dw+.12), 1.12, D+.05), (.17, 2.14, .12), WHITE, .02, back=-Z, var=.02, pale=0, dirt=.12, ao=.5)
    slab(m, (0, 2.17, D+.06), (2.78, .20, .15), WHITE, .025, long=2, var=.02, pale=0, ao=.6, back=-Z); slab(m, (0, .05, D+.28), (2.5, .10, .55), STONE, .03, seed=3)
    # hay loft: an open hatch with hay bulging out, and the beam that lifts it
    ly, lh, lw = 2.62, .86, .96; arch = [(-lw/2, 0), (lw/2, 0), (lw/2, lh*.72)]+[(lw/2*cos(t), lh*.72+lh*.28*sin(t)) for t in np.linspace(.35, pi-.35, 7)]+[(-lw/2, lh*.72)]
    m.prism(arch, D+.02, D+.035, mix(DARK, sh(P.woodDark, .2), .4), at=(0, ly, 0))
    hay = un([ell((-.22, ly+.16, D+.0), (.30, .28, .20)), ell((.20, ly+.12, D+.02), (.34, .24, .22)), ell((.02, ly+.30, D-.02), (.26, .24, .15)), ell((.08, ly-.02, D+.12), (.26, .16, .14))], .09)
    m.sdf(lambda p: hay(p)+wob(p, 38)*.010, (-.6, ly-.25, D-.25), (.62, ly+.62, D+.34), .03, 260, lambda p, n: mixc(mixc(P.strawDark, P.straw, sstep(-.5, .6, wob(p, 30, 1)+n[:, 1]*.5)), mix(P.straw, '#ffffff', .5), .5*sstep(.4, .9, n[:, 1])))
    straw_wisps(m, [((0, ly+.12, D+.16), (.42, .22, .07)), ((.08, ly-.06, D+.2), (.26, .06, .05))], 10, .19, .009, 3)
    for s in (-1, 1): slab(m, (s*(lw/2+.05), ly+lh*.36, D+.06), (.12, lh*.80, .09), WHITE, .018, back=-Z, var=.02, pale=0)
    bend(m, [((lw/2+.05)*cos(t), ly+lh*.72+lh*.33*sin(t), D+.06) for t in np.linspace(pi, 0, m.n(8, 5))], .12, .11, WHITE, r=.018, caps=False, back=-Z, ao=.6)
    slab(m, (0, ly-.06, D+.10), (lw+.36, .10, .20), WHITE, .02, back=-Z, var=.02, pale=0)
    for s in (-1, 1):   # shutters folded back, each with a heart
        cx = s*(lw/2+.42); wall(m, (cx, 0, D+.05), X, Y, joints(-.27, .27, 3, 7+s), lambda u: ly+.0, lambda u: ly+.74, DOOR, .015, 1, seed=40+s, dirt=0)
        for y in (.10, .64): slab(m, (cx, ly+y, D+.07), (.56, .10, .04), WHITE, .012, back=-Z, var=.02, pale=0)
        decal(m, heart(.115, m.n(16, 8)), (cx, ly+.38, D+.062), Z, RED, thick=.012)
    spar(m, (0, 3.80, D-.1), (0, 3.80, D+.92), .15, .17, OLDWOOD, r=.025, seed=4); spar(m, (0, 3.52, D+.02), (0, 3.74, D+.40), .10, .10, OLDWOOD, seed=5)
    if m.q == 1:   # the hoist: too fine to see from far away
        wheel = V(0, 3.60, D+.78); m.lathe([(0, -.035), (.10, -.035), (.125, -.03), (.10, 0), (.125, .03), (.10, .035), (0, .035)], mix(P.woodLight, P.woodDark, .3), c=wheel, seg=8, rot=(0, 0, pi/2)); pole(m, wheel-X*.065, wheel+X*.065, .022, .022, IRON, seg=6); 
        for s in (-1, 1): spar(m, wheel+V(s*.055, -.03, 0), wheel+V(s*.055, .14, 0), .016, .05, IRON, up=Z, r=.004, var=0)
        rp = [wheel+V(0, .02, -.105), wheel+V(0, -.35, -.10), V(.02, 2.95, D+.68), V(0, 2.62, D+.70)]; m.tube(bez(rp, 5), .020, P.twine, sides=4, taper=False); hk = V(0, 2.60, D+.70); m.tube([hk+V(0, .02, 0), hk+V(0, -.06, 0), hk+V(.05, -.12, 0), hk+V(.03, -.18, 0), hk+V(-.04, -.17, 0), hk+V(-.055, -.12, 0)], .018, IRON, sides=4, taper=False)
    # lamp over the door
    lp = V(1.72, 2.02, D); m.tube([lp+V(0, -.1, .02), lp+V(0, .06, .06), lp+V(0, .15, .18), lp+V(0, .10, .29), lp+V(0, .02, .31)], .020, IRON, sides=5, taper=False); m.lathe([(.16, -.14), (.145, -.10), (.06, -.01), (.03, .04), (0, .05)][::1], mix(P.enamelTrim, P.uiInk, .2), c=lp+V(0, -.02, .31), seg=8)
    if m.q == 1: m.ball(lp+V(0, -.14, .31), (.075, .085, .075), mix(P.uiStar, '#ffffff', .55), 8, 4, ao=0)
    # side windows
    for s in (-1, 1):
        for z in (-1.05, .95): window(m, (s*(W+.01), 1.38, z), (0, 0, -s), .74, .74, seed=int(z*3))
    # cupola and its cockerel
    cb, cs = RY-.16, .27
    slab(m, (0, cb+.2, 0), (cs*2, .42, cs*2), WHITE, .02, axis=1, caps=False, var=.02, pale=0)
    for s in (-1, 1): decal(m, oval(.10, .11, m.n(12, 6)), (0, cb+.27, s*(cs+.004)), (0, 0, s), DARK); decal(m, oval(.10, .11, m.n(12, 6)), (s*(cs+.004), cb+.27, 0), (s, 0, 0), DARK)
    m.lathe([(0, .38), (.46, .38), (.47, .41), (.28, .52), (.10, .68), (0, .73)], lambda p, n: mixc(P.barnRoof, P.barnRed, .3*sstep(.4, .8, n[:, 1])), c=(0, cb, 0), seg=8, smooth=.5)
    vy = cb+.72; pole(m, (0, vy-.04, 0), (0, vy+.20, 0), .014, .012, BRASS, seg=6)
    if m.q == 1: m.ball((0, vy+.02, 0), .04, BRASS, 8, 6)
    hen = [(-.24, .30), (-.28, .20), (-.22, .10), (-.12, .04), (0, .0), (.10, .03), (.16, .12), (.17, .20), (.23, .21), (.175, .25), (.17, .29), (.13, .33), (.09, .29), (.06, .20), (0, .155), (-.07, .17), (-.11, .26), (-.17, .34)]
    vr = (0, .5, 0); m.prism(hen, -.012, .012, BRASS, rot=vr, at=(0, vy+.14, 0), ao=0); R = rotm(*vr); m.tube([R@V(-.30, vy+.12, 0), R@V(.30, vy+.12, 0)], .010, BRASS, sides=4, taper=False); m.prism([(.28, -.05), (.38, 0), (.28, .05)], -.01, .01, BRASS, rot=vr, at=(0, vy+.12, 0), ao=0)
    # bales by the corner, a churn by the door
    bale(m, (-3.42, .24, 1.62), .25, seed=1); bale(m, (-3.40, .24, .86), -.12, seed=2); bale(m, (-3.40, .69, 1.26), .75, seed=3)
    m.lathe([(0, 0), (.17, 0), (.185, .03), (.185, .34), (.17, .40), (.10, .48), (.10, .54), (.125, .56), (.125, .60), (0, .61)], lambda p, n: mixc(P.scoopMetal, '#ffffff', .35*sstep(.2, .7, p[:, 1])), c=(2.16, 0, D+.34), seg=8)

# ---- fences --------------------------------------------------------------------
# A fence is made by the game (models/fences.ts): these are its parts, each in
# four colourings so that a long run is never a row of copies.
FOUR = ['a', 'b', 'c', 'd']
def four(base, spread=.10, warm=.05, dirt=.0, top=None):
    def one(i):
        b = np.clip(hexc(base)*(1+spread*(i-1.5)/1.5)*V(1+warm*((i % 2)-.5), 1, 1-warm*((i % 2)-.5)), 0, 1)
        def g(p, n):
            c = np.tile(b, (len(p), 1))*(1+.05*np.sin(p[:, 0]*9+p[:, 1]*6+i*2))[:, None]
            if dirt: c = mixc(c, P.soil, dirt*sstep(.26, 0, p[:, 1]))
            return np.clip(mixc(c, mix(b, '#ffffff', .4), top*np.clip(n[:, 1], 0, 1)) if top else c, 0, 1)
        return g
    return [one(i) for i in range(4)]
def fslab(m, c, size, paints, r=.02, **k): slab(m, c, size, paints[0], r, **k); m.parts[-1]['paint'] = paints
PAINTED = mix(P.chickenWhite, P.enamel, .5)

def fencePost(m):
    """Post and rail: a stout square post with a cap to shed the rain, rails pegged through."""
    m.coats = FOUR; fslab(m, (0, .47, 0), (.15, .94, .15), four(P.woodDark, .12, dirt=.35), .03, taper=.93, caps=False); fslab(m, (0, .965, 0), (.185, .085, .185), four(P.woodDark, .12, top=.6), .035, axis=1)
    if m.q == 1:
        for y in (.44, .80):
            for s in (-1, 1): m.ball((0, y, s*.073), (.020, .020, .012), four(P.woodLight), 5, 3, ao=0)
def fenceRail(m):
    """One metre of rail along x. The game stretches it from post to post."""
    m.ground = False; m.coats = FOUR; fslab(m, (.5, 0, 0), (1, .125, .066), four(P.woodLight, .09, top=.25), .024, long=2, axis=0, wobble=.008, caps=False)
def picketPost(m):
    """Painted white, with a red ball on top (a white one by the coop would look like an egg)."""
    m.coats = FOUR; w = four(PAINTED, .03, .02, dirt=.12); fslab(m, (0, .38, 0), (.125, .76, .125), w, .02, caps=False, ao=.45); fslab(m, (0, .785, 0), (.175, .05, .175), w, .018, axis=1); m.ball((0, .855, 0), (.062, .062, .062), four(P.barnRed, .04, .02), 8, 6)
def picketRail(m):
    m.ground = False; m.coats = FOUR; fslab(m, (.5, 0, 0), (1, .075, .045), four(mix(PAINTED, P.path, .12), .03, .02), .014, axis=0, caps=False)
def picket(m):
    """A rounded pale, one unit tall: the game sets each one's height."""
    m.coats = FOUR; w = .052; head = [(w, .90), (w*.62, .965), (0, 1), (-w*.62, .965), (-w, .90)] if m.q == 1 else [(w, .92), (0, 1), (-w, .92)]; out = [(-w, 0), (w, 0)]+head
    m.prism(out, -.014, .014, four(PAINTED, .035, .03, dirt=.15), ao=.5); q = m.parts[-1]; t = np.asarray(q['t']); q['t'] = t[~(q['n'][t][:, :, 1] < -.9).all(1)]
def wirePost(m):
    """A rabbit-run stake: a round larch pole with a sawn top."""
    m.coats = FOUR; m.lathe([(.062, 0), (.054, .30), (.050, .70), (.038, .735), (0, .742)], four(mix(P.woodDark, P.woodLight, .3), .12, dirt=.35, top=.7), seg=9)
def wireRail(m):
    m.ground = False; m.coats = FOUR; fslab(m, (.5, 0, 0), (1, .055, .055), four(P.woodLight, .09, top=.2), .02, axis=0, caps=False, long=2, wobble=.006)
def wirePanel(m):
    """One bay of rabbit wire, a unit wide: crossed strands, thick enough to read from across the farm."""
    m.ground = False; h0, h1 = .03, .60; k = m.n(8, 4); col = mix(P.scoopMetalDark, P.scoopMetal, .5); ht = h1-h0; r = .0075 if m.q == 1 else .011
    for s in (-1, 1):
        for i in range(-k//2, k):
            x0, x1 = i/k, i/k+.5; a, b = max(x0, 0), min(x1, 1)
            if b-a < .01: continue
            y = lambda x: h0+ht*((x-x0)/.5 if s > 0 else 1-(x-x0)/.5); p, q = V(a, y(a), 0), V(b, y(b), 0); d = unit_((q-p)*V(1.6, 1, 0)); n = V(-d[1]/1.6, d[0], 0)*r; f = V(0, 0, r)
            m.raw(np.array([p-n, p+f, p+n, q-n, q+f, q+n]), np.array([-n/r, Z, n/r]*2), [(0, 1, 3), (1, 4, 3), (1, 2, 4), (2, 5, 4)], col, ao=0); m.raw(np.array([p-n, p+n, q-n, q+n]), np.tile(-Z, (4, 1)), [(0, 1, 2), (1, 3, 2)], col, ao=0)
    for y in (h0, (h0+h1)/2) if m.q == 1 else (h0,): m.tube([(0, y, 0), (1, y, 0)], r*1.1, col, sides=6 if m.q < 1 else 3, taper=False, caps=False, ao=0)

def penGate(m):
    """The way in: a red five-bar gate with a swept top and a brass horseshoe to pull."""
    w, h = 1.8, 1.05; x0, x1 = .13, w-.13; RED = P.barnRed; m.ao_reach = .2; curve = lambda t: h-.10+.17*(1-t)**2.2
    slab(m, (x0, (h+.16)/2, 0), (.11, h+.16, .10), RED, .022, var=.04, dirt=.2, pale=.1); slab(m, (x1, h/2, 0), (.10, h, .09), RED, .022, var=.04, dirt=.2); m.ball((x0, h+.19, 0), (.062, .055, .062), BRASS, 10, 6)   # brass, not white: a white knob by the coop would look like an egg
    for i in range(4): y = .14+i*.205; slab(m, (w/2, y, 0), (x1-x0, .085, .045), RED, .016, long=2, seed=i, var=.09, pale=0, caps=False, wobble=.004)
    bend(m, [(x0+(x1-x0)*t, curve(t), 0) for t in np.linspace(0, 1, 6)], .055, .10, mix(RED, '#ffffff', .06), r=.018, caps=False)
    spar(m, (x0+.03, .16, .032), (x1-.03, h-.10, .032), .038, .085, mix(RED, P.barnRoof, .2), up=V(-.6, .8, 0), r=.014, var=.02, long=2)
    for s in (-1, 1):
        for y in (.345, .755): strap(m, (x0-.10, y, s*.051), (x0+.34, y, s*.024), .055, (0, 0, s))   # along the second and fourth rails
    for s in (-1, 1): m.tube([(x1-.02+.068*sin(t), .66-.085*cos(t)*-1, s*.066) for t in np.linspace(-2.5, 2.5, m.n(10, 6))], .017, BRASS, sides=5, taper=False)
    slab(m, (x1+.035, .50, 0), (.17, .05, .045), IRON, .012, var=0, pale=0)

# ---- the office ----------------------------------------------------------------
CEDAR = mix(P.woodDark, P.rabbitGrey, .42); CEDARS = [P.woodDark, mix(P.rabbitGrey, P.path, .5), mix(P.woodDark, sh(P.woodDark, .55), .5)]
CREAM = mix(P.goatCream, P.enamel, .45); REDROOF = mix(P.barnRoof, P.barnRed, .22); REDS = [P.barnRed, mix(P.barnRoof, P.woodDark, .5), mix(P.barnRoof, sh(P.barnRoof, .5), .5)]
def board_with_notes(m, c, U, seed=0):
    """A little roofed noticeboard with pinned papers: pictures only, no words."""
    c, U = V(*c), V(*U); N = np.cross(U, Y); B = np.stack([U, Y, N], 1); q = lambda u, v, d: c+U*u+Y*v+N*d
    slab(m, q(0, 0, .03), (.74, .52, .06), P.woodLight, .015, B=B, back=-N, axis=0, var=.02); slab(m, q(0, .30, .07), (.88, .05, .20), REDROOF, .015, B=B@rotm(.35, 0, 0), var=.02, pale=0)
    for s in (-1, 1): slab(m, q(s*.37, 0, .045), (.06, .56, .07), P.woodDark, .012, B=B, back=-N, axis=1)
    for u, v, w, h, r, col in ((-.22, .04, .18, .24, .06, P.enamel), (.02, -.06, .17, .20, -.08, mix(P.water, '#ffffff', .6)), (.23, .05, .16, .22, .05, mix(P.straw, '#ffffff', .5))):
        o = [(x*w/2*cos(r)-y*h/2*sin(r), x*w/2*sin(r)+y*h/2*cos(r)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; decal(m, o, q(u, v, .066), N, col, ao=.2); m.ball(q(u, v+h*.40, .072), .014, P.barnRed, 5, 3, ao=0)
    decal(m, heart(.05, 10), q(-.22, .02, .070), N, P.barnRed, ao=0); decal(m, oval(.05, .035, 9), q(.02, -.06, .070), N, P.enamelTrim, ao=0); decal(m, oval(.045, .045, 8), q(.23, .03, .070), N, P.uiStar, ao=0)
def office(m):
    """Where the keeper does the sums: cream boards, a warm red roof, a smoking-chimney sort of place."""
    W, D, EY, RY = 1.42, 1.22, 1.86, 2.66; m.ao_reach = .4; BLUE = P.bowlEnamelDark
    gable_roof(m, 3.50, 1.58, RY+.06, EY-.10, REDROOF, 6, 8, along=X, sag=.06, th=.045, seed=4, tints=REDS, trim_w=.15, kick=.07)
    ys = list(np.linspace(.14, EY-.06, 9)); gy = ys+list(np.linspace(EY-.06, RY-.08, 5))[1:]; hz = lambda y: D if y <= EY-.05 else max(.02, D*(RY+.02-y)/(RY+.02-EY+.05))
    wall(m, (0, 0, D), Y, -X, ys, lambda u: -W, lambda u: W, CREAM, .018, 2, 1, .03, .2); wall(m, (0, 0, -D), Y, X, ys, lambda u: -W, lambda u: W, CREAM, .018, 2, 2, .03, .2)
    for s in (-1, 1): wall(m, (s*W, 0, 0), Y, (0, 0, s), gy, lambda u: -hz(u), hz, CREAM, .018, 2, 3+s, .03, .2)
    for sx in (-1, 1):
        for sz in (-1, 1): slab(m, (sx*W, .98, sz*D), (.15, 1.74, .15), WHITE, .02, var=.02, pale=0, caps=False, ao=.6, dirt=.1); stone(m, (sx*(W-.06), .06, sz*(D-.04)), (.44, .24, .40), 3+sx+sz*2)
    for s in (-1, 1): slab(m, (0, .08, s*(D-.02)), (W*2-.2, .16, .12), STONE, .03, caps=False); slab(m, (s*(W-.02), .08, 0), (.12, .16, D*2-.2), STONE, .03, caps=False)
    # front: a blue door, the hatch where feed is ordered, a lamp
    wall(m, (-.62, 0, D+.05), X, Y, joints(-.36, .36, 4, 3), lambda u: .14, lambda u: 1.56, BLUE, .014, 1, 9, .05, .1)
    for s in (-1, 1): slab(m, (-.62+s*.42, .84, D+.05), (.12, 1.48, .13), WHITE, .018, back=-Z, var=.02, pale=0, ao=.6)
    slab(m, (-.62, 1.61, D+.07), (1.10, .13, .17), WHITE, .022, back=-Z, var=.02, pale=0, ao=.6); decal(m, heart(.10, m.n(14, 8)), (-.62, 1.28, D+.055), Z, WHITE, thick=.01); m.ball((-.34, .82, D+.09), .035, BRASS, 7, 5)
    slab(m, (-.62, .05, D+.26), (1.0, .10, .46), STONE, .03); window(m, (.68, 1.32, D), X, .74, .62, seed=2, sill=False); slab(m, (.68, .95, D+.18), (1.08, .07, .40), P.woodLight, .02); [spar(m, (.68+s*.42, .70, D+.01), (.68+s*.42, .92, D+.28), .05, .05, P.woodDark) for s in (-1, 1)]
    flower_box(m, (.68, .60, D+.09), X, .80, 3, 5, P.woodDark)
    # back (the side we mostly see): shutters, a full window box, the noticeboard, a rose by the corner
    window(m, (.56, 1.28, -D), -X, .78, .66, seed=5)
    for s in (-1, 1): wall(m, (.56+s*.64, 0, -D-.04), -X, Y, joints(-.17, .17, 2, 5), lambda u: .93, lambda u: 1.64, BLUE, .012, 1, 12+s, .04, 0); decal(m, heart(.062, 10), (.56+s*.64, 1.30, -D-.044), -Z, WHITE, thick=.008)
    flower_box(m, (.56, .80, -D-.12), -X, .92, 1, 7, P.woodDark); board_with_notes(m, (-.74, 1.16, -D), -X)
    rr = random.Random(6)   # a climbing rose
    m.tube(bez([(-1.40, .0, -D-.12), (-1.52, .7, -D-.16), (-1.36, 1.3, -D-.12), (-1.05, 1.66, -D-.14), (-.45, 1.74, -D-.12)], m.n(9, 5)), .022, P.woodDark, sides=4, taper=False)
    for i, (x, y) in enumerate(((-1.46, .25), (-1.50, .72), (-1.42, 1.16), (-1.14, 1.56), (-.66, 1.70))): clump(m, (x, y, -D-.13), (.18, .14, .10), LEAF2 if i % 2 else LEAF, i, 7, 4); [bloom(m, (x+rr.uniform(-.11, .11), y+rr.uniform(-.06, .10), -D-.24), (rr.uniform(-.4, .4), .4, -1), .058, mix(P.chickenComb, '#ffffff', .35+.2*(j % 2)), seed=j) for j in range(m.n(2, 1))]
    # side windows, chimney
    for s in (-1, 1): window(m, (s*W, 1.30, 0), (0, 0, -s), .62, .60, seed=8+s)
    slab(m, (.92, 2.62, .34), (.40, .78, .36), mix(STONE, P.barnRoof, .28), .03, axis=1, caps=1, taper=.94); slab(m, (.92, 3.0, .34), (.50, .08, .46), STONE, .025); m.lathe([(.11, 0), (.10, .10), (.125, .13), (.10, .15), (.06, .10)], mix(P.barnRed, P.path, .35), c=(.92, 3.02, .34), seg=9)
    for i in range(m.n(5, 0)): stone(m, (.92+rr.uniform(-.1, .1), 2.45+i*.11, .34-.17), (.17, .09, .06), 50+i, mix(STONE, P.barnRoof, .2))

# ---- the way in ------------------------------------------------------------------
GOAT_SHAPE = [(-.42, 0), (-.43, .30), (-.46, .44), (-.58, .60), (-.50, .64), (-.40, .57), (-.1, .54), (.10, .58), (.20, .70), (.25, .84), (.19, .94), (.07, 1.0), (.09, 1.06), (.22, 1.03), (.31, .93), (.40, .89), (.57, .74), (.55, .66), (.46, .65), (.45, .52), (.40, .63), (.34, .58), (.31, .44), (.33, 0), (.21, 0), (.19, .27), (-.24, .27), (-.29, 0)]
HONEY = mix(P.woodLight, P.straw, .25)
def gateArch(m):
    """The farm's front door: two great posts, an arched red board with the goat on it, roses climbing up."""
    m.ao_reach = .35; RED = P.barnRed; PX = 1.72
    for s in (-1, 1):
        m.lathe([(.155, 0), (.140, .25), (.130, 1.4), (.135, 2.14)], lambda p, n: mixc(hexc(P.woodDark)*(1+.07*np.sin(np.arctan2(p[:, 2], p[:, 0]-s*PX)*5)[:, None]), P.soil, .3*sstep(.3, 0, p[:, 1])), c=(s*PX, 0, 0), seg=10); m.lathe([(0, .03), (.175, 0), (.175, .05), (.09, .12), (0, .14)][1:], WHITE, c=(s*PX, 2.12, 0), seg=10, smooth=.5); m.ball((s*PX, 2.31, 0), .075, WHITE, 9, 6)
        for i in range(m.n(6, 4)): a = 2*pi*i/m.n(6, 4)+.3; stone(m, (s*PX+.20*cos(a), .05, .20*sin(a)), (.24, .22, .22), i+s*11)
        spar(m, (s*PX, 1.72, 0), (s*(PX-.36), 2.06, 0), .09, .09, P.woodDark)
    top = lambda x: 2.12+.40*(1-(x/1.62)**2); lo = lambda x: 1.98+.10*(1-(x/1.62)**2); xs = np.linspace(-1.62, 1.62, m.n(11, 7)); L = list(xs)
    for z, N in ((.05, 1), (-.05, -1)):
        for j, (a, b) in enumerate(((0, .5), (.5, 1))):   # two boards deep
            P_ = []; [P_.extend([(x, lo(x)+(top(x)-lo(x))*a, z), (x, lo(x)+(top(x)-lo(x))*b, z)]) for x in L]; m.raw(np.array(P_), np.tile(V(0, 0, N), (len(P_), 1)), [q for i in range(len(L)-1) for q in ((2*i, 2*i+1, 2*i+2), (2*i+1, 2*i+3, 2*i+2))], sh(RED, 1.04 if j else .95), ao=.6)
    for f in (top, lo): bend(m, [(x, f(x), 0) for x in L], .15, .075, WHITE, r=.02, ao=.5)
    m.prism(oval(.30, .30, m.n(22, 12)), -.09, .09, WHITE, at=(0, 2.29, 0), ao=.4)   # one plaque, right through the board
    for z in (1, -1):
        G = [(x*.44*z, (y-.53)*.44) for x, y in GOAT_SHAPE]; decal(m, G, (0, 2.29, z*.094), (0, 0, z), P.enamelTrim, ao=0)
        for s in (-1, 1): decal(m, heart(.085, m.n(14, 8)), (s*.62, 2.20, z*.054), (0, 0, z), WHITE, ao=0); decal(m, heart(.06, m.n(12, 8)), (s*1.06, 2.14, z*.054), (0, 0, z), WHITE, ao=0)
    # wings: a rail that swoops down from the arch, with pales under it
    for s in (-1, 1):
        wt = lambda t: .74+.44*(1-t)**2; xw = lambda t: s*(PX+.12+(5.08-PX-.12)*t); n = m.n(13, 9)
        for i in range(n): t = (i+.6)/n; h = wt(t)-.02; w = .065; m.prism([(-w, .10), (w, .10), (w, h), (0, h+.075), (-w, h)], .025, .055, [toned(WHITE, V(0, 0, 0), Y, 1, i, .02, 0, .15)], at=(xw(t), 0, 0), ao=.5)
        for f, h in ((lambda t: wt(t)-.11, .085), (lambda t: .28, .085)): bend(m, [(xw(t), f(t), 0) for t in np.linspace(0, 1, 5)], .05, h, HONEY, caps=False)
        for x, h in ((xw(.5), wt(.5)+.03), (xw(1), wt(1)+.08)): slab(m, (x, h/2, 0), (.12, h, .12), P.woodDark, .025, caps=1, dirt=.3)
    # roses up the left post, and a few on the right
    rr = random.Random(3); spots = [(-PX-.06, .35, .13), (-PX+.10, .75, .14), (-PX-.08, 1.15, .13), (-PX+.04, 1.55, .15), (-PX-.04, 1.92, .14), (-PX+.28, 2.22, .10), (PX+.02, .30, .14), (PX+.10, .66, .13)]
    for i, c in enumerate(spots):
        clump(m, c, (.17, .16, .12), LEAF2 if i % 2 else LEAF, i, 7, 4); [bloom(m, V(*c)+V(rr.uniform(-.10, .10), rr.uniform(-.06, .10), .11), (rr.uniform(-.4, .4), .45, 1), .062, mix(P.chickenComb, '#ffffff', .30+.25*(j % 2)), seed=i+j) for j in range(m.n(3, 1))]
def gateDoor(m):
    """One leaf of the entrance gate, hinged at the origin and reaching along +x. Both faces are alike."""
    w0, w1 = .10, 1.49; m.ao_reach = .2; top = lambda x: 1.00+.30*((x-w0)/(w1-w0)-1)**2
    for x, h in ((w0+.05, 1.36), (w1-.05, 1.06)): slab(m, (x, .10+(h-.1)/2, 0), (.11, h-.1, .09), WHITE, .02, var=.02, pale=0, ao=.6, dirt=.1)
    for i, x in enumerate(np.linspace(w0+.20, w1-.20, 6)): h = top(x)+.02; m.prism([(-.075, .20), (.075, .20), (.075, h), (0, h+.07), (-.075, h)], -.014, .014, toned(HONEY, V(x, .6, 0), Y, .6, i, .07, 0, .15), at=(x, 0, 0))
    for s in (-1, 1):
        z = s*.030
        for y0, y1 in ((.32, .32), (top(w0)-.16, top(w1)-.16)): bend(m, [(w0+.08, y0, z), ((w0+w1)/2, (y0+y1)/2-(.05 if y0 > .5 else 0), z), (w1-.08, y1, z)], .035, .10, WHITE, r=.012, back=(0, 0, -s), caps=False, ao=.5)
        spar(m, (w0+.12, .38, z), (w1-.12, .80, z), .028, .09, WHITE, up=Y, back=(0, 0, -s), caps=False, var=.01, pale=0, ao=.4); decal(m, heart(.14, m.n(16, 8)), ((w0+w1)/2, .64, s*.05), (0, 0, s), P.barnRed, thick=.012)
        for y in (.32, 1.06): strap(m, (w0-.06, y, s*.052), (w0+.36, y, s*.052), .06, (0, 0, s))
    m.tube([(w1-.05, .86, .05), (w1-.05, .86, .11), (w1-.05, .70, .11), (w1-.05, .70, .05)], .016, BRASS, sides=5, taper=False)
def valueBox(m):
    """The honesty box: a small red house for coins, with a brass slot in the roof."""
    m.ao_reach = .25; slab(m, (0, .44, 0), (.15, .88, .15), P.woodDark, .025, caps=False, dirt=.3); [spar(m, (s*.06, .62, 0), (s*.20, .86, 0), .06, .06, P.woodDark) for s in (-1, 1)]; [stone(m, (.15*cos(a), .03, .15*sin(a)), (.20, .16, .18), i) for i, a in enumerate((.4, 1.9, 3.3, 5.0))]
    slab(m, (0, 1.06, 0), (.54, .36, .40), P.barnRed, .03, axis=1, var=.02, pale=0); slab(m, (0, .885, 0), (.62, .05, .48), WHITE, .015, var=.02, pale=0)
    for s in (-1, 1): m.prism([(-.27, 1.23), (.27, 1.23), (0, 1.36)], s*.185-.01, s*.185+.01, P.barnRed)
    for s in (-1, 1): spar(m, (s*.35, 1.205, 0), (0, 1.375, 0), .50, .045, CEDAR, up=V(s*.4, 1, 0), r=.015, var=.03)
    slab(m, (0, 1.392, 0), (.17, .03, .34), BRASS, .010, var=0, pale=0); slab(m, (0, 1.409, 0), (.035, .004, .22), DARK, 0, var=0, pale=0)
    for s in (-1, 1): pole(m, (0, 1.06, s*.198), (0, 1.06, s*.222), .105, .105, BRASS, seg=14, r=.008); decal(m, star(.066), (0, 1.06, s*.223), (0, 0, s), sh(BRASS, 1.45), ao=0)
def star(r, n=5, i=.46): return [(r*(1 if k % 2 == 0 else i)*sin(pi*k/n), r*(1 if k % 2 == 0 else i)*cos(pi*k/n)) for k in range(2*n)]
def farmCoin(m):
    """One coin, lying flat: a milled edge, a raised rim, a star. No numbers."""
    m.ground = False; c2 = sh(BRASS, 1.30)
    m.lathe([(0, -.009), (.070, -.009), (.076, -.015), (.086, -.015), (.09, -.010), (.09, .010), (.086, .015), (.076, .015), (.070, .009), (0, .009)], lambda p, n: mixc(BRASS, c2, sstep(.07, .078, np.hypot(p[:, 0], p[:, 2]))), seg=18, smooth=.4, ao=.5)
    for s in (-1, 1): decal(m, star(.05), (0, s*.010, 0), (0, s, 0), c2, up=Z, ao=0, lift=.002)

# ---- the egg stall ------------------------------------------------------------------
def eggStall(m):
    """A market stall with a striped awning. The round plaque above is left blank: the child chooses its sign."""
    m.ao_reach = .35
    for s in (-1, 1): slab(m, (s*.68, .92, -.30), (.085, 1.84, .085), WHITE, .018, caps=False, var=.02, pale=0, dirt=.15); slab(m, (s*.68, .84, .32), (.085, 1.68, .085), WHITE, .018, caps=False, var=.02, pale=0, dirt=.15)
    for i, z in enumerate((-.255, 0, .255)): slab(m, (0, .895, z), (1.56, .065, .25), P.woodLight, .02, seed=i, long=2)
    wall(m, (0, 0, .33), X, Y, joints(-.64, .64, 7, 4), lambda u: .10, lambda u: .87, HONEY, .016, 1, 5, .07, .2); wall(m, (0, 0, -.33), -X, Y, joints(-.64, .64, 5, 4), lambda u: .10, lambda u: .87, HONEY, .016, 1, 5, .07, .2); [wall(m, (s*.70, 0, 0), (0, 0, -s), Y, joints(-.28, .28, 3, 4), lambda u: .10, lambda u: .87, HONEY, .016, 1, 7, .07, .2) for s in (-1, 1)]
    for y in (.20, .74): slab(m, (0, y, .355), (1.34, .08, .04), WHITE, .012, back=-Z, var=.02, pale=0, ao=.6)
    n, Wd = 8, 1.62; zs = [-.42, -.05, .32, .60]; ys = [1.90, 1.82, 1.71, 1.60]
    for i in range(n):   # each stripe is one strip of cloth with a scalloped end
        x0, x1 = -Wd/2+Wd*i/n, -Wd/2+Wd*(i+1)/n; col = P.barnRed if i % 2 == 0 else WHITE; g = [[(x, y-.02*(1 if abs(x) < .8 else 0)*sin(pi*(z+.42)), z) for x in (x0, x1)] for z, y in zip(zs, ys)]; m.sheet(g, col, .016, ao=.5)
        fl = [(x0, 1.60), (x1, 1.60), (x1, 1.50), ((x0+x1)/2+.07, 1.455), ((x0+x1)/2-.07, 1.455), (x0, 1.50)]; m.prism(fl, .596, .610, col, ao=.4)
    m.lathe([(0, -.022), (.215, -.022), (.235, 0), (.215, .022), (0, .022)], WHITE, c=(0, 1.83, .50), rot=(pi/2-.30, 0, 0), seg=22, smooth=.5); [spar(m, (s*.10, 1.58, .55), (s*.10, 1.74, .50), .03, .03, P.woodDark, caps=False) for s in (-1, 1)]
def stallSun(m):
    """The marks for the plaque are modelled flat about its centre; the game leans them back with it."""
    m.ground = False; n = 10; pts = [(.175*(1 if k % 2 == 0 else .72)*sin(pi*k/n), .175*(1 if k % 2 == 0 else .72)*cos(pi*k/n)) for k in range(2*n)]; m.prism(pts, 0, .012, P.uiStar, ao=0); m.ball((0, 0, .010), (.105, .105, .035), mix(P.uiStar, P.straw, .5), 14, 8, ao=0)
    for s in (-1, 1): m.ball((s*.035, .018, .042), (.010, .014, .006), P.uiInk, 6, 4, ao=0)
    m.tube([(.045*sin(t), -.005-.034*cos(t), .042) for t in np.linspace(-1, 1, 7)], .006, P.uiInk, sides=4, ao=0)
def stallClover(m):
    m.ground = False
    for a in (0, 2*pi/3, -2*pi/3):   # three hearts, points together
        R = rotm(0, 0, a); leaf = lambda k, n: [tuple((R@V(x*k, y*k+.088, 0))[:2]) for x, y in heart(.085, m.n(n, 8))]
        m.prism(leaf(1, 16), 0, .016, P.carrotLeaf, ao=0); decal(m, leaf(.5, 12), (0, 0, .016), Z, sh(P.carrotLeaf, 1.35), ao=0)
    m.tube([(0, -.02, .006), (.015, -.10, .006), (.05, -.165, .006)], .013, P.carrotLeafDark, sides=5, taper=False, ao=0)
EGG = [P.chickenWhite, mix(P.chickenWhite, P.path, .35), mix(P.chickenWhite, '#ffffff', .4)]
def egg(m, c, r, col, nu=8, nv=6, **k):
    """Narrower at the top, as an egg is."""
    m.ball(c, (r, r*1.3, r), col, nu, nv, **k); p = m.parts[-1]['p']; f = 1-.16*np.clip((p[:, 1]-c[1])/(r*1.3), -1, 1); p[:, 0] = c[0]+(p[:, 0]-c[0])*f; p[:, 2] = c[2]+(p[:, 2]-c[2])*f
def eggCarton(m):
    """Half a dozen, in a pulp tray: exactly six."""
    PULP = mix(P.rabbitGrey, P.woodLight, .45); m.ao_reach = .12; slab(m, (0, .032, 0), (.64, .064, .43), PULP, .02, axis=0, var=.0, pale=0)
    for x in (-.21, 0, .21):
        for z in (-.12, .12): m.lathe([(.070, .05), (.094, .112), (.084, .115), (.068, .085)][:m.n(4, 2)], sh(PULP, 1.12), c=(x, 0, z), seg=10); egg(m, (x, .13, z), .071, EGG[int(abs(x*50+z*9)) % 3])

# ---- hens, rabbits, goats ----------------------------------------------------------------
def wheel(m, c, r, w=.05, spokes=6, col=P.woodLight):
    """A cart wheel standing in the y-z plane."""
    c = V(*c); R = (0, 0, pi/2); m.lathe([(r*.84, -w/2), (r*.97, -w/2), (r, -w*.25), (r, w*.25), (r*.97, w/2), (r*.84, w/2), (r*.84, -w/2)], col, c=c, rot=R, seg=m.n(16, 20), smooth=.5); pole(m, c-X*w*.8, c+X*w*.8, r*.20, r*.20, P.woodDark, seg=8)
    for i in range(m.n(spokes, 4)): a = 2*pi*i/m.n(spokes, 4)+.2; d = V(0, cos(a), sin(a)); spar(m, c+d*r*.15, c+d*r*.88, w*.5, w*.7, col, up=X, r=.006, caps=False, var=.04)
def coopHouse(m):
    """A hen house on cart wheels, like a tiny barn. Nesting boxes stick out at the back, under a lid."""
    W, D, Y0, EY, RY = .66, .57, .42, 1.42, 1.86; RED = P.barnRed; m.ao_reach = .3; hi = lambda u: min(EY+.02+(RY-EY)*(1-abs(u)/.70), RY)
    gable_roof(m, 1.40, .80, RY+.06, EY-.10, CEDAR, 4, 4, along=Z, sag=.03, th=.032, seed=8, tints=CEDARS, trim_w=.10, kick=.05); fl = lambda u: Y0
    wall(m, (0, 0, D), X, Y, joints(-W, W, 7, 2), fl, hi, RED, .014, 1, 1, dirt=0); wall(m, (0, 0, -D), -X, Y, joints(-W, W, 7, 3), fl, hi, RED, .014, 1, 2, dirt=0)
    for s in (-1, 1): wall(m, (s*W, 0, 0), (0, 0, -s), Y, joints(-D, D, 6, 4), fl, lambda u: EY, RED, .014, 1, 5+s, dirt=0)
    slab(m, (0, Y0-.03, 0), (W*2+.10, .08, D*2+.10), P.woodDark, .02, axis=0)
    for sx in (-1, 1):
        for sz in (-1, 1): slab(m, (sx*(W+.005), (Y0+EY)/2-.02, sz*(D+.005)), (.09, EY-Y0-.06, .09), WHITE, .015, caps=False, var=.02, pale=0, ao=.6)
        slab(m, (sx*.50, .20, .40), (.10, .40, .10), P.woodDark, .02, caps=False, dirt=.3); wheel(m, (sx*(W+.10), .27, -.26), .27); pole(m, (sx*(W-.05), .27, -.26), (sx*(W+.14), .27, -.26), .03, .03, IRON, seg=6)
        window(m, (sx*W, 1.04, .10), (0, 0, -sx), .34, .30, bar=.045, seed=sx, sill=False, depth=.035)
    # front: the pop-hole with its slide-up door, and a ladder of perches down to the grass
    arch = [(-.17, 0), (.17, 0), (.17, .27)]+[(.17*cos(t), .27+.17*sin(t)) for t in np.linspace(.4, pi-.4, 5)]+[(-.17, .27)]; decal(m, arch, (0, Y0+.04, D+.012), Z, DARK); bend(m, [(-.21, Y0+.04, D+.03), (-.21, Y0+.31, D+.03)]+[(.21*cos(t), Y0+.31+.21*sin(t), D+.03) for t in np.linspace(pi-.4, .4, m.n(6, 3))]+[(.21, Y0+.31, D+.03), (.21, Y0+.04, D+.03)], .05, .06, WHITE, back=-Z, r=.012, ao=.5); slab(m, (0, 1.20, D+.03), (.36, .26, .035), HONEY, .012, back=-Z); m.ball((0, 1.16, D+.06), .022, BRASS, 6, 4)
    a, b = V(0, Y0-.02, D+.06), V(0, .05, 1.52); spar(m, a, b, .34, .045, P.woodLight, r=.014)
    for i in range(m.n(6, 4)): q = a+(b-a)*(i+.6)/m.n(6, 4)+Y*.035; slab(m, q, (.32, .03, .04), P.woodDark, .008, caps=True)
    # back: three nesting boxes under one sloping lid, and a heart to let the light in
    zb = -D-.17; slab(m, (0, .70, zb), (1.10, .34, .34), HONEY, .02, back=Z, var=.02, pale=0)
    c0, c1 = V(0, 1.00, -D+.0), V(0, .88, -D-.41); d = c1-c0; slab(m, (c0+c1)/2, (1.22, .045, np.linalg.norm(d)), CEDAR, .015, B=basis(d), axis=0, long=1); lidN = unit_(np.cross(d, X))*np.sign(np.cross(d, X)[1])
    for x in (-.40, .40): strap(m, c0+V(x, .028, 0), c0+d*.8+V(x, .028, 0), .06, lidN)
    for x in (-.36, 0, .36): decal(m, oval(.115, .10, m.n(14, 8)), (x, .70, zb-.172), -Z, DARK, ao=.2); decal(m, [(-.10, -.10), (.10, -.10), (.085, -.02), (.03, .005), (-.04, -.01), (-.09, .0)], (x, .70, zb-.174), -Z, P.straw, ao=.1, lift=.008)
    for x in (-.53, -.18, .18, .53): slab(m, (x, .70, zb-.17), (.06, .34, .04), WHITE, .012, back=Z, var=.02, pale=0, ao=.5)
    decal(m, heart(.14, m.n(16, 8)), (0, 1.38, -D-.012), -Z, DARK, ao=.2); decal(m, heart(.18, m.n(16, 8)), (0, 1.38, -D-.006), -Z, WHITE, ao=.2)
    straw_wisps(m, [((0, Y0+.02, D+.05), (.15, .01, .03))], 8, .10, .006, 4)
NEST_EGGS = [(-.25, .05), (0, -.10), (.24, .08)]
def nestBox(m):
    """A low crate of straw with three hollows pressed into it. The eggs are a separate model."""
    m.ao_reach = .2; W, H, D = .90, .27, .60
    for s in (-1, 1):
        for i, y in enumerate((.075, .205)): slab(m, (0, y, s*(D/2-.02)), (W, .12, .035), P.woodLight, .012, seed=i+s*3, long=2, wobble=.003); slab(m, (s*(W/2-.02), y, 0), (.035, .12, D-.05), P.woodLight, .012, seed=i+s*5+9, caps=False)
        for z in (-1, 1): slab(m, (s*(W/2-.05), .145, z*(D/2-.005)), (.07, .29, .035), P.woodDark, .012)
    hay = cut(lambda p: rbox((0, .235, 0), (W/2-.035, .145, D/2-.035), .07)(p)+wob(p, 33)*.010, un([ell((x, .405, z), (.118, .122, .112)) for x, z in NEST_EGGS], .02), .035)
    m.sdf(hay, (-.46, .18, -.31), (.46, .43, .31), .016, 640, lambda p, n: mixc(mixc(P.strawDark, P.straw, sstep(-.4, .5, wob(p, 46, 1)+(p[:, 1]-.32)*9)), mix(P.straw, '#ffffff', .5), .4*sstep(.5, .95, n[:, 1])))
    straw_wisps(m, [((0, .33, s*.235), (.36, .01, .015)) for s in (-1, 1)]+[((s*.385, .33, 0), (.015, .01, .18)) for s in (-1, 1)], 6, .10, .006, 2)
def nestEggs(m):
    m.ground = False
    for i, (x, z) in enumerate(NEST_EGGS): egg(m, (x, 0, z), .07, EGG[i], 12, 8, ao=.3)
def mesh_panel(m, c, U, w, h, n=6, r=.006):
    """Hutch wire in front of a shadowy inside."""
    c, U = V(*c), V(*U); N = np.cross(U, Y); decal(m, [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)], c, N, mix(DARK, P.straw, .18), ao=.5)
    k = m.n(n, 3); B = np.stack([U, Y, N], 1)
    for s in (-1, 1):
        for i in range(-k, k):
            x0 = -w/2+w*i/k; a = max(x0, -w/2); b = min(x0+w, w/2)
            if b-a < .02: continue
            y = lambda x: s*((x-x0)/w-.5)*h; ribbon(m, [(a, y(a)), (b, y(b))], r*2, c, N, P.scoopMetal, lift=.012+.002*s, ao=0)
TEAL = P.bowlEnamelDark
def hutch(m):
    """The rabbits' house: honey boards, a blue-green roof, wire to look through and a snug end to sleep in."""
    W, D, Y0, Y1 = .76, .46, .32, 1.10; m.ao_reach = .3; fl = lambda u: Y0; RY = 1.36
    gable_roof(m, 1.80, .62, RY, 1.06, TEAL, 3, 5, along=X, sag=.025, th=.03, seed=2, tints=[P.bowlEnamel, mix(TEAL, P.uiInk, .3)], trim_w=.09, kick=.03)
    hz = lambda y: D if y < Y1 else max(.02, D*(RY-.02-y)/(RY-.02-Y1))
    for s, j in ((1, 7), (-1, 8)): wall(m, (0, 0, s*D), (s, 0, 0), Y, joints(-W, W, 8, j), fl, lambda u: Y1, HONEY, .014, 1, j, dirt=0)
    for s in (-1, 1): wall(m, (s*W, 0, 0), Y, (0, 0, s), list(np.linspace(Y0, Y1, 5))+[RY-.05], lambda u: -hz(u), hz, HONEY, .014, 1, 3+s, dirt=0)
    slab(m, (0, Y0-.02, 0), (W*2+.08, .07, D*2+.08), P.woodDark, .02, axis=0)
    for sx in (-1, 1):
        for sz in (-1, 1): slab(m, (sx*(W-.03), .55, sz*(D-.0)), (.09, 1.10, .09), WHITE, .018, caps=False, var=.02, pale=0, dirt=.25, ao=.6)
    for s in (1, -1):   # the same on both long sides, so it is welcoming from the pen and from the path
        f = lambda x, y, d=0: (s*x, y, s*(D+d)); U = (s, 0, 0); N = (0, 0, s)
        mesh_panel(m, f(.36, .72, .012), U, .60, .52)
        for x in (.04, .68): slab(m, f(x, .72, .03), (.07, .62, .05), WHITE, .012, back=(0, 0, -s), var=.02, pale=0, ao=.6)
        for y in (.44, 1.0): slab(m, f(.36, y, .03), (.70, .07, .05), WHITE, .012, back=(0, 0, -s), var=.02, pale=0, ao=.6)
        if s > 0:
            arch = [(-.17, 0), (.17, 0), (.17, .30)]+[(.17*cos(t), .30+.15*sin(t)) for t in np.linspace(.4, pi-.4, 5)]+[(-.17, .30)]; decal(m, arch, f(-.40, .38, .012), N, DARK); bend(m, [(-.60, .38, D+.03), (-.60, .68, D+.03)]+[(-.40+.20*cos(t), .68+.19*sin(t), D+.03) for t in np.linspace(pi-.4, .4, m.n(6, 3))]+[(-.20, .68, D+.03), (-.20, .38, D+.03)], .05, .055, WHITE, back=-Z, r=.012, ao=.5)
            a, b = V(-.40, .34, D+.04), V(-.40, .04, 1.30); spar(m, a, b, .36, .045, P.woodLight, r=.014); [slab(m, a+(b-a)*(i+.6)/m.n(5, 3)+Y*.034, (.33, .028, .04), P.woodDark, .008) for i in range(m.n(5, 3))]
        else: slab(m, f(-.38, .72, .02), (.50, .62, .035), P.woodLight, .015, back=(0, 0, -s), axis=1, var=.02); decal(m, heart(.15, m.n(16, 8)), f(-.38, .74, .04), N, DARK, ao=.2); [strap(m, f(-.66, y, .04), f(-.36, y, .04), .05, N) for y in (.52, .94)]; m.ball(f(-.18, .72, .05), .022, BRASS, 6, 4)
def goatRocks(m):
    """Boulders to climb, a plank bridge and a ramp. The goats have already had a bite of the flag."""
    m.ao_reach = .4
    rock = un([rbox((-.46, .24, .05), (.52, .30, .50), .20, (.05, .3, .06)), rbox((.02, .40, -.22), (.42, .44, .40), .18, (-.05, .7, -.04)), rbox((-.10, .14, .52), (.34, .22, .26), .13, (.04, .2, .05)), rbox((-.80, .10, -.42), (.24, .20, .24), .11, (.1, .5, 0))], .07)
    f = lambda p: rock(p)+wob(p, 7, 2)*.022+wob(p, 16, 5)*.008
    def paint(p, n): c = mixc(mix(STONE, P.scoopMetalDark, .25), sh(STONE, 1.22), sstep(.2, .9, n[:, 1]+wob(p, 9, 3)*.3)); c = mixc(c, mix(STONE, P.woodDark, .45), .5*sstep(.2, .7, wob(p, 12, 1))); c = mixc(c, P.meadowDark, .75*sstep(.35, .7, wob(p, 6, 4)+n[:, 1]*.35-.1)*(p[:, 1] < .62)); return mixc(c, P.soil, .4*sstep(.12, 0, p[:, 1]))
    m.sdf(f, (-1.15, -.02, -.85), (.60, .95, .90), .042, 900, paint)
    for i, x in enumerate(np.linspace(.42, 1.42, 5)): slab(m, (x, .905, 0), (.19, .075, .92+.05*(i % 2)), P.woodLight, .02, seed=i, long=2, wobble=.006, rot=(0, random.Random(i).uniform(-.03, .03), 0))
    for s in (-1, 1): slab(m, (.92, .835, s*.30), (1.10, .08, .08), P.woodDark, .015); [pole(m, (x, 0, s*.32), (x, .84, s*.32), .075, .065, toned(P.woodDark, V(x, .4, s*.32), Y, .4, int(x*9), dirt=.3), seg=8) for x in (.56, 1.30)]
    a, b = V(1.62, .84, -.30), V(1.62, .03, 1.16); [spar(m, a+X*x, b+X*x, .22, .06, P.woodLight, r=.016, seed=i, long=2) for i, x in enumerate((-.12, .115))]; [slab(m, a+(b-a)*(i+.7)/m.n(6, 4)+V(0, .045, 0), (.44, .04, .05), P.woodDark, .010) for i in range(m.n(6, 4))]; spar(m, (1.42, .84, -.28), (1.84, .84, -.28), .08, .08, P.woodDark)
    for i, (x, z, h) in enumerate(((.30, .72, .34), (.66, .80, .20))): pole(m, (x, 0, z), (x, h, z), .17, .155, lambda p, n: mixc(mixc(P.woodDark, P.soil, .3*sstep(.15, 0, p[:, 1])), P.woodLight, n[:, 1] > .7), seg=10)
    pole(m, (1.42, .80, -.40), (1.42, 1.40, -.40), .022, .018, WHITE, seg=6); fl = [(0, 0), (.30, .04), (.26, .10), (.31, .13), (.25, .17), (.29, .21), (0, .24)]; m.prism([(x, y) for x, y in fl], -.006, .006, P.barnRed, at=(1.43, 1.14, -.40), rot=(0, .25, 0), ao=0); m.ball((1.42, 1.42, -.40), .032, BRASS, 7, 5)

# ---- troughs ----------------------------------------------------------------------
def penTrough(m):
    """A planked trough on two sleepers. The end bay keeps feed dry; the long bay holds the water."""
    m.ao_reach = .25
    for x in (-.53, .53): slab(m, (x, .07, 0), (.17, .14, .74), P.woodDark, .025, dirt=.3)
    slab(m, (0, .165, 0), (1.52, .07, .50), mix(P.woodDark, DARK, .35), .015)
    end = lambda x, t, col, up=.52: m.prism([(-.245, .17), (.245, .17), (.40, up), (.36, up+.05), (-.36, up+.05), (-.40, up)], -t/2, t/2, toned(col, V(x, .35, 0), Z, .4, int(x*20), .04), rot=(0, pi/2, 0), at=(x, 0, 0))
    for s in (-1, 1):
        for i, (y, z, w) in enumerate(((.245, .283, .17), (.415, .358, .19))): slab(m, (0, y, s*z), (1.62, w, .05), P.woodLight if i else mix(P.woodLight, P.woodDark, .25), .018, rot=(s*.42, 0, 0), long=3, wobble=.004, seed=i*2+s)
        end(s*.76, .065, P.woodDark); [slab(m, (x, .335, s*.338), (.055, .40, .028), IRON, .008, rot=(s*.42, 0, 0), var=0, pale=0) for x in (-.44, .44)]
    end(.39, .05, P.woodLight, .47)
def troughWater(m):
    """Brimming, bright and still, with the sky on it."""
    m.ground = False; W, D = .54, .345; xs = np.linspace(-W, W, m.n(7, 2)); zs = np.linspace(-D, D, m.n(5, 2))
    def deep(p, n): e = np.minimum((W-np.abs(p[:, 0]))/W, (D-np.abs(p[:, 2]))/D); return mixc(mix(P.water, P.waterLight, .25), P.waterDeep, sstep(0, .8, e))
    skinned(m, [(x, .012, z) for x in xs for z in zs], [q for i in range(len(xs)-1) for j in range(len(zs)-1) for k in [i*len(zs)+j] for q in ((k, k+1, k+len(zs)), (k+1, k+len(zs)+1, k+len(zs)))], deep, up=Y, ao=0)
    for (cx, cz, L, w) in ((-.26, -.14, .30, .034), (-.12, -.06, .14, .022), (.22, .13, .24, .030)): ribbon(m, [(cx+L*(t-.5), -cz+.03*sin(t*pi)) for t in np.linspace(0, 1, 5)], w, (0, .012, 0), Y, mix(P.sky, '#ffffff', .8), up=-Z, lift=.002, ao=0)
    for r in (.07, .11) if m.q == 1 else (): ribbon(m, [(.10+r*cos(t), .10+r*.8*sin(t)) for t in np.linspace(0, 2*pi, 13)], .010, (0, .012, 0), Y, P.waterLight, up=-Z, lift=.002, ao=0)
def _heap(m, c, r, tris, seed=0, cols=(P.strawDark, P.straw)):
    f = ell(c, r); m.sdf(lambda p: f(p)+wob(p, 44, seed)*.010, V(*c)-V(*r)*1.25, V(*c)+V(*r)*1.25, max(r)*.11, tris, lambda p, n: mixc(mixc(cols[0], cols[1], sstep(-.4, .4, wob(p, 60, seed+1)+n[:, 1]*.5)), mix(P.straw, '#ffffff', .5), .4*sstep(.6, 1, n[:, 1])))
def troughFeed(m): m.ground = False; _heap(m, (0, 0, 0), (.165, .125, .30), 260, 3); straw_wisps(m, [((0, .08, 0), (.10, .02, .2))], 9, .11, .006, 5)
def feedPan(m):
    """A dinner each: an enamel pan of hay."""
    m.ao_reach = .12; m.lathe([(.21, 0), (.225, .006), (.275, .088), (.285, .10), (.272, .104), (.255, .085), (.20, .04), (0, .04)], lambda p, n: mixc(P.bowlEnamel, WHITE, sstep(.092, .098, p[:, 1])), seg=18); _heap(m, (0, .085, 0), (.19, .085, .19), 170, 1); straw_wisps(m, [((0, .15, 0), (.10, .01, .10))], 6, .09, .006, 1)

# ---- signs and the pond -----------------------------------------------------------------
def emptyPenSign(m):
    """Who will live here? The same question on both sides."""
    m.ao_reach = .2; slab(m, (0, .46, 0), (.13, .92, .13), P.woodDark, .025, caps=False, dirt=.35); [stone(m, (.13*cos(a), .02, .13*sin(a)), (.17, .13, .15), i+3) for i, a in enumerate((.2, 1.8, 3.6, 5.0))]
    for i, (y, w) in enumerate(((1.335, .72), (1.16, .78), (.985, .74))): slab(m, (.005*(i-1), y, 0), (w, .17, .06), P.woodLight, .022, seed=i+2, rot=(0, 0, (.012, -.008, .010)[i]), long=2)
    q = [(-.135, .085), (-.12, .15), (-.06, .195), (.01, .20), (.085, .175), (.125, .115), (.11, .05), (.05, .0), (.005, -.045), (0, -.10)]
    for s in (-1, 1): [slab(m, (x, 1.16, s*.036), (.05, .46, .016), P.woodDark, .006, back=(0, 0, -s)) for x in (-.30, .30)]; ribbon(m, [q[i] for i in (range(10) if m.q == 1 else (0, 2, 4, 5, 7, 9))], .062, (0, 1.165, s*.031), (0, 0, s), P.barnRoof); decal(m, oval(.036, .036, m.n(10, 6)), (0, 1.165-.165, s*.031), (0, 0, s), P.barnRoof, lift=.006)
def webbed(m, c, yaw, s):   # a duck's footprint pressed in the mud
    o = [(0, -.5), (.12, -.1), (.48, .42), (.20, .30), (0, .62), (-.20, .30), (-.48, .42), (-.12, -.1)]; d = V(sin(yaw), 0, cos(yaw)); decal(m, [(x*s, y*s) for x, y in o], c, Y, mix(P.soil, DARK, .45), up=d, ao=0, lift=.008)
def painted_duck(m, at, N, s=1.):
    N = V(*N); U = np.cross(Y, N); q = lambda x, y: V(*at)+U*x*s+Y*y*s; o = lambda a, b, n=16: [(x*s, y*s) for x, y in oval(a, b, m.n(n, 8))]
    decal(m, [(x*s, y*s) for x, y in [(-.26, .10), (-.20, -.04), (-.08, -.10), (.08, -.10), (.17, -.04), (.19, .05), (.10, .08), (-.06, .06), (-.16, .10)]], at, N, P.waterDeep, ao=0); decal(m, o(.095, .09), q(.14, .14), N, P.waterDeep, ao=0, lift=.005); decal(m, [(0, .025*s), (.10*s, 0), (0, -.025*s)], q(.225, .13), N, P.uiStar, ao=0, lift=.006); decal(m, o(.015, .015, 6), q(.165, .165), N, '#ffffff', ao=0, lift=.008); decal(m, [(x*s, y*s) for x, y in [(-.13, .03), (-.03, -.05), (.06, -.02), (.03, .03)]], at, N, P.waterLight, ao=0, lift=.006)
R0 = 3.9   # the size both pond models are made at; the game scales them
def expansionPlot(m):
    """A pond that has not happened yet: a dry hollow, rope on stakes, a hopeful sign, and somebody's footprints."""
    m.ao_reach = .5; SOIL = mix(P.soil, P.path, .25)
    disc(m, (0, 0, 0), [(.5, .045), (1.25, .05), (1.75, .075), (2.12, .135), (2.35, .13), (2.62, .0)], m.n(30, 16), lambda p, n: mixc(mixc(sh(P.path, 1.12), SOIL, sstep(1.0, 2.0, np.hypot(p[:, 0], p[:, 2])+wob(p+V(0, 1, 0), 3)*.5)), P.meadowDark, .55*sstep(2.35, 2.62, np.hypot(p[:, 0], p[:, 2]))), .05, 3, ao=.4)
    rr = random.Random(2)
    for i in range(m.n(5, 2)): a = i*1.3+.5; p0 = [(.35*cos(a), .35*sin(a)), (.8*cos(a+.18), .8*sin(a+.18)), (1.25*cos(a+.02), 1.25*sin(a+.02))]; ribbon(m, p0, .035, (0, .05, 0), Y, mix(P.soil, P.path, .35), up=-Z, lift=.014, ao=0)   # cracks
    for i in range(m.n(9, 5)): t = i/m.n(9, 5); s = 1 if i % 2 else -1; webbed(m, (-1.7+3.0*t, .075+(abs(t-.5) > .40)*.05, .95-1.1*t+s*.11+.35*sin(t*5)), 1.95+.25*sin(t*5), .20)
    for i in range(m.n(11, 6)): a = 2*pi*i/m.n(11, 6)+rr.uniform(-.2, .2); stone(m, (2.42*cos(a), .08, 2.42*sin(a)), (rr.uniform(.22, .42), .20, rr.uniform(.2, .34)), i)
    n = 9; st = [V(R0*cos(2*pi*i/n), 0, R0*sin(2*pi*i/n)) for i in range(n)]
    for i, p in enumerate(st):
        q = st[(i+1) % n]; b = random.Random(i); lean = V(b.uniform(-.03, .03), .70, b.uniform(-.03, .03)); pole(m, p, p+lean, .055, .05, lambda v, k: mixc(mixc(P.woodDark, P.soil, .3*sstep(.2, 0, v[:, 1])), P.woodLight, .8*(k[:, 1] > .7)), seg=7); m.tube([p+Y*(.56), p+Y*.60], .064, P.straw, sides=7, taper=False)
        m.tube([p+(q-p)*t+Y*(.58-.16*sin(pi*t)) for t in np.linspace(0, 1, m.n(6, 4))], .020, P.straw, sides=4, taper=False, caps=False)
    x, z = R0*.9, R0*.55; slab(m, (x, .5, z-.05), (.12, 1.0, .12), P.woodDark, .025, caps=False, dirt=.3)
    for i in range(3): slab(m, (x+.01*(i-1), 1.42-i*.205, z), (.92-.04*(i % 2), .20, .06), P.woodLight, .022, seed=i+5, long=2, rot=(0, 0, (.01, -.012, .008)[i]))
    painted_duck(m, (x-.03, 1.18, z+.032), Z, 1.15); clump(m, (x-.16, .05, z+.05), (.16, .13, .14), LEAF, 1, 7, 4); clump(m, (x+.15, .04, z+.02), (.13, .10, .12), LEAF2, 2, 7, 4)
def reeds(m, c, n, seed, h=.75):
    """A clump of reeds; a few carry bulrush heads."""
    rr = random.Random(seed); c = V(*c)
    for i in range(m.n(n, max(2, n//2))):
        a = rr.uniform(0, 2*pi); b = c+V(cos(a), 0, sin(a))*rr.uniform(.02, .17); t = b+V(cos(a)*rr.uniform(.05, .2), h*rr.uniform(.65, 1.1), sin(a)*rr.uniform(.05, .2)); mid = (b+t)/2+Y*h*.08; m.tube([b, mid, t], [.028, .022, .006], rr.choice([LEAF, LEAF2, mix(LEAF, P.straw, .25)]), sides=3, taper=False, caps=False, ao=.6)
        if i % 3 == 0: m.tube([t-Y*.02, t+Y*.15], .032, mix(P.woodDark, DARK, .3), sides=6, taper=False, ao=.2)
def duckPond(m):
    """Dug, filled and lived in: lily pads, bulrushes, a jetty, and a house with its own front step."""
    m.ao_reach = .45; r = lambda p: np.hypot(p[:, 0], p[:, 2])
    disc(m, (0, 0, 0), [(2.18, .04), (2.30, .13), (2.48, .14), (2.82, 0)], m.n(32, 18), lambda p, n: mixc(mixc(mix(P.path, P.straw, .3), P.soil, sstep(2.2, 2.45, r(p))), P.meadowDark, .75*sstep(2.5, 2.8, r(p))), .04, 5, ao=.4)
    water = lambda p, n: mixc(mixc(P.waterDeep, P.water, sstep(.5, 1.7, r(p)+wob(p+V(0, 1, 0), 2.4)*.4)), P.waterLight, .75*sstep(1.95, 2.25, r(p)))
    disc(m, (0, 0, 0), [(.7, .105), (1.35, .105), (1.95, .105), (2.28, .105)], m.n(32, 18), water, .04, 5, ao=0)
    for x, z, L, w in ((-.9, .55, 1.0, .06), (-.6, .72, .5, .035), (.55, -.9, .9, .055), (.2, -.75, .4, .03), (.6, .9, .55, .04)): ribbon(m, [(x+L*(t-.5), -z+.07*sin(t*pi)) for t in np.linspace(0, 1, m.n(7, 4))], w, (0, .107, 0), Y, mix(P.sky, '#ffffff', .8), up=-Z, lift=.004, ao=0)
    for x, z, s, a, fl in ((-1.35, -.55, .27, .4, 1), (-.95, -.95, .21, 2.2, 0), (-1.5, .10, .18, 4, 0), (.75, 1.45, .25, 1, 1), (.25, 1.70, .19, 3, 0), (.55, -1.72, .20, 5, 0)):   # lily pads, each with its notch
        o = [(0, 0)]+[(s*cos(a+t), s*sin(a+t)) for t in np.linspace(.28, 2*pi-.28, m.n(12, 7))]; decal(m, o, (x, .112, z), Y, LEAF2, up=-Z, ao=0, thick=.016 if m.q == 1 else 0)
        if fl: bloom(m, (x+.03, .15, z), Y, .12, mix(P.chickenComb, '#ffffff', .6), n=7); bloom(m, (x+.03, .165, z), Y, .075, P.enamel, n=6, seed=3)
    rr = random.Random(9)
    for i, a in enumerate((2.75, 3.35, 3.95, 4.45, 5.05, 5.6, 1.35, 1.72)): stone(m, (2.42*cos(a), .10, 2.42*sin(a)), (rr.uniform(.30, .52), .28, rr.uniform(.26, .40)), i, moss=.7)
    for i, (a, n) in enumerate(((3.05, 9), (3.65, 6), (4.75, 8), (1.55, 7), (5.35, 5))): c = (2.50*cos(a), .05, 2.50*sin(a)); reeds(m, c, n, i, .95); clump(m, c, (.22, .11, .2), LEAF, i, 7, 4)
    # jetty
    for i in range(5): x = 1.18+i*.235; slab(m, (x, .235, -1.17), (.215, .06, .56), P.woodLight, .018, seed=i, rot=(0, rr.uniform(-.04, .04), 0))
    for s in (-1, 1): slab(m, (1.68, .185, -1.17+s*.19), (1.2, .06, .07), P.woodDark, .012); pole(m, (1.18, .02, -1.17+s*.25), (1.18, .44, -1.17+s*.25), .055, .05, P.woodDark, seg=7)
    # duck house, turned towards the water
    q = Model('t', m.q); q.ao_reach = .3; hw, hd = .42, .36; fl0 = lambda u: .10; tp = lambda u: .56+.28*(1-abs(u)/.46)
    gable_roof(q, .96, .56, .92, .52, REDROOF, 3, 3, along=Z, sag=.02, th=.028, seed=3, tints=REDS, trim_w=.08, kick=.03)
    for s in (-1, 1): wall(q, (0, 0, s*hd), (s, 0, 0), Y, joints(-hw, hw, 5, 3), fl0, tp, HONEY, .012, 1, 4, dirt=.1); wall(q, (s*hw, 0, 0), (0, 0, -s), Y, joints(-hd, hd, 4, 3), fl0, lambda u: .56, HONEY, .012, 1, 4, dirt=.1)
    slab(q, (0, .07, .05), (.98, .10, .96), P.woodDark, .02); ar = [(-.15, 0), (.15, 0), (.15, .20)]+[(.15*cos(t), .20+.15*sin(t)) for t in np.linspace(.4, pi-.4, 5)]+[(-.15, .20)]
    for s in (-1, 1): decal(q, ar if s > 0 else heart(.10, 12), (0, .13 if s > 0 else .46, s*(hd+.01)), (0, 0, s), DARK)
    bend(q, [(-.18, .13, hd+.02), (-.18, .34, hd+.02)]+[(.18*cos(t), .34+.17*sin(t), hd+.02) for t in np.linspace(pi-.4, .4, 5)]+[(.18, .34, hd+.02), (.18, .13, hd+.02)], .04, .05, WHITE, back=-Z, r=.01, ao=.5)
    B = rotm(0, .8, 0); [m.raw(t['p']@B.T+V(-2.145, 0, 1.95), t['n']@B.T, t['t'], (lambda f, B=B: (lambda p, n: f((p-V(-2.145, 0, 1.95))@B, n@B)) if callable(f) else f)(t['paint']), ao=t['ao']) for t in q.parts]

# ---- things to put about the farm ------------------------------------------------------------
def sweepBot(m):
    """A little buttercup-yellow helper with twin flared brushes and an upturned face."""
    m.ao_reach = .15
    yellow = mix(P.chickYellow, P.uiStar, .48)
    cream = mix(P.chickenWhite, P.straw, .14)
    navy = sh(P.enamelTrim, .42)
    tyre = sh(P.uiInk, .53)
    glow = sh(P.water, 1.38)

    # Squat round chassis, cream bumper and the intake between the brushes.
    m.lathe([(.239, .090), (.311, .127), (.353, .188), (.349, .285),
             (.307, .367), (.196, .407), (0, .407)], yellow, seg=20, smooth=1.20)
    m.lathe([(.340, .181), (.375, .196), (.378, .231), (.345, .249)], cream, seg=20, smooth=1.30)
    slab(m, (0, .130, .309), (.292, .084, .082), navy, .022, var=0, pale=0)

    # The face tilts up towards the player. The dark screen sits inside the cream surround.
    angle = pi/2-.48
    face = V(0, .485, .010)
    R = rotm(angle, 0, 0)
    N, U = R@Y, -R@Z
    def shell(profile, colour):
        m.lathe(profile, colour, c=face, rot=(angle, 0, 0), squash=(1.49, 1), seg=20, smooth=1.18)
    shell([(0, -.250), (.129, -.238), (.189, -.172), (.214, -.075), (.214, .114)], yellow)
    shell([(.212, .105), (.215, .143), (.204, .184), (.173, .205), (.156, .203)], cream)
    shell([(.163, .199), (.156, .211), (0, .211)], navy)
    screen = face + N*.211
    for side in (-1, 1):
        eye = screen + X*(side*.100) + U*.021
        decal(m, oval(.039, .066, m.n(16, 8), .79), eye, N, glow, ao=0)
        if m.q == 1:
            decal(m, oval(.017, .019, 8), eye-X*.010+U*.026, N, P.uiPanel, lift=.007, ao=0)
    smile = [(-.057, -.054), (-.025, -.072), (.025, -.072), (.057, -.054),
             (.045, -.082), (.019, -.095), (-.019, -.095), (-.045, -.082)]
    decal(m, smile, screen, N, glow, ao=0)
    # A single amber beanie light on the crown.
    m.lathe([(.074, .662), (.074, .704), (.058, .716), (0, .716)], navy, seg=12)
    m.lathe([(.058, .710), (.058, .745), (.042, .770), (.019, .780), (0, .780)],
            lambda p, n: mixc(P.carrot, P.chickDown, sstep(.718, .779, p[:, 1])), seg=12, smooth=1.3)

    for side in (-1, 1):
        # Rubber tyres with inset hubcaps. The axle points outwards on both sides.
        axle = (0, 0, -side*pi/2)
        c = V(side*.340, .159, -.045)
        m.lathe([(.116, -.069), (.159, -.045), (.159, .046), (.135, .067), (.076, .067)],
                tyre, c=c, rot=axle, seg=16, smooth=1.2)
        m.lathe([(.092, .066), (.078, .076), (0, .076)], cream, c=c, rot=axle, seg=14)
        if m.q == 1:
            m.lathe([(.048, .076), (.037, .088), (0, .088)], yellow, c=c, rot=axle, seg=12)
        # Alternating tufts curl out from under each golden brush cap.
        c = V(.247*side, 0, .282)
        m.lathe([(.119, .088), (.117, .119), (.074, .151), (0, .151)], yellow, c=c, seg=14, smooth=1.2)
        k = m.n(12, 8)
        for j in range(k):
            a = j*2*pi/k
            def tuft(r, y, t): return c+V(r*cos(t), y, r*sin(t))
            pts = [tuft(.146, .008, a-.83*pi/k), tuft(.146, .008, a+.83*pi/k),
                   tuft(.101, .101, a+pi/k), tuft(.101, .101, a-pi/k)]
            mid = tuft(.083, .008, a)
            m.raw(np.array(pts+[mid]), np.array([unit_(q-mid) if i < 2 else unit_(q-c) for i,q in enumerate(pts)]+[Y]),
                  [(0, 3, 1), (1, 3, 2), (0, 4, 3), (1, 2, 4)], P.bowlEnamel if j%2 else P.bowlEnamelDark)
        if m.q == 1:
            m.ball(c+Y*.150, (.047, .019, .047), cream, 8, 4)

def litterBin(m):
    """Fluted green enamel with a rolled honey-yellow mouth and a bin badge."""
    m.ao_reach = .14
    green = mix(P.carrotLeafDark, P.enamelTrim, .40)
    foot = mix(green, IRON, .46)
    trim = mix(BRASS, P.straw, .32)
    cream = P.chickenWhite

    # A heavy foot, gently flared body and a lip folded back into the opening.
    m.lathe([(.303, 0), (.335, .025), (.337, .09), (.320, .126)], foot, seg=24, smooth=1)
    m.lathe([(.316, .100), (.357, .805), (.379, .854), (.379, .927)], green, seg=24)
    m.lathe([(.369, .856), (.385, .857), (.385, .882), (.370, .887)], trim, seg=24)
    m.lathe([(.370, .911), (.409, .911), (.437, .936), (.437, .967),
             (.413, .996), (.378, 1), (.336, .981), (.321, .944), (.324, .912)],
            trim, seg=24, smooth=1.25)
    m.lathe([(.324, .920), (.289, .237), (0, .237)], mix(IRON, green, .13), seg=24)
    for i in range(1, 12):
        angle = i*pi/6
        slab(m, (.335*sin(angle), .468, .335*cos(angle)), (.049, .699, .038),
             mix(green, cream, .10), .014, B=rotm(0, angle, 0) @ rotm(.057, 0, 0), seed=i, var=.03, pale=0)

    # A little cream wastebasket on a round enamel badge. No lettering.
    m.cyl((0, .52, .291), (0, .52, .377), .191, .191, foot, seg=20, r=.014)
    at = (0, .52, .377)
    decal(m, [(-.090, .061), (.090, .061), (.071, -.106), (-.071, -.106)], at, Z, cream, ao=0)
    decal(m, [(-.108, .077), (.108, .077), (.108, .107), (.04, .107),
              (.04, .135), (-.04, .135), (-.04, .107), (-.108, .107)], at, Z, cream, ao=0)
    for x in (-.031, .031):
        decal(m, [(x-.010, .032), (x+.010, .032), (x+.010, -.080), (x-.010, -.080)],
              at, Z, foot, lift=.007, ao=0)

def farmBench(m):
    """A garden bench with a curved back and a heart in it."""
    m.ao_reach = .25
    for i, z in enumerate((-.15, 0, .15)): slab(m, (0, .465, z), (1.5, .05, .138), P.woodLight, .018, seed=i, long=2)
    for s in (-1, 1): slab(m, (s*.60, .22, .15), (.10, .44, .10), P.woodDark, .02, caps=False, dirt=.2); spar(m, (s*.60, 0, -.16), (s*.60, .86, -.25), .10, .09, P.woodDark, up=Z, r=.02, caps=1, dirt=.2); slab(m, (s*.60, .39, 0), (.07, .07, .36), P.woodDark, .015, caps=False)
    bend(m, [(x, .84+.08*(1-(x/.75)**2), -.222) for x in np.linspace(-.75, .75, m.n(7, 4))], .05, .17, P.woodLight, r=.018, seed=4); slab(m, (0, .635, -.205), (1.46, .12, .045), P.woodLight, .018, seed=5, long=2)
    for s in (1, -1): decal(m, heart(.055, 12), (0, .915, -.222+s*.026), (0, 0, s), P.barnRoof, ao=0)
def bunting(m):
    """Seven flags on a slack line."""
    cols = [P.barnRed, P.uiStar, P.enamelTrim, P.carrotLeaf, P.chickenComb]; m.ao_reach = .2
    for s in (-1, 1): pole(m, (s*1.4, 0, 0), (s*1.4, 1.66, 0), .060, .045, lambda p, n: mixc(WHITE, P.soil, .25*sstep(.25, 0, p[:, 1])), seg=8); m.ball((s*1.4, 1.71, 0), .065, BRASS, 8, 6); [stone(m, (s*1.4+.10*cos(a), .02, .10*sin(a)), (.15, .12, .14), i) for i, a in enumerate((.5, 2.6, 4.6))]
    y = lambda x: 1.62-.27*(1-(x/1.4)**2); m.tube([(x, y(x), 0) for x in np.linspace(-1.4, 1.4, m.n(15, 8))], .011, P.twine, sides=4, taper=False)
    for i in range(7):
        x = -1.4+2.8*(i+.5)/7; a, b = x-.155, x+.155; k = .05*(1 if i % 2 else -1); p = [V(a, y(a), 0), V(b, y(b), 0), V((a+x)/2, y(x)-.17, k), V((b+x)/2, y(x)-.17, k*.4), V(x, y(x)-.35, k*.2)]; n = unit_(np.cross(p[2]-p[0], p[1]-p[0])); n *= np.sign(n[2]); T = [(0, 1, 2), (1, 3, 2), (2, 3, 4)]
        for s in (1, -1): m.raw(np.array(p)+n*s*.004, np.tile(n*s, (5, 1)), T, cols[i % 5], ao=.2); m.raw(np.array([p[0], p[1], p[0]-Y*.035, p[1]-Y*.035])+n*s*.006, np.tile(n*s, (4, 1)), [(0, 1, 2), (1, 3, 2)], WHITE, ao=.1)
def flowerbed(m):
    """A raised bed, full to the edges."""
    m.ao_reach = .25; rr = random.Random(4)
    for s in (-1, 1):
        for i, y in enumerate((.065, .185)): slab(m, (0, y, s*.42), (1.6, .115, .055), P.woodDark if i == 0 else mix(P.woodDark, P.woodLight, .35), .018, seed=i+s, long=2, dirt=.2); slab(m, (s*.77, y, 0), (.055, .115, .79), P.woodDark if i == 0 else mix(P.woodDark, P.woodLight, .35), .018, seed=i+s+7, caps=False, dirt=.2)
        for t in (-1, 1): slab(m, (s*.765, .14, t*.415), (.10, .29, .10), P.woodLight, .02)
    slab(m, (0, .20, 0), (1.48, .07, .78), mix(P.soil, DARK, .35), .01, var=0, pale=0)
    spots = [(x+rr.uniform(-.05, .05), z+rr.uniform(-.04, .04)) for x in (-.60, -.30, 0, .30, .60) for z in (-.23, .02, .26)]
    for i, (x, z) in enumerate(spots):
        if m.q < 1 and i % 5 == 4: continue   # fewer flowers far away
        if i % 2 == 0 or m.q == 1: clump(m, (x, .27, z), (.15, .10, .13), LEAF2 if i % 2 else LEAF, i, 6, 4)
        h = .46+.12*(z < 0)+rr.uniform(-.03, .05)-.08*(z > .2); c = V(x+rr.uniform(-.03, .03), h, z+.02)
        if i % 3 == 1:   # a tulip
            col = PETALS[(i//3) % 3]; m.lathe([(0, -.05), (.040, -.03), (.052, .01), (.040, .055), (.026, .04), (0, .0)] if m.q == 1 else [(0, -.05), (.052, -.005), (.040, .055), (0, .02)], lambda p, n, col=col: mixc(col, sh(col, 1.3), sstep(h, h+.05, p[:, 1])), c=c, seg=7, ao=.3)
        else: bloom(m, c, (rr.uniform(-.25, .25), 1, .55), .085, PETALS[(i*2+1) % 5], P.woodDark if i % 4 == 0 else P.uiStar, n=6, two=m.q == 1, seed=i)
        m.tube([(x, .24, z), tuple(c-Y*.03)], .010, LEAF, sides=3, taper=False, caps=False, ao=.4)
def scarecrow(m):
    """A patched shirt, a sack for a head and a stitched-on smile. The robin is not scared at all."""
    m.ao_reach = .25; SACK = mix(P.straw, P.path, .35)
    pole(m, (0, 0, 0), (0, 1.2, -.01), .055, .05, toned(P.woodDark, V(0, .6, 0), Y, .6, 1, dirt=.3), seg=8); spar(m, (-.62, 1.17, 0), (.62, 1.19, 0), .06, .06, P.woodDark)
    shirt = un([rbox((0, 1.0, 0), (.19, .27, .115), .09), cone((-.12, 1.17, 0), (-.50, 1.13, .01), .105, .085), cone((.12, 1.17, 0), (.50, 1.15, .01), .105, .085), ell((0, .78, 0), (.22, .08, .14))], .06)
    m.sdf(shirt, (-.64, .66, -.18), (.64, 1.32, .18), .016, 560, lambda p, n: mixc(P.barnRed, mix(P.barnRed, '#ffffff', .25), .6*sstep(.2, .6, np.sin(p[:, 1]*30))*(np.abs(p[:, 0]) < .3)), ao=.8)
    for x, y, s, r, col in ((.10, .90, .066, .2, P.enamelTrim), (-.09, 1.06, .056, -.15, P.uiStar)): decal(m, [(a*cos(r)-b*sin(r), a*sin(r)+b*cos(r)) for a, b in ((-s, -s), (s, -s), (s, s), (-s, s))], (x, y, .124), Z, col, ao=.1); [ribbon(m, [(x+q*s*.55, y+e*s-.014), (x+q*s*.55, y+e*s+.014)], .007, (0, 0, .128), Z, P.enamel, ao=0) for e in (-1, 1) for q in (-1, 0, 1)] if m.q == 1 else None
    straw_wisps(m, [((-.59, 1.13, .01), (.02, .04, .04)), ((.59, 1.15, .01), (.02, .04, .04)), ((0, .72, 0), (.17, .02, .09)), ((0, 1.31, .03), (.10, .02, .08))], m.n(14, 6), .19, .011, 1)
    hd = un([ell((0, 1.50, .01), (.175, .185, .165)), ell((0, 1.335, .0), (.07, .05, .07))], .05); m.sdf(hd, (-.22, 1.26, -.2), (.22, 1.72, .22), .015, 380, lambda p, n: mixc(np.clip(hexc(SACK)*(1+.05*np.sin(p[:, 0]*120)*np.sin(p[:, 1]*120))[:, None], 0, 1), P.chickenComb, .45*np.maximum(*[np.clip(1-np.linalg.norm((p-V(s*.105, 1.455, .13))/V(.05, .04, .06), axis=1), 0, 1)**.6 for s in (-1, 1)])))
    m.tube([(.075*cos(a), 1.335, .075*sin(a)) for a in np.linspace(0, 2*pi, m.n(9, 7))], .016, P.twine, sides=4, taper=False, caps=False)
    for s in (-1, 1): c = onto(hd, s*.066, 1.525, .5); m.ball(c, (.032, .034, .016), P.uiInk, 10, 6, ao=0); m.q == 1 and m.ball(c+V(-.009, .011, .014), (.008, .008, .004), '#ffffff', 5, 3, ao=0)
    m.prism([(-.022, -.014), (.022, -.014), (0, .026)], 0, .016, P.carrot, at=tuple(onto(hd, 0, 1.478, .5)), ao=0); sm = [onto(hd, x, 1.418+4.6*x*x, .5) for x in np.linspace(-.085, .085, m.n(9, 5))]; m.tube(sm, .007, P.barnRoof, sides=4, taper=False, ao=0); [m.tube([q-Y*.014, q+Y*.014+Z*.002], .005, P.barnRoof, sides=3, taper=False, ao=0) for q in (sm[1:-1:2] if m.q == 1 else [])]
    for prof, col in (([(.20, -.012), (.30, -.035), (.315, -.022), (.22, .012), (.165, .022), (.160, .07), (.145, .15), (.09, .185), (0, .19)], lambda p, n: mixc(P.straw, P.strawDark, .45*(np.sin(np.hypot(p[:, 0], p[:, 2])*70) > 0))), ([(.168, .022), (.172, .03), (.166, .068), (.160, .070)], P.barnRed)): m.lathe(prof, col, c=(0, 1.645, -.01), seg=16, rot=(-.10, 0, .06), smooth=.9, ao=.5)
    b = V(.43, 1.31, .01); m.ball(b, (.048, .052, .062), mix(P.woodDark, P.soil, .4), 8, 6, ao=.2); m.ball(b+V(0, -.004, .024), (.038, .040, .044), P.carrotDark, 8, 6, ao=0); m.ball(b+V(0, .05, .028), (.036, .034, .036), mix(P.woodDark, P.soil, .4), 8, 6, ao=0); m.tube([b+V(0, 0, -.04), b+V(0, .015, -.13)], .014, P.woodDark, sides=4, ao=0); m.tube([b+V(0, .048, .06), b+V(0, .044, .088)], [.010, .003], P.uiStar, sides=4, taper=False, ao=0); [m.ball(b+V(s*.024, .058, .052), .007, P.uiInk, 5, 3, ao=0) for s in ((-1, 1) if m.q == 1 else ())]
def windmill(m):
    """A white mill on a stone foot. Its sails are a separate model."""
    m.ao_reach = .3; m.lathe([(.46, 0), (.45, .20), (.40, .24)], mix(STONE, P.woodDark, .3), seg=12, smooth=.5, ao=.4)
    for i in range(m.n(13, 8)): a = 2*pi*i/m.n(13, 8)+.12; stone(m, (.46*cos(a), .08, .46*sin(a)), (.26, .30, .26), i)
    prof = [(.425, .22), (.375, .72), (.335, 1.22), (.30, 1.74), (.285, 1.98)]
    m.lathe(prof, lambda p, n: mixc(WHITE, P.path, .12*sstep(.6, .2, p[:, 1])), seg=12, smooth=2, ao=.35)
    for y, r in ((.72, .385), (1.22, .345), (1.98, .30)): m.lathe([(r*.96, -.028), (r+.015, -.02), (r+.015, .02), (r*.96, .028)], P.woodDark if y < 1.9 else WHITE, c=(0, y, 0), seg=12, smooth=2)
    m.lathe([(.28, -.02), (.375, -.03), (.385, 0), (.33, .16), (.22, .34), (.09, .47), (0, .50)], lambda p, n: mixc(REDROOF, sh(P.barnRed, 1.08), .6*(np.sin(p[:, 1]*52) > 0)), c=(0, 2.04, 0), seg=m.n(12, 8), smooth=.9); m.ball((0, 2.56, 0), .045, BRASS, 8, 6); pole(m, (0, 2.05, .20), (0, 2.05, .38), .055, .045, P.woodDark, seg=8)
    z = .405; arch = [(-.115, 0), (.115, 0), (.115, .28)]+[(.115*cos(t), .28+.11*sin(t)) for t in np.linspace(.4, pi-.4, 5)]+[(-.115, .28)]; q = Model('t', m.q); q.prism(arch, 0, .03, P.enamelTrim); t = q.parts[0]; R = rotm(-.10, 0, 0); m.raw(t['p']@R.T+V(0, .22, z-.02), t['n']@R.T, t['t'], P.enamelTrim); bend(m, [tuple(R@V(x, y, .02)+V(0, .22, z-.02)) for x, y in [(-.14, 0), (-.14, .28)]+[(.14*cos(t), .30+.13*sin(t)) for t in np.linspace(pi-.4, .4, m.n(5, 3))]+[(.14, .28), (.14, 0)]], .04, .04, WHITE, r=.01, back=-Z, ao=.4); m.ball((.07, .38, z+.0), .016, BRASS, 5, 4); slab(m, (0, .06, .56), (.38, .12, .20), sh(STONE, 1.15), .025)
    for y, r, a in ((1.0, .352, 0), (1.50, .312, 0), (1.0, .352, pi/2), (1.5, .312, -pi/2), (1.0, .352, pi)): R = rotm(0, a, 0)@rotm(-.08, 0, 0); n = R@Z; c = n*r*.93+Y*y; decal(m, oval(.085, .105, m.n(12, 7)), c, n, WHITE, thick=.016); decal(m, oval(.062, .082, m.n(12, 7)), c+n*.016, n, GLASS); U = R@X; [m.raw(*_flat(c+n*.024, d, e, n), [(0, 1, 2), (0, 2, 3)], WHITE, ao=0) for d, e in ((U*.062, Y*.008), (Y*.082, U*.008))]
def _flat(c, d, e, n): return np.array([c-d-e, c+d-e, c+d+e, c-d+e]), np.tile(n, (4, 1))
def windmillSails(m):
    """Four lattice sails with a strip of canvas on each, about the hub."""
    m.ground = False; m.ao_reach = .1
    for i in range(4):
        B = rotm(0, 0, i*pi/2); q = lambda x, y, z=0: B@V(x, y, z); cb_ = lambda c, size, col, **k: slab(m, q(*c), size, col, .010, B=B, pale=0, **k)
        cb_((0, .49, 0), (.045, .95, .045), P.woodDark, axis=1, caps=1); cb_((.19, .60, .0), (.022, .68, .022), WHITE, axis=1)
        for y in (.27, .43, .59, .75, .93) if m.q == 1 else (.27, .93): cb_((.095, y, 0), (.20, .022, .020), WHITE, axis=0, caps=False)
        g = lambda z: [[q(x, y, z) for x in (.025, .115)] for y in (.28, .92)]; m.sheet(g(.014), P.barnRed if i % 2 == 0 else mix(P.straw, WHITE, .4), .008, ao=.2)
    m.lathe([(.085, -.05), (.10, 0), (.07, .055), (0, .075)], BRASS, seg=m.n(12, 8), rot=(pi/2, 0, 0), smooth=1.2, ao=.2)
def picnicTable(m):
    """Checked cloth, a jug of flowers, room for everyone."""
    m.ao_reach = .3
    for i in range(5): slab(m, (0, .62, -.32+i*.16), (1.4, .06, .148), P.woodLight, .018, seed=i, long=2)
    for s in (-1, 1):
        for j in (-1, 1): slab(m, (0, .38, s*.62+j*.072), (1.4, .05, .135), P.woodLight, .018, seed=j+s*4+9, long=2)
        for x in (-.52, .52): spar(m, (x, 0, s*.42), (x, .60, s*.16), .08, .09, P.woodDark, r=.018, up=Z, dirt=.2, caps=-1)
    for x in (-.52, .52): slab(m, (x, .325, 0), (.07, .08, 1.40), P.woodDark, .018); slab(m, (x, .565, 0), (.07, .06, .72), P.woodDark, .015)
    c = .115; n = m.n(5, 4); xs = [(-n/2+i)*c*(1 if m.q == 1 else 1.25) for i in range(n+1)]; zs = np.linspace(-.41, .41, 8); cl = [WHITE, mix(P.barnRed, WHITE, .45), P.barnRed]
    for i in range(n):
        for j in range(7): k = (i % 2)+(j % 2); m.raw(np.array([(xs[i], .657, zs[j]), (xs[i+1], .657, zs[j]), (xs[i+1], .657, zs[j+1]), (xs[i], .657, zs[j+1])]), np.tile(Y, (4, 1)), [(0, 1, 2), (0, 2, 3)], cl[k], ao=.5)
        for s in (-1, 1): z = s*.414; m.raw(np.array([(xs[i], .657, z), (xs[i+1], .657, z), (xs[i+1], .545, z+s*.012), (xs[i], .545, z+s*.012)]), np.tile(V(0, .1, s), (4, 1)), [(0, 1, 2), (0, 2, 3)], cl[(i % 2)+1], ao=.3)
    j = V(0, .658, -.05); m.lathe([(.048, 0), (.064, .03), (.062, .07), (.044, .115), (.052, .145), (.046, .145), (.038, .12)], lambda p, n: mixc(P.enamelTrim, WHITE, (p[:, 1] > .72)*(p[:, 1] < .735)), c=j, seg=12); m.tube([j+V(.055, .12, 0), j+V(.10, .115, 0), j+V(.105, .06, 0), j+V(.06, .035, 0)], .010, P.enamelTrim, sides=5, taper=False); clump(m, j+Y*.175, (.075, .05, .07), LEAF, 2, 7, 4)
    rr = random.Random(1); [bloom(m, j+V(.065*cos(a), .215+.03*(i == 0), .06*sin(a)), (cos(a)*.6, 1, sin(a)*.6), .045, PETALS[i % 5], seed=i) for i, a in enumerate(np.linspace(0, 5.2, m.n(5, 3)))]

# ---- mucking out and sweeping ---------------------------------------------------------------------
POO = mix(P.soil, sh(P.woodDark, .55), .42)
def muckPile(m):
    """It is what it is: three soft coils and a tip, with a straw stuck in."""
    f = un([ell((0, .065, 0), (.255, .085, .225)), ell((.015, .145, -.01), (.185, .068, .165)), ell((-.01, .212, .005), (.115, .055, .105)), cone((-.01, .24, .005), (.03, .315, .01), .052, .012)], .028)
    m.sdf(f, (-.3, .004, -.27), (.3, .36, .27), .020, 520, lambda p, n: mixc(mixc(POO, sh(POO, .8), sstep(.1, -.4, n[:, 1])), sh(P.soil, 1.02), .7*sstep(.45, .95, n[:, 1]))); m.tube([(.10, .10, .12), (.22, .20, .20)], .006, P.straw, sides=4, taper=False); m.tube([(-.14, .12, .08), (-.25, .17, .10)], .006, P.straw, sides=4, taper=False)
def muckShovel(m):
    """Ash handle, a grip to hold, a broad dished blade. It stands along +y with the blade down."""
    m.ground = False; pole(m, (0, .20, 0), (0, 1.22, 0), .028, .025, sh(P.woodLight, 1.1), seg=8, ao=.25); pole(m, (-.085, 1.255, 0), (.085, 1.255, 0), .028, .028, P.barnRed, seg=8); pole(m, (0, 1.18, 0), (0, 1.24, 0), .036, .036, P.woodDark, seg=8)
    M0, M1 = P.scoopMetalDark, P.scoopMetal; pole(m, (0, .20, -.002), (0, .42, 0), .042, .034, M0, seg=8); hw = lambda t: .125*(1 if t < .72 else (1-((t-.72)/.28)**2*.45)); g = [[(u*hw(t), .25-.30*t, .030*(u*u)*(1-t*.3)-.012+.012*t) for u in np.linspace(-1, 1, m.n(5, 3))] for t in np.linspace(0, 1, m.n(6, 4))]; m.sheet(g, lambda p, n: mixc(M0, sh(M1, 1.25), sstep(.06, -.04, p[:, 1])), .014, ao=.4); slab(m, (0, .255, 0), (.25, .02, .045), M0, .006, var=0, pale=0)
def sweepCup(m):
    """A dropped paper cup, lying on its side: red, with a white band and rim."""
    R = rotm(0, -.35, 1.3); c = V(0, .09, 0)
    def paint(p, n): y = ((p-c)@R)[:, 1]; return mixc(mixc(P.barnRed, WHITE, (y > -.022)*(y < .032)), mix(WHITE, P.path, .12), y > .09)
    m.lathe([(0, -.10), (.062, -.10), (.0665, -.03), (.0700, .03), (.0705, .031), (.087, .096), (.094, .098), (.094, .107), (.086, .107)], paint, c=c, rot=(0, -.35, 1.3), seg=14, smooth=.7)
    m.lathe([(.086, .107), (.078, .09), (.06, -.04), (0, -.04)], mix(P.woodDark, WHITE, .35), c=c, rot=(0, -.35, 1.3), seg=14, smooth=.7)
def sweepPaper(m):
    """A crumpled ball of paper."""
    f = ell((0, .098, 0), (.155, .098, .108)); m.sdf(lambda p: f(p)+np.abs(wob(p, 23, 2))*.030-np.abs(wob(p, 41, 5))*.016, (-.19, 0, -.14), (.19, .22, .14), .015, 260, lambda p, n: mixc(WHITE, mix(P.scoopMetal, WHITE, .4), .8*sstep(.2, .8, np.abs(wob(p, 41, 5)))))
def sweepWrapper(m):
    """A sweet wrapper, both ends twisted."""
    R = rotm(0, -.28, 0); at = lambda *a: R@V(*a); slab(m, at(0, .053, 0), (.21, .086, .14), P.enamelTrim, .034, B=R, var=0, pale=0, long=2); bend(m, [at(0, .0975*1-.001, -.072), at(0, .0975, .072)], .045, .004, WHITE, across=R@X, r=.001, ao=0)
    for s in (-1, 1):
        n = m.n(8, 5); P_ = [at(s*.10, .055, 0)]+[at(s*(.185+.018*(i % 2)), .055+.058*sin(2*pi*i/n), .060*cos(2*pi*i/n)) for i in range(n)]; T = [(0, 1+i, 1+(i+1) % n) for i in range(n)]; N = [at(0, 1, 0)]+[unit_(at(s*-.3, sin(2*pi*i/n), cos(2*pi*i/n))) for i in range(n)]
        m.raw(np.array(P_), np.array(N), T, lambda p, k: mixc(P.enamelTrim, P.waterLight, sstep(.13, .20, np.abs((p@R)[:, 0])))); m.raw(np.array(P_), np.tile(at(s, 0, 0), (n+1, 1)), T, P.water, ao=.2); m.ball(tuple(at(s*.112, .055, 0)), (.018, .026, .026), P.enamelTrim, 7, 5)
def sweepBrush(m):
    """The hand brush. Its bristles rest on the ground along z; the handle leans back to the left."""
    m.ao_reach = .12; slab(m, (-.065, .085, 0), (.115, .062, .355), P.woodLight, .024, long=2, var=0)
    n = m.n(11, 6)
    for i in range(n): z = (i/(n-1)-.5)*.33; spar(m, (-.045, .070, z), (.052+.006*(i % 2), .010, z*1.06), .031*11/n, .040, mix(P.straw, P.strawDark, .7*(i % 2)), r=.006, var=.03, caps=1, taper=1.12)
    slab(m, (-.022, .080, 0), (.030, .060, .362), P.enamelTrim, .010, var=0, pale=0)
    d = unit_(V(-sin(1.04), cos(1.04), 0)); b = V(-.09, .105, 0); pole(m, b-d*.01, b+d*.31, .036, .027, toned(P.woodLight, b, d, .3, 3), seg=9); pole(m, b+d*.28, b+d*.39, .035, .039, P.barnRed, seg=9); m.ball(tuple(b+d*.395), .038, P.barnRed, 9, 6)
def sweepPan(m):
    """The dustpan: a wide lip towards the brush, raised sides, a long grip."""
    m.ao_reach = .14; BL = P.enamelTrim; B2 = mix(BL, P.water, .45)
    g = [[(x, .012+.010*((x+.29)/.52)**2, (.34+(.22-.34)*(x+.29)/.52)*v) for v in np.linspace(-1, 1, m.n(5, 3))] for x in np.linspace(-.29, .23, m.n(4, 2))]; m.sheet(g, BL, .018)
    for s in (-1, 1): bend(m, [(-.28, .022, s*.336), (-.10, .050, s*.298), (.23, .085, s*.222)], .026, .05, B2, r=.010); bend(m, [(.0, .035, s*.275), (.23, .060, s*.222)], .024, .09, B2, r=.010)
    slab(m, (.232, .075, 0), (.034, .13, .455), B2, .014, axis=2, var=0, pale=0); slab(m, (-.280, .016, 0), (.030, .014, .676), P.scoopMetal, .005, axis=2, var=0, pale=0)
    d = unit_(V(sin(1.38), cos(1.38), 0)); b = V(.24, .105, 0); pole(m, b-d*.01, b+d*.30, .034, .032, BL, seg=9); pole(m, b+d*.22, b+d*.385, .040, .046, B2, seg=9); m.ball(tuple(b+d*.385), (.044, .044, .044), B2, 9, 6)
def gravelChip(m):
    """One small flat pebble; the path draws a handful."""
    m.ground = False; m.coats = ['dark', 'pale']; m.ball((0, 0, 0), (.034, .007, .016), [sh(P.path, .86), sh(P.path, 1.25)], 7, 4, ao=0); q = m.parts[-1]; q['t'] = np.asarray(q['t'])[(q['n'][q['t']][:, :, 1] > -.3).all(1)]

MODELS = {f.__name__: f for f in (
    barn, office, gateArch, gateDoor, valueBox, farmCoin, eggStall, stallSun, stallClover, eggCarton,
    coopHouse, nestBox, nestEggs, hutch, goatRocks, penTrough, troughWater, troughFeed, feedPan,
    emptyPenSign, expansionPlot, duckPond, sweepBot, litterBin, farmBench, bunting, flowerbed, scarecrow, windmill, windmillSails, picnicTable,
    muckPile, muckShovel, sweepCup, sweepPaper, sweepWrapper, sweepBrush, sweepPan, gravelChip,
    fencePost, fenceRail, picketPost, picketRail, picket, wirePost, wireRail, wirePanel, penGate)}
if __name__ == '__main__': build(MODELS)

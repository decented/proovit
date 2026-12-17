"""
Models that only ever sit for a photograph: what the flat picture games need
and the farm does not already have. `art/photo.mjs` photographs them.

Run:  bash art/build.sh flat.py [names...]   (writes art/flat/<name>.json, which the game never loads)

A vessel in the flat games is as wide and as deep as its load needs, so one
photograph has to serve every size. These are therefore long vessels: round
corners, and between them a straight stretch that is the same all the way
along. The game keeps the corners as they are and repeats or draws out the
stretch. The second level of detail here is not a light version. It is the
near wall on its own, for the picture that stands in front of the pieces.
"""
import kit
from kit import *
from rooms import *
from rooms import welly, unit_rows, stalk, kernel, pellet, PALE_STRAW, METAL, METAL_DK, PALE
from buildings import slab, spar, bend, unit_, toned, disc, heart, decal, straw_wisps, strap, stone, WHITE, IRON, BRASS, DARK, LEAF, LEAF2, X, Y, Z, muckPile

OUT = os.path.join(ROOT, 'art/flat')

# ---- long vessels ----------------------------------------------------------------
def track(w, d, r, off=0., k=12, nx=12, nz=8, dense=1):
    """Round-cornered outline, w by d, corner radius r, pushed out by `off`: points and outward directions, from the near left corner round."""
    P_, N_ = [], []; hx, hz = w/2-r, d/2-r
    arcs = [((-hx, hz), pi, pi/2, (1, 0), 2*hx, nx), ((hx, hz), pi/2, 0, (0, -1), 2*hz, nz), ((hx, -hz), 0, -pi/2, (-1, 0), 2*hx, nx), ((-hx, -hz), -pi/2, -pi, (0, 1), 2*hz, nz)]
    for (cx, cz), a0, a1, (tx, tz), L, n in arcs:
        for a in np.linspace(a0, a1, k+1): P_.append((cx+(r+off)*cos(a), cz+(r+off)*sin(a))); N_.append((cos(a), sin(a)))
        ex, ez = P_[-1]
        for i in range(1, n): P_.append((ex+tx*L*i/n, ez+tz*L*i/n)); N_.append(N_[-1])
    return np.array(P_), np.array(N_)
def sweep(m, w, d, r, prof, paint, zone='', ao=1., smooth=.6, **g):
    """A wall: the profile [(out, up), ...] carried round the outline. Listed bottom to top it faces outwards, top to bottom inwards."""
    pr = [V(*q) for q in prof]; runs = [[pr[0]]]
    for i in range(1, len(pr)):
        runs[-1].append(pr[i])
        if i < len(pr)-1:
            a, b = pr[i]-pr[i-1], pr[i+1]-pr[i]
            if abs((math.atan2(b[1], b[0])-math.atan2(a[1], a[0])+pi) % (2*pi)-pi) > smooth: runs.append([pr[i]])
    for run in runs:
        P_, N_, T_ = [], [], []; k = len(run)
        for i, q in enumerate(run):
            t = run[min(i+1, k-1)]-run[max(i-1, 0)]; L = math.hypot(*t) or 1; o, n = track(w, d, r, q[0], **g); c = len(o)
            P_ += [(x, q[1], z) for x, z in o]; N_ += [(nx*t[1]/L, -t[0]/L, nz*t[1]/L) for nx, nz in n]
        for i in range(k-1):
            for j in range(c): a, b = i*c+j, i*c+(j+1) % c; T_ += [(a, b, a+c), (b, b+c, a+c)]
        m.raw(np.array(P_), np.array(N_), T_, paint, ao=ao, zone=zone)
def floor(m, w, d, r, off, y, paint, ao=.8, nx=26, nz=18):
    """The inside bottom, as a fine grid so shade and weave can be painted on it."""
    off += .022; y -= .004; hx, hz, rr = w/2+off, d/2+off, r+off; P_ = []
    for i in range(nx+1):
        x = -hx+2*hx*i/nx; e = max(0, abs(x)-(hx-rr)); lim = hz-rr+math.sqrt(max(0, rr*rr-e*e))
        for j in range(nz+1): P_.append((x, y, -lim+2*lim*j/nz))
    m.raw(np.array(P_), np.tile(Y, (len(P_), 1)), [t for i in range(nx) for j in range(nz) for a in (i*(nz+1)+j,) for t in ((a, a+1, a+nz+1), (a+1, a+nz+2, a+nz+1))], paint, ao=ao)
def rimloop(m, w, d, r, y, rx, ry, paint, zone='near', sides=10, **g): loop(m, [V(x, y, z) for x, z in track(w, d, r, **g)[0]], rx, ry, paint, sides, ao=.35); m.parts[-1]['z'] = zone_(m, zone)
def zone_(m, z):
    if z not in m.zones: m.zones.append(z)
    return m.zones.index(z)
def lipped(m, y, z, cut_): m.extra.update(lip=[0, y, z], cut=cut_); m.ao_reach = .22

WILLOW = (mix(P.woodLight, P.woodDark, .20), mix(P.woodDark, P.woodLight, .42), mix(P.woodLight, '#ffffff', .10), mix(P.woodDark, P.woodLight, .25), mix(P.woodLight, P.woodDark, .35))
STEP = .05  # half a weave: one stake and the gap beside it
def woven(m, w, d, r, H, lean, rows, tones=WILLOW):
    """Rods over and under their stakes, the stakes STEP apart on every straight, so the weave can be repeated."""
    k = max(2, round(r*pi/2/STEP/2)*2); nx, nz = round((w-2*r)/STEP/2)*2, round((d-2*r)/STEP/2)*2; fine = 4
    base, n = track(w, d, r, 0, k*fine, nx*fine, nz*fine); c = len(base); phase = np.arange(c)/fine*pi
    for i in range(rows):
        y0, y1 = H*i/rows, H*(i+1)/rows; P_, N_, T_ = [], [], []; e = 7
        for j in range(c):
            s = cos(phase[j]+i*pi); out = .017*s; nrm = V(n[j][0], 0, n[j][1])
            for q in range(e): th = pi*q/(e-1); y = (y0+y1)/2-(y1-y0)*.56*cos(th); o = lean*(y/H-1)+out+.020*sin(th); P_.append(V(base[j][0], 0, base[j][1])+nrm*o+Y*y); N_.append(unit_(nrm*(sin(th)+.15)+Y*-cos(th)))
        for j in range(c):
            for q in range(e-1): a, b = j*e+q, ((j+1) % c)*e+q; T_ += [(a, b, a+1), (b, b+1, a+1)]
        tone = tones[i % len(tones)]; m.raw(np.array(P_), np.array(N_), T_, (lambda t: lambda p, n: mixc(sh(t, .80), t, sstep(-.5, .4, n[:, 1])))(tone), ao=.9, zone='near')
def plait(m, path, closed, r, turns, tones, zone='near'):
    """Two strands twisted round one another along a path: `turns` full twists over the whole length."""
    path = [V(*p) for p in path]; n = len(path); s_ = np.cumsum([0]+[np.linalg.norm(path[(i+1) % n]-path[i]) for i in range(n-1)]); s_ = s_/(s_[-1]+(np.linalg.norm(path[0]-path[-1]) if closed else 0))
    for k in range(2):
        q = []
        for i, c in enumerate(path):
            d = unit_(path[(i+1) % n]-path[i-1]) if closed or 0 < i < n-1 else unit_(path[min(i+1, n-1)]-path[max(i-1, 0)]); a = unit_(np.cross(d, V(.02, .05, 1) if abs(d[2]) < .8 else Y)); b = np.cross(d, a); th = s_[i]*turns*2*pi+k*pi; q.append(c+(a*cos(th)+b*sin(th))*r*.62)
        if closed: loop(m, q, r*.86, r*.80, tones[k], 8, ao=.4)
        else: m.tube(q, r*.84, tones[k], sides=8, taper=False, ao=.4)
        m.parts[-1]['z'] = zone_(m, zone)
def even(path, step):
    """The same path with its points an equal step apart, so a twist or a bend runs evenly along it."""
    path = np.array(path, float); s_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); u = np.linspace(0, s_[-1], max(2, round(s_[-1]/step)+1)); return [V(*[np.interp(t, s_, path[:, i]) for i in range(3)]) for t in u]
PLAIT = (mix(P.woodDark, P.woodLight, .12), mix(P.woodLight, '#ffffff', .05))
def basket(m):
    """The farm's willow basket, made long, with a plaited handle standing behind."""
    w, d, r, H = 1.50, .86, .30, .30; lipped(m, H+.03, d/2-.035, d/2-r); INSIDE = mix(P.woodDark, DARK, .62)
    woven(m, w, d, r, H, .065, 5); g = dict(k=12, nx=18, nz=6)
    sweep(m, w, d, r, [(-.03, H), (-.055, H*.5), (-.10, .05)], lambda p, n: mixc(INSIDE, mix(P.woodDark, DARK, .30), sstep(.1, H, p[:, 1])), ao=.5, **g)
    floor(m, w, d, r, -.09, .05, lambda p, n: mixc(INSIDE, sh(INSIDE, .86), .5+.5*np.sin(p[:, 0]/STEP*pi)*np.sin(p[:, 2]/STEP*pi)), nx=64, nz=40)
    n = 15; path, _ = track(w, d, r, -.005, 24, 18*4, 12*4); per = 2*(w-2*r)+2*(d-2*r)+2*pi*r; plait(m, [V(x, H+.012, z) for x, z in path], True, .034, round(per/(STEP*2)), PLAIT)
    hz = -d/2+.13; hx, top = w/2-.045, .40; q = .24
    arch = [V(-hx, H-.06, hz), V(-hx, H+top-q, hz)]+[V(-hx+q-q*cos(a), H+top-q+q*sin(a), hz) for a in np.linspace(0, pi/2, 12)[1:]]; arch += [V(x, H+top, hz) for x in np.linspace(-hx+q, hx-q, 40)[1:-1]]+[V(-p[0], p[1], p[2]) for p in arch[::-1]]
    arch = even(arch, .018); L = sum(np.linalg.norm(b-a) for a, b in zip(arch, arch[1:])); plait(m, arch, False, .036, round(L/(STEP*2)), PLAIT, zone='')

def near(m, f):
    """Everything `f` adds belongs to the near wall."""
    k = len(m.parts); f(); i = zone_(m, 'near')
    for q in m.parts[k:]: q['z'] = i
def arch(m, x, z, y, top, q, r, paint, grip=None):
    """A wire handle standing up behind: straight along the top, so its wooden grip can be any length."""
    a = [V(-x, y, z), V(-x, y+top-q, z)]+[V(-x+q-q*cos(t), y+top-q+q*sin(t), z) for t in np.linspace(0, pi/2, 10)[1:]]; a += [V(-p[0], p[1], p[2]) for p in a[::-1]]
    m.tube(a, r, paint, sides=8, taper=False, ao=.2)
    if grip: L = x-q-.02; m.tube([V(t, y+top, z) for t in np.linspace(-L, L, 9)], [.020]+[.031]*7+[.020], grip, sides=10, taper=False, ao=.2)
def bowl(m):
    """The teal enamel feeding bowl: cream inside, one painted line, a fat rolled rim."""
    w, d, r, H = 1.50, .90, .44, .29; lipped(m, H+.02, d/2-.045, 0); g = dict(k=26, nx=4, nz=2); BLUE, DEEP = P.bowlEnamel, P.bowlEnamelDark; line = lambda y: np.exp(-((y-H*.72)/.010)**2)
    near(m, lambda: sweep(m, w, d, r, [(-.16, 0), (-.13, .012), (-.115, .05), (-.085, .12), (-.045, .20), (-.01, H)], lambda p, n: mixc(mixc(DEEP, BLUE, sstep(.01, .14, p[:, 1])), '#ffffff', .18*sstep(.16, H, p[:, 1])), **g))
    near(m, lambda: sweep(m, w, d, r, [(-.155, 0), (-.150, .030), (-.128, .034)], DEEP, **g))
    sweep(m, w, d, r, [(-.035, H), (-.06, H*.72), (-.10, H*.4), (-.16, .10), (-.24, .075)], lambda p, n: mixc(mixc(mix(P.enamel, BLUE, .34), mix(P.enamel, BLUE, .12), sstep(H, .06, p[:, 1])), BLUE, line(p[:, 1])), ao=.5, **g)
    floor(m, w, d, r, -.235, .075, mix(P.enamel, BLUE, .10), ao=.5); rimloop(m, w, d, r, H, .032, .028, lambda p, n: mixc(DEEP, mix(BLUE, '#ffffff', .40), sstep(.35, 1, n[:, 1])), **g)
def pailed(m, skin, skin_dk, rim, band, inside, bands, glaze=.12):
    w, d, r, H = 1.50, .84, .36, .31; lipped(m, H+.018, d/2-.04, 0); g = dict(k=22, nx=6, nz=2); at = lambda y: -.075*(1-y/H)
    near(m, lambda: sweep(m, w, d, r, [(-.10, 0), (-.078, .014), (at(.06), .06), (at(.16), .16), (at(H), H)], polished(skin, skin_dk, 0, .14, glaze), **g))
    for y, b in bands: near(m, lambda y=y, b=b: sweep(m, w, d, r, [(at(y-b)+.001, y-b), (at(y)+.012, y-b*.4), (at(y)+.012, y+b*.4), (at(y+b)+.001, y+b)], band, smooth=3, ao=.3, **g))
    sweep(m, w, d, r, [(-.018, H), (-.045, H*.6), (-.09, .05)], lambda p, n: mixc(inside, mix(inside, '#1c2a30', .30), sstep(H*.95, .08, p[:, 1])), ao=.5, **g); floor(m, w, d, r, -.085, .05, mix(inside, '#1c2a30', .18), ao=.7)
    rimloop(m, w, d, r, H, .026, .024, lambda p, n: mixc(sh(rim, .78), mix(rim, '#ffffff', .30), sstep(-.1, 1, n[:, 1])), **g); x = w/2-.07; z = -d/2+.16
    arch(m, x, z, H-.02, .40, .26, .0125, METAL_DK, mixcol_wood)
    for s in (-1, 1): slab(m, (s*(x+.012), H+.005, z), (.050, .085, .090), METAL_DK, .014, var=0, pale=0)
mixcol_wood = lambda p, n: mixc(sh(P.woodDark, .86), mix(P.woodDark, P.woodLight, .45), sstep(-.5, .8, n[:, 1]))
def bucket(m):
    """A tin bucket: two rolled bands, a wire handle with a wooden grip."""
    pailed(m, METAL, METAL_DK, sh(METAL, 1.14), METAL_DK, mix(METAL_DK, P.uiInk, .50), ((.085, .020), (.215, .020)))
def pail(m):
    """The kitchen's enamel pail: cream, with a blue band and a blue rim."""
    pailed(m, mix(P.enamel, '#ffffff', .5), mix(P.enamel, P.enamelTrim, .12), P.enamelTrim, P.enamelTrim, mix(P.enamelTrim, P.uiInk, .30), ((.232, .038),), .3)
def trough(m):
    """The wooden drinking trough: two boards a side, leaning out, held by end boards with feet."""
    w, d, H = 1.50, .84, .34; lipped(m, H+.012, d/2-.055, d/2-.16); WOOD, PALE_ = mix(P.woodLight, P.woodDark, .16), mix(P.woodLight, '#ffffff', .10); DEEP = mix(P.woodDark, DARK, .72)
    for s in (1, -1):
        def side(s=s):
            for i, (y, o) in enumerate(((.105, -.060), (.235, -.030))): slab(m, (0, y, s*(d/2+o)), (w-.10, .126, .040), (WOOD, mix(WOOD, P.woodLight, .5))[i], .014, rot=(s*.22, 0, 0), seed=i*3+s+9, axis=0, long=4, var=.03, pale=.15, caps=False)
            slab(m, (0, H-.006, s*(d/2-.014)), (w-.02, .046, .078), PALE_, .016, seed=s+3, axis=0, long=4, var=.02, pale=.1)
        near(m, side) if s > 0 else side()
    for s in (-1, 1):
        slab(m, (s*(w/2-.055), .20, 0), (.052, .30, d-.10), WOOD, .014, seed=s+20, axis=2, var=.03, pale=.15); slab(m, (s*(w/2-.045), H-.004, 0), (.086, .052, d-.005), PALE_, .016, seed=s+21, axis=2, var=.02, pale=.1)
        near(m, lambda s=s: (slab(m, (s*(w/2-.065), .155, d/2-.028), (.085, .31, .075), P.woodDark, .016, rot=(.10, 0, 0), seed=s+30, axis=1, var=.02, pale=.1), [m.ball((s*(w/2-.065), y, d/2+.004-(.24-y)*.1), (.012, .012, .008), IRON, 8, 5, ao=0) for y in (.11, .235)]))
    boards(m, w-.08, d-.10, .055, DEEP); lining(m, w-.12, d-.12, H, .06, mix(P.woodDark, DARK, .45), DEEP, .085)
def boards(m, w, d, y, col, n=5):
    for i in range(n): slab(m, (0, y-.02, -d/2+(i+.5)*d/n), (w, .04, d/n-.006), col, .008, seed=i+1, axis=0, var=.04, pale=0, ao=.8, caps=False)
def lining(m, w, d, H, y0, top, low, lean=.02): sweep(m, w, d, .03, [(0, H), (-lean, y0)], lambda p, n: mixc(top, low, sstep(H, y0+.05, p[:, 1])), k=2, nx=12, nz=8, ao=.6)
def bin(m):
    """The feed bin: three pale boards, dark corner posts with iron caps."""
    w, d, H = 1.50, .84, .36; lipped(m, H+.012, d/2-.06, d/2-.13); DEEP = mix(P.woodDark, DARK, .60)
    for s in (1, -1):
        def side(s=s):
            for i in range(3): slab(m, (0, .062+i*.108, s*(d/2-.045)), (w-.10, .102, .042), (mix(P.woodLight, P.woodDark, .22), P.woodLight, mix(P.woodLight, P.woodDark, .10))[i], .012, seed=i*3+s+9, axis=0, long=4, var=.03, pale=.15, caps=False)
            slab(m, (0, H-.002, s*(d/2-.040)), (w-.04, .046, .080), mix(P.woodLight, '#ffffff', .16), .014, seed=s+3, axis=0, long=4, var=.02, pale=.1)
        near(m, side) if s > 0 else side()
    for s in (-1, 1):
        slab(m, (s*(w/2-.050), .19, 0), (.044, .32, d-.10), P.woodLight, .012, seed=s+20, axis=2, var=.03, pale=.15); slab(m, (s*(w/2-.042), H-.001, 0), (.080, .048, d-.05), mix(P.woodLight, '#ffffff', .16), .014, seed=s+21, axis=2, var=.02, pale=.1)
        for z in (-1, 1):
            f = lambda s=s, z=z: (slab(m, (s*(w/2-.040), H/2, z*(d/2-.036)), (.092, H, .084), P.woodDark, .016, seed=s+z*3+30, axis=1, var=.02, pale=.1), slab(m, (s*(w/2-.040), H+.018, z*(d/2-.036)), (.108, .050, .100), IRON, .014, var=0, pale=0))
            near(m, f) if z > 0 else f()
    boards(m, w-.08, d-.10, .055, DEEP); lining(m, w-.14, d-.14, H, .06, mix(P.woodDark, DARK, .35), DEEP)
def nest(m):
    """The egg basket: low willow with a fat collar of straw, and straw to lie on."""
    w, d, r, H = 1.50, .84, .34, .20; lipped(m, H+.055, d/2-.085, 0); m.ao_reach = .14; rr = random.Random(4); BED, LOW = mix(P.strawDark, P.woodDark, .34), mix(P.strawDark, P.woodDark, .62); PALE_ = mix(P.straw, '#ffffff', .30)
    woven(m, w, d, r, H, .055, 4, (mix(P.woodLight, P.woodDark, .45), mix(P.woodDark, P.woodLight, .18), mix(P.woodLight, P.woodDark, .20), mix(P.woodDark, P.woodLight, .30)))
    g = dict(k=14, nx=18, nz=6); sweep(m, w, d, r, [(-.05, H), (-.11, H*.7), (-.17, .09)], lambda p, n: mixc(P.strawDark, LOW, sstep(H, .10, p[:, 1])), ao=.5, **g)
    floor(m, w, d, r, -.165, .09, lambda p, n: mixc(BED, LOW, .5+.5*np.sin(p[:, 0]*40+3*np.sin(p[:, 2]*23))*np.cos(p[:, 2]*70)), nx=80, nz=40, ao=.6)
    rimloop(m, w, d, r, H+.012, .058, .046, mix(P.straw, P.strawDark, .75), off=-.030, k=14, nx=18, nz=6)
    per = .30; hx = w/2-r
    def strand(c, t, s, col, z):   # one stalk lying roughly along the collar
        lift, out = math.cos(s), math.sin(s); o = V(t[1], 0, -t[0])*-1; n = V(o[0]*out, lift, o[2]*out); a = V(t[0], 0, t[1]); p = V(c[0], H+.012, c[1])+V(n[0]*.056, n[1]*.044, n[2]*.056); l = rr_.uniform(.05, .085); k_ = rr_.uniform(-.35, .35); e = a*l+np.cross(n, a)*l*k_
        stalk(m, p-e, p+e, .0062, col, face=n, tip=.6); m.parts[-1]['z'] = z
    cols = (P.straw, PALE_, P.strawDark, P.straw, mix(P.straw, P.strawDark, .5)); zn = zone_(m, 'near'); path, nn = track(w, d, r, -.030, 14, 2, 2)
    for side in (1, -1):   # straights: the same bunch over and over, so the picture can be
        spec = [(rr.uniform(0, per), rr.uniform(-1.2, 1.5), i, rr.random()) for i in range(34)]
        for q in range(-1, 5):
            for x, s, i, sd in spec:
                X_ = -hx-per/2+q*per+x
                if -hx-.02 < X_ < hx+.02: rr_ = random.Random(sd); strand((X_, side*(d/2-.030)), (side, 0), s, cols[i % 5], zn)
    rr_ = random.Random(8)
    for (x, z), (nx_, nz_) in zip(path, nn):
        if abs(x) >= hx-.01 :
            for i in range(7): strand((x, z), (nz_, -nx_), rr_.uniform(-1.2, 1.5), cols[rr_.randrange(5)], zn)
def barrow(m):
    """The red wheelbarrow from the side: handles to the left, the wheel in front on the right."""
    w, d, r, H, lo = 1.50, .84, .13, .385, .115; lipped(m, H+.015, d/2-.04, d/2-r); RED = P.barnRed; WELL = mix(RED, sh(P.barnRoof, .55), .66); g = dict(k=8, nx=10, nz=6)
    near(m, lambda: sweep(m, w, d, r, [(-.17, lo-.012), (-.125, lo), (-.105, lo+.03), (-.012, H)], lambda p, n: mixc(sh(RED, .70), RED, sstep(lo, H*.9, p[:, 1])), **g))
    sweep(m, w, d, r, [(-.022, H), (-.12, lo+.04)], lambda p, n: mixc(mix(WELL, RED, .25), WELL, sstep(H, lo+.10, p[:, 1])), ao=.5, **g); floor(m, w, d, r, -.115, lo+.04, WELL, ao=.7)
    rimloop(m, w, d, r, H, .026, .024, lambda p, n: mixc(sh(RED, .9), mix(RED, '#ffffff', .26), sstep(.1, 1, n[:, 1])), **g); TYRE = mix(P.uiInk, P.woodDark, .25); wx, wr = w/2+.035, .165
    m.lathe([(wr-.052, -.034), (wr-.022, -.044), (wr-.004, -.024), (wr, 0), (wr-.004, .024), (wr-.022, .044), (wr-.052, .034)], TYRE, c=(wx, wr, d/2-.10), rot=(pi/2, 0, 0), seg=40, smooth=3, ao=.3); m.lathe([(0, -.030), (wr-.050, -.022), (wr-.050, .022), (0, .030)], mix(RED, P.enamel, .25), c=(wx, wr, d/2-.10), rot=(pi/2, 0, 0), seg=30, ao=.3); m.cyl((wx, wr, d/2-.17), (wx, wr, d/2-.045), .030, .030, METAL, seg=16, r=.008, ao=.2)
    for q in m.parts[-3:]: q['z'] = zone_(m, 'near')
    for z in (-1, 1):
        f = lambda z=z: (bend(m, [(-w/2+.20, lo-.005, z*(d/2-.15)), (-w/2+.02, lo+.05, z*(d/2-.13)), (-w/2-.10, lo+.12, z*(d/2-.12))], .042, .046, P.woodLight, r=.012, seed=z+7, caps=-1), m.cyl((-w/2-.085, lo+.112, z*(d/2-.12)), (-w/2-.185, lo+.172, z*(d/2-.12)), .030, .027, mix(RED, P.uiInk, .12), seg=14, r=.009, ao=.3), slab(m, (-w/2+.215, .06, z*(d/2-.15)), (.055, .13, .05), P.woodDark, .012, seed=z+4, axis=1))
        near(m, f) if z > 0 else f()

# ---- boxes, trays and boards, lying flat and seen from above ------------------------
# Long in both directions: the game keeps their corners and draws out the rest.
def moulded(m, w, d, r, rim, h, deep, skin, low, k=12):
    """A tray moulded in one piece: a soft raised edge round a flat middle."""
    b = min(.022, rim*.4); sweep(m, w, d, r, [(.004, 0), (.004, h-b), (-b*.3, h-b*.3), (-b, h), (-rim+b, h), (-rim+b*.3, h-b*.3), (-rim, h-b), (-rim-.006, h-deep)], skin, smooth=1.3, ao=.6, k=k, nx=10, nz=8); floor(m, w, d, r, -rim-.03, h-deep, low, ao=.7)
def timbered(m, w, d, rim, h, tone, low, seed=3, deep=.07, boards_=3):
    """The same in wood: four rails round long boards."""
    for i in range(boards_): slab(m, (0, h-deep-.02, -d/2+rim+(i+.5)*(d-2*rim)/boards_), (w-rim, .04, (d-2*rim)/boards_-.004), low, .006, seed=i+1, axis=0, var=.03, pale=0, caps=False)
    for s in (-1, 1): slab(m, (s*(w/2-rim/2), h/2, 0), (rim, h, d-.02), tone, .020, seed=s+9, axis=2, var=.03, pale=.12); slab(m, (0, h/2+.004, s*(d/2-rim/2)), (w, h, rim), tone, .022, seed=s+5, axis=0, long=3, var=.03, pale=.12)
BLUE, PULP_ = P.enamelTrim, mix(P.rabbitGrey, P.woodLight, .45)
speckled = lambda c: lambda p, n: hexc(c)*(1+.05*(wob(p+V(0, .9, 0), 83, 1)*.5+np.sin(p[:, 0]*29+2*np.sin(p[:, 2]*17))*np.sin(p[:, 2]*41+1)*.5))[:, None]
def panelWood(m): m.ao_reach = .1; timbered(m, 1.0, .8, .10, .14, mix(P.woodLight, P.woodDark, .30), mix(P.woodLight, P.woodDark, .40))
def panelMetal(m): m.ao_reach = .1; moulded(m, 1.0, .8, .11, .09, .12, .035, lambda p, n: mixc(METAL, '#ffffff', .30*sstep(.5, 1, n[:, 1])), mix(METAL, METAL_DK, .25))
def panelBlue(m): m.ao_reach = .1; moulded(m, 1.0, .8, .07, .09, .14, .05, lambda p, n: mixc(BLUE, mix(BLUE, '#ffffff', .22), sstep(.5, 1, n[:, 1])), sh(BLUE, .78), k=8)
def panelPulp(m): m.ao_reach = .1; moulded(m, 1.0, .8, .07, .05, .10, .03, speckled(PULP_), speckled(sh(PULP_, .88)), k=8)
def slate(m):
    """A school slate in its frame."""
    m.ao_reach = .08; w, d = 1.0, .8; GREY = mix('#33403a', P.uiInk, .3); slab(m, (0, .03, 0), (w-.06, .03, d-.06), lambda p, n: mixc(GREY, mix(GREY, '#ffffff', .05), .5+.5*wob(p, 5, 2)), .004)
    for s in (-1, 1): slab(m, (s*(w/2-.035), .04, 0), (.07, .08, d-.13), P.woodLight, .016, seed=s+3, axis=2, var=.03, pale=.1); slab(m, (0, .042, s*(d/2-.035)), (w, .08, .07), P.woodLight, .018, seed=s+8, axis=0, long=3, var=.03, pale=.1)
def benchTop(m):
    """A workbench from above: long scrubbed boards between two battens."""
    m.ao_reach = .08; w, d, n = 1.6, .6, 3; T = mix(P.woodLight, P.woodDark, .52)
    for i in range(n): slab(m, (0, .05, -d/2+(i+.5)*d/n), (w-.02, .06, d/n-.004), mix(T, (P.woodLight, P.woodDark, P.woodLight)[i], .07), .012, seed=i+4, axis=0, long=6, var=.05, pale=.10)
    for s in (-1, 1): slab(m, (s*(w/2-.03), .058, 0), (.06, .07, d), mix(T, P.woodDark, .30), .014, seed=s+20, axis=2, var=.03, pale=.1)
def benchEdge(m):
    """Its front edge: one thick board, seen from the front."""
    m.ao_reach = .08; slab(m, (0, .06, 0), (1.6, .12, .08), mix(P.woodDark, DARK, .28), .016, seed=2, axis=0, long=6, var=.05, pale=.2)
def signBoard(m):
    """A painted name board."""
    m.ao_reach = .06; w, d = 1.0, .34; slab(m, (0, .03, 0), (w, .06, d), mix(P.woodDark, P.woodLight, .10), .022, seed=3, axis=0, long=3, var=.02); slab(m, (0, .05, 0), (w-.035, .06, d-.035), mix(P.woodLight, '#ffffff', .12), .016, seed=5, axis=0, long=3, var=.02, pale=.05)
def plankEdge(m):
    """A shelf's front edge."""
    m.ao_reach = .08; slab(m, (0, .04, 0), (1.6, .08, .08), P.woodLight, .020, seed=6, axis=0, long=6, var=.04, pale=.2)

# one compartment, filling a square SQ wide
SQ = .32
def cellNest(m):
    """A nest-box cubbyhole, seen from the front, deep in straw."""
    m.ao_reach = .14; s = SQ/2; W = mix(P.woodDark, P.woodLight, .25); DK = mix(P.woodDark, DARK, .72)
    slab(m, (0, s, -.20), (SQ, SQ, .02), DK, .002, var=.02, axis=0); [slab(m, (k*(s-.006), s, -.09), (.012, SQ, .24), DK, .002, var=.02, axis=2) for k in (-1, 1)]; slab(m, (0, SQ-.006, -.09), (SQ, .012, .24), DK, .002, axis=0)
    for k in (-1, 1): slab(m, (k*(s-.011), s, .03), (.022, SQ, .03), W, .008, seed=k+2, axis=1, var=.02)
    slab(m, (0, SQ-.011, .032), (SQ, .022, .03), W, .008, seed=7, axis=0, var=.02); slab(m, (0, .016, .034), (SQ, .032, .03), W, .008, seed=8, axis=0, var=.02)
    top = lambda x, z: .062+.030*(abs(x)/s)**2+.020*sstep(0, -.18, np.array(z)); m.sheet([[(x, float(top(x, z)), z) for x in np.linspace(-s+.012, s-.012, 13)] for z in np.linspace(-.185, .02, 9)], mix(P.straw, P.strawDark, .65), ao=.6); rr = random.Random(5); cols = (P.straw, mix(P.straw, '#ffffff', .3), P.strawDark)
    for i in range(150): x, z, a, l = rr.uniform(-s+.03, s-.03), rr.uniform(-.17, .018), rr.uniform(-.7, .7), rr.uniform(.02, .05); y = float(top(x, z))+.003; q = V(cos(a)*l, rr.uniform(-.006, .012), sin(a)*l*.6); x = min(max(x, -s+.03+abs(q[0])*.6), s-.03-abs(q[0])*.6); stalk(m, V(x, y, z)-q, V(x, y, z)+q, .0034, cols[i % 3], tip=.6)
def cellWell(m, rim, skin, low, r=.148, deep=.085):
    m.ao_reach = .12; m.lathe([(r-.010, .0), (r, .004), (r+.004, .012), (r, .021), (r-.010, .024), (r-.020, .020), (r-.030, .004), (r-.045, -deep*.55), (r-.075, -deep*.92), (r-.11, -deep), (0, -deep)], lambda p, n: mixc(low, skin, sstep(-deep*.75, .012, p[:, 1])), seg=56, smooth=3, ao=.7); ring(m, .014, r-.006, .0125, rim, 56, 10)
def cellMetal(m): cellWell(m, mix(METAL, '#ffffff', .40), METAL_DK, mix(METAL_DK, P.uiInk, .42))
def cellPulp(m): cellWell(m, sh(PULP_, 1.10), sh(PULP_, .84), mix(sh(PULP_, .55), P.woodDark, .25))
def cellBlue(m):
    """One bay of a moulded bottle crate."""
    m.ao_reach = .14; sweep(m, SQ, SQ, .035, [(.004, 0), (.002, .020), (-.006, .026), (-.014, .026), (-.022, .020), (-.026, .006), (-.038, -.10)], lambda p, n: mixc(sh(BLUE, .62), mix(BLUE, '#ffffff', .16), sstep(-.09, .024, p[:, 1])), smooth=1.2, ao=.7, k=6, nx=4, nz=4); floor(m, SQ, SQ, .035, -.052, -.094, sh(BLUE, .50), ao=.7, nx=12, nz=12)
def cellRack(m):
    """One bay of the straw rack: two uprights and a slatted floor."""
    m.ao_reach = .12; s = SQ/2; slab(m, (0, -.13, 0), (SQ, .02, SQ), DARK, .002)
    for i in range(4): slab(m, (0, -.09, -s+(i+.5)*SQ/4), (SQ-.03, .03, SQ/4-.014), mix(P.woodDark, DARK, .25), .008, seed=i+2, axis=0, var=.04, pale=0)
    for k in (-1, 1): slab(m, (k*(s-.015), -.03, 0), (.030, .10, SQ), mix(P.woodLight, P.woodDark, .25), .010, seed=k+12, axis=2, var=.02, pale=.1); slab(m, (0, -.035, k*(s-.009)), (SQ, .08, .018), mix(P.woodLight, P.woodDark, .40), .006, seed=k+15, axis=0, var=.02, pale=.1)

# ---- what a job is done with ------------------------------------------------------
def steppingStone(m):
    """One river stone, worn smooth where the number goes, moss on its shoulders."""
    m.ao_reach = .2; f = un([rbox((0, .115, 0), (.135, .105, .10), .095), ell((.012, .15, -.01), (.142, .118, .11))], .05); GREY = mix(P.rabbitGrey, '#ffffff', .22); MOSS = P.meadowDark
    m.sdf(lambda p: f(p)+wob(p, 13, 3)*.004, (-.2, .002, -.16), (.2, .31, .16), .010, 9000, lambda p, n: mixc(mixc(mix(P.rabbitGrey, P.uiInk, .22), GREY, sstep(-.02, .16, p[:, 1])), mixc(MOSS, P.meadow, .5+.5*wob(p, 50, 1)), sstep(.60, .86, n[:, 1]+.16*wob(p, 22, 5)-.35*np.exp(-((p[:, 0]-.02)/.06)**2))), ao=.7)
def gatePost(m):
    """A stout field post with a weathered cap and a flat face for its number."""
    m.ao_reach = .2; T = mix(P.woodDark, P.woodLight, .34); slab(m, (0, .24, 0), (.31, .50, .20), T, .030, seed=4, axis=1, long=4, var=.04, pale=.10); slab(m, (0, .505, 0), (.375, .065, .26), mix(T, P.woodLight, .45), .022, seed=6, axis=0, var=.03, pale=.15)
def fieldRail(m): m.ao_reach = .1; slab(m, (0, .035, 0), (1.6, .07, .05), mix(P.woodLight, P.woodDark, .30), .016, seed=3, axis=0, long=8, wobble=.002, var=.06, pale=.2)
def boots(m):
    """The keeper's green wellingtons, one just behind the other."""
    m.ao_reach = .2; welly(m, (-.13, 0, .03), pi/2, P.uiGood); welly(m, (.10, 0, -.05), pi/2, P.uiGood)
def barrowWheel(m):
    """The barrow's wheel, side on."""
    R = .32; m.ao_reach = .12; m.lathe([(R-.085, -.05), (R-.04, -.065), (R-.008, -.035), (R, 0), (R-.008, .035), (R-.04, .065), (R-.085, .05)], mix(P.uiInk, P.woodDark, .25), rot=(pi/2, 0, 0), seg=64, smooth=3, ao=.3); m.lathe([(0, -.04), (R-.082, -.03), (R-.082, .03), (R-.11, .038), (R-.15, .026), (.09, .026), (.08, .05), (0, .055)], mix(P.barnRed, P.enamel, .18), rot=(pi/2, 0, 0), seg=56, ao=.5); m.cyl((0, 0, .04), (0, 0, .085), .045, .045, METAL, seg=24, r=.010, ao=.2); m.ground = False
def barrowHandles(m): m.ground = False; m.ao_reach = .1; spar(m, (-.6, 0, 0), (.32, 0, 0), .07, .08, P.woodLight, r=.018, seed=3, long=4); m.cyl((.28, 0, 0), (.6, 0, 0), .055, .050, mix(P.barnRed, P.uiInk, .12), seg=22, r=.02, ao=.3)
def barrowLeg(m): m.ao_reach = .1; slab(m, (0, .25, 0), (.085, .48, .07), P.woodDark, .018, seed=3, axis=1, var=.03); slab(m, (0, .03, 0), (.25, .06, .12), mix(P.woodDark, DARK, .3), .018, seed=4, axis=0)
def nail(m): m.ground = False; m.ao_reach = .05; m.tube([(0, .13, -.005), (.002, .07, 0), (0, 0, 0)], .016, P.twine, sides=10, taper=False); m.ball((0, .135, .02), (.030, .030, .018), IRON, 20, 10, ao=0)
def bead(m, col): m.ground = False; m.ao_reach = .1; m.lathe([(.022, -.128), (.060, -.126), (.100, -.095), (.118, -.045), (.121, 0), (.118, .045), (.100, .095), (.060, .126), (.022, .128)], lambda p, n: mixc(col, '#ffffff', .20*sstep(.7, 1, n[:, 1])), rot=(0, 0, pi/2), seg=40, smooth=3, ao=.3)
def beadRed(m): bead(m, P.barnRed)
def beadGold(m): bead(m, P.grain)
def scaleStand(m):
    """The market scale's foot and post, turned out of one piece of oak."""
    m.ao_reach = .25; OAK = mix(P.woodDark, P.woodLight, .30); lit = lambda p, n: mixc(sh(OAK, .86), mix(OAK, P.woodLight, .5), sstep(.2, 1, n[:, 1]))
    m.lathe([(.50, 0), (.505, .02), (.49, .05), (.45, .06), (.43, .075), (.40, .10), (.20, .125), (.11, .16), (.085, .20), (.075, .26), (.095, .285), (.095, .31), (.07, .335), (.062, .40), (.056, .75), (.062, 1.02), (.085, 1.045), (.085, 1.07), (.060, 1.09), (.055, 1.20), (.078, 1.225), (.078, 1.30), (0, 1.32)], lit, seg=64, smooth=.9, squash=(1, .55)); ring(m, .345, .068, .012, BRASS, 40, 10); ring(m, 1.00, .064, .010, BRASS, 40, 10)
def scaleBeam(m):
    m.ground = False; m.ao_reach = .1; OAK = mix(P.woodDark, P.woodLight, .42); m.lathe([(0, -1.17), (.036, -1.16), (.036, -.86), (.046, -.80), (.040, -.72), (.044, -.25), (.060, -.12), (.060, .12), (.044, .25), (.040, .72), (.046, .80), (.036, .86), (.036, 1.16), (0, 1.17)], lambda p, n: mixc(sh(OAK, .85), mix(OAK, P.woodLight, .6), sstep(-.4, 1, n[:, 1])), rot=(0, 0, pi/2), seg=28, smooth=3)
    for s in (-1, 1): m.lathe([(.036, 1.10), (.058, 1.11), (.060, 1.14), (.050, 1.17), (.030, 1.20), (0, 1.21)], BRASS, rot=(0, 0, -s*pi/2), seg=28, smooth=.9, ao=.1)
def scaleBoss(m): m.ground = False; m.ao_reach = .05; m.ball((0, 0, 0), (.078, .078, .05), BRASS, 32, 18, ao=0); m.ball((0, 0, .05), (.026, .026, .012), mix(BRASS, P.woodDark, .4), 16, 8, ao=0); m.lathe([(.078, -.02), (.098, -.02), (.098, .02), (.078, .02)], mix(P.woodDark, DARK, .4), rot=(pi/2, 0, 0), seg=40)
def scalePan(m):
    """A shallow wooden pan with a brass lip. Nothing in it: the game puts the pieces there."""
    m.ground = False; m.ao_reach = .12; W = mix(P.woodLight, P.woodDark, .18); R = .52; sq = (1, .5)
    m.lathe([(0, 0), (.16, 0), (.30, .030), (.42, .085), (.50, .155), (R, .195)], lambda p, n: mixc(mix(W, P.woodDark, .55), W, sstep(.0, .16, p[:, 1])), seg=72, smooth=3, squash=sq); m.lathe([(R-.012, .195), (.46, .13), (.34, .07), (0, .05)], sh(W, .80), seg=72, smooth=3, squash=sq, ao=.5)
    loop(m, [V(R*cos(a), .195, R*.5*sin(a)) for a in np.linspace(0, 2*pi, 96, endpoint=False)], .014, .014, BRASS, 10, ao=.1)
def feedSack(m, H):
    """A plump sack of feed, tied at the neck, plain in front where its number goes. H: how tall the full part is."""
    m.ao_reach = .2; JUTE = mix(P.path, P.woodLight, .5); w = .118; f = un([rbox((0, H*.5, 0), (w, H*.5, .075), .07), ell((0, min(.10, H*.4), .01), (.152, min(.11, H*.42), .12)), cone((0, H-.03, 0), (0, H+.045, 0), .085, .034)], .05)
    m.sdf(lambda p: f(p)+wob(p, 17, 2)*.004, (-.19, .001, -.16), (.19, H+.07, .16), .010, 9000, lambda p, n: mixc(sh(JUTE, .86), mix(JUTE, '#ffffff', .20), sstep(-.4, .9, n[:, 1]+wob(p, 40, 2)*.4))); k = 40; rows = [(H+.025, .034), (H+.055, .050), (H+.085, .078)]; P_ = [V(r*cos(a)*(1+.12*sin(a*7)), y+.010*sin(a*5+1), r*.7*sin(a)) for y, r in rows for a in np.linspace(0, 2*pi, k, endpoint=False)]
    T_ = [t for i in range(2) for j in range(k) for t in ((i*k+j, (i+1)*k+j, i*k+(j+1) % k), (i*k+(j+1) % k, (i+1)*k+j, (i+1)*k+(j+1) % k))]; P_ = np.array(P_); n = unit_rows(P_*V(1, 0, 1)+V(0, -.01, 0)); m.raw(P_, n, T_, JUTE, ao=.3); m.raw(P_, -n+V(0, .5, 0), np.array(T_)[:, ::-1], sh(JUTE, .78), ao=.6)
    loop(m, [V(.042*cos(a), H+.028, .036*sin(a)) for a in np.linspace(0, 2*pi, 30, endpoint=False)], .011, .011, P.barnRed, 8, ao=.1)
def sackSmall(m): feedSack(m, .205)
def sackMiddle(m): feedSack(m, .32)
def sackTall(m): feedSack(m, .455)
def marketVan(m):
    """The market van, side on, with a cream board along it for the order."""
    m.ao_reach = .2; RED = P.barnRed; D = .34
    slab(m, (-.135, .50, 0), (.69, .78-.36, D), RED, .045, seed=1, var=0, pale=0); slab(m, (-.135, .255, 0), (.69, .12, D), sh(RED, .82), .02, var=0, pale=0); slab(m, (-.135, .715, 0), (.71, .045, D+.02), P.enamel, .02, var=0, pale=0)
    m.prism([(.20, .20), (.49, .20), (.49, .36), (.46, .40), (.385, .42), (.335, .565), (.31, .58), (.20, .58)], -D/2, D/2, mix(RED, '#ffffff', .05)); m.prism([(.225, .43), (.36, .43), (.315, .545), (.225, .545)], D/2, D/2+.008, mix(P.water, P.sky, .5))
    slab(m, (-.165, .495, D/2+.006), (.60, .29, .02), P.woodDark, .012, var=0, pale=0); slab(m, (-.165, .495, D/2+.014), (.57, .26, .02), P.uiPanel, .010, var=0, pale=0); slab(m, (.0, .185, .01), (1.0, .045, D), IRON, .012, var=0, pale=0); m.ball((.488, .30, D/2-.04), (.02, .03, .03), P.uiCoin, 12, 8, ao=0)
    for x in (-.28, .31): m.lathe([(0, .0), (.10, 0), (.128, .012), (.135, .035), (.128, .058), (.10, .066), (.078, .060), (.070, .054), (.03, .058), (0, .062)], (lambda cx: lambda p, n: mixc(METAL, mix(P.uiInk, P.woodDark, .25), sstep(.074, .082, np.hypot(p[:, 0]-cx, p[:, 1]-.135))))(x), c=(x, .135, D/2-.02), rot=(pi/2, 0, 0), seg=44, smooth=.9, ao=.2)
def barnDoor(m):
    """The inside of the barn's big door: red boards, a frame, and one long brace each way."""
    m.ao_reach = .3; W, H = 5.0, 2.8; n = 18; RED = mix(P.barnRed, P.barnRoof, .25); slab(m, (0, H/2, -.03), (W, H, .02), sh(P.barnRoof, .6), .002)
    for i in range(n): slab(m, (-W/2+(i+.5)*W/n, H/2, 0), (W/n-.012, H, .06), RED, .016, seed=i+1, axis=1, long=5, var=.06, pale=.06, caps=False)
    BR = mix(P.barnRoof, P.barnRed, .45)
    for s in (-1, 1): spar(m, (-W/2, H/2-s*1.02, .045), (W/2, H/2+s*1.02, .045+.004*s), .05, .15, BR, up=Z, r=.014, seed=s+3); slab(m, (s*(W/2-.05), H/2, .06), (.14, H, .08), BR, .02, seed=s+9, axis=1, long=4)
    slab(m, (0, H-.05, .07), (W, .16, .10), P.barnRoof, .02, seed=14, axis=0, long=6); slab(m, (0, .05, .07), (W, .14, .10), P.barnRoof, .02, seed=15, axis=0, long=6)
def feedShop(m):
    """The feed shop's wall: pale boards, and shelves with jars and tins kept to the two ends."""
    m.ao_reach = .3; W, H = 5.0, 2.8; n = 20; PALE_ = mix(P.woodLight, '#ffffff', .22); slab(m, (0, H/2, -.03), (W, H, .02), sh(P.woodDark, .8), .002)
    for i in range(n): slab(m, (-W/2+(i+.5)*W/n, H/2, 0), (W/n-.008, H, .05), PALE_, .012, seed=i+1, axis=1, long=4, var=.04, pale=.05, caps=False)
    for i in range(7): slab(m, (0, .0, .10+(i+.5)*.30), (W, .05, .292), mix(P.woodDark, P.path, .45), .012, seed=i+30, axis=0, long=6, var=.05, pale=.05)
    slab(m, (0, .07, .04), (W, .14, .05), P.woodDark, .014, seed=40, axis=0, long=5); rr = random.Random(2); C = (P.enamelTrim, P.carrotLeaf, P.chickenComb, P.grain, P.bowlEnamel)
    for s in (-1, 1):
        for y in (1.62, 2.22):
            slab(m, (s*1.95, y, .16), (1.1, .05, .30), P.woodDark, .012, seed=int(y*10)+s, axis=0, long=3, pale=.2); [spar(m, (s*1.95+o, y-.20, .03), (s*1.95+o, y-.03, .26), .04, .04, DARK, r=.008) for o in (-.42, .42)]
            for j in range(4):
                x = s*1.95-.40+j*.265; c = C[(j+int(y*5)+(s > 0)*2) % 5]
                if (j+int(y*10)) % 2: m.lathe([(0, 0), (.085, 0), (.095, .02), (.095, .17), (.07, .20), (0, .20)], mix(c, '#ffffff', .45), c=(x, y+.025, .17), seg=20, smooth=.8); m.cyl((x, y+.22, .17), (x, y+.26, .17), .078, .078, P.woodDark, seg=20, r=.01)
                else: slab(m, (x, y+.12, .17), (.17, .19, .13), c, .018, var=0, pale=0); slab(m, (x, y+.215, .17), (.18, .03, .14), METAL, .010, var=0, pale=0)

# ---- what fills a vessel: squares that meet themselves on every side ----------------
TILE = .64
def wrapped(x, z, r): return [(x+i*TILE, z+j*TILE) for i in (-1, 0, 1) for j in (-1, 0, 1) if abs(x+i*TILE) < TILE/2+r and abs(z+j*TILE) < TILE/2+r]
def scattered(n, seed):
    """Spots spread evenly, also across the joins."""
    rr = random.Random(seed); out = []
    for _ in range(n):
        best = max(((rr.uniform(-.5, .5)*TILE, rr.uniform(-.5, .5)*TILE) for _ in range(14)), key=lambda q: min((math.hypot(*(min(abs(a-b), TILE-abs(a-b)) for a, b in zip(q, o))) for o in out), default=1)); out.append(best)
    return out
def ground_(m, col): s = TILE*.75; m.sheet([[(x, 0, z) for x in (-s, 0, s)] for z in (-s, 0, s)], col, ao=0); m.ground = False; m.ao_reach = .03
def fillFeed(m):
    ground_(m, mix(P.feedPelletDark, DARK, .35)); rr = random.Random(5)
    for i, (x, z) in enumerate(scattered(190, 3)):
        a, t, y = rr.uniform(0, pi), rr.uniform(-.35, .35), .008+.018*(i % 3)/2; col = (P.feedPellet, sh(P.feedPellet, 1.16), mix(P.feedPellet, P.feedPelletDark, .5))[i % 3]
        for X_, Z_ in wrapped(x, z, .05): pellet(m, V(X_, y, Z_), unit_(V(cos(a), t, sin(a))), .0175, .026, col)
def fillGrain(m):
    ground_(m, mix(P.grainDark, P.woodDark, .35)); rr = random.Random(6); tones = (P.grain, mix(P.grain, '#ffffff', .22), P.grain, mix(P.grain, P.grainDark, .45))
    for i, (x, z) in enumerate(scattered(330, 4)):
        up, t, y = unit_(V(rr.uniform(-.3, .3), 1, rr.uniform(-.3, .3))), rr.uniform(0, 6.3), .012*(i % 3)
        for X_, Z_ in wrapped(x, z, .04): kernel(m, V(X_, y, Z_), up, t, .0165, tones[i % 4])
def fillStraw(m):
    ground_(m, mix(P.strawDark, P.woodDark, .25)); rr = random.Random(7); cols = (P.strawDark, PALE_STRAW, P.straw, P.straw)
    for i, (x, z) in enumerate(scattered(230, 5)):
        a, l, y = rr.gauss(0, .55)+(pi if i % 2 else 0), rr.uniform(.07, .15), .004+.022*i/230; d = V(cos(a)*l, rr.uniform(-.004, .004), sin(a)*l)
        for X_, Z_ in wrapped(x, z, .17): stalk(m, V(X_, y, Z_)-d, V(X_, y, Z_)+d, .0062, cols[i % 4], tip=.8)
def hollow(m):
    """A nest for one egg: a dished ring of straw."""
    m.ao_reach = .08; R, rr = .118, random.Random(3); P_ = np.linspace(0, 2*pi, 60, endpoint=False); cols = (P.straw, mix(P.straw, '#ffffff', .3), P.strawDark, P.straw, mix(P.straw, P.strawDark, .5))
    disc(m, (0, 0, 0), [(R*.5, .010), (R, .022)], 40, mix(P.strawDark, P.woodDark, .55), ao=.6); near(m, lambda: loop(m, [V(R*cos(a), .030, R*sin(a)) for a in P_], .036, .030, mix(P.straw, P.strawDark, .75), 12, ao=.4))
    def strands():
        for i in range(170): a, s, l, k = rr.uniform(0, 2*pi), rr.uniform(-1.1, 1.5), rr.uniform(.025, .045), rr.uniform(-.4, .4); o = V(cos(a), 0, sin(a)); n = o*sin(s)+Y*cos(s); t = V(-sin(a), 0, cos(a)); p = o*(R+.036*sin(s))+Y*(.030+.030*cos(s)); e = t*l+np.cross(n, t)*l*k; stalk(m, p-e, p+e, .0042, cols[i % 5], face=n, tip=.6)
    near(m, strands); m.extra.update(lip=[0, .06, R], cut=0)

MODELS = {f.__name__: f for f in (
    bowl, trough, bucket, pail, basket, nest, barrow, bin,
    panelWood, panelMetal, panelBlue, panelPulp, slate, benchTop, benchEdge, signBoard, plankEdge, cellNest, cellMetal, cellPulp, cellBlue, cellRack,
    steppingStone, gatePost, fieldRail, boots, barrowWheel, barrowHandles, barrowLeg, nail, beadRed, beadGold, scaleStand, scaleBeam, scaleBoss, scalePan,
    sackSmall, sackMiddle, sackTall, marketVan, barnDoor, feedShop, fillFeed, fillGrain, fillStraw, hollow)}

def build_flat():
    want = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []; os.makedirs(OUT, exist_ok=True)
    for name, fn in MODELS.items():
        if want and name not in want: continue
        random.seed(7); m = Model(name, 1); fn(m); g = m.finish(); lods = [pack(g, m)]
        if 'near' in m.zones:   # the near wall alone, cut where the corners meet the sides
            mid = g['p'][g['t']].mean(1); keep = (g['z'][g['t'][:, 0]] == m.zones.index('near')) & (mid[:, 2] > m.extra['cut']-1e-4); lods.append(pack(dict(g, t=g['t'][keep]), m))
        f = os.path.join(OUT, name+'.json'); json.dump(dict(v=2, name='flat-'+name, coats=m.coats, zones=m.zones, bones=m.bone, parents=m.par, pivots=[], extra=m.extra, lods=lods*(2 if len(lods) == 1 else 1)), open(f, 'w'), separators=(',', ':'))
        print(f"BUILT {name:14s} {lods[0]['nt']:6d} tris {os.path.getsize(f)//1024:5d} KB  box {lods[0]['min']} {lods[0]['max']}")
build_flat()

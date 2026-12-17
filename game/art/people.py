"""
The people of the farm and everything they wear.

A person is put together in the game from parts that all fit one another:
  a body   (skinned; one whole model per outfit, so nothing pokes through)
  a head   (its own small skeleton, for the lids), standing on the body's `head` bone
  hair, beard, glasses, hats   (still models, on the same bone)
  a scarf  (still, on the body)

Bodies are modelled standing on the ground. Heads, hair and hats are modelled with the
neck joint at the origin, and every head has the same skull, so anything fits anyone.
Regions the game recolours are painted white and shaded by multiplying: `skin`, `shirt`,
`trousers`, `boots`, `hair`, `iris`, `felt` (a hat's cloth).
"""
from kit import *
from faces import *

WHITE = V(1, 1, 1)
grey = lambda v: V(v, v, v)
INK = '#4a2f26'
BRASS = '#d9a441'
CREAM = '#f3e8d2'

# ---------------------------------------------------------------- helpers ----
def rezone(m, parts, zone):
    """Move parts already added into a zone (the shared eye knows nothing of skin tones)."""
    if zone not in m.zones: m.zones.append(zone)
    for q in parts: q['z'] = m.zones.index(zone)

def trim(m, inside, depth=.010):
    """Drop what the last part buried inside another volume: no one will ever see it."""
    q = m.parts[-1]; deep = inside(q['p']) < -depth; t = q['t'][~deep[q['t']].all(1)]
    used = np.unique(t); to = np.full(len(q['p']), -1); to[used] = np.arange(len(used))
    q['p'] = q['p'][used]; q['n'] = q['n'][used]; q['t'] = to[t]
    if q['W'] is not None: q['W'] = q['W'][used]

def onto(f, x, y, z0=.45, axis=2, sign=1):
    """The first point of a volume met coming in from the front (or the back, sign=-1); if the line misses, the nearest one."""
    z = np.linspace(abs(z0)*sign, -.1*sign, 500); q = np.stack([np.full(500, x), np.full(500, y), z], 1); d = f(q); hit = np.nonzero(d < 0)[0]
    if len(hit):
        k = max(hit[0], 1); a, b = z[k-1], z[k]
        for _ in range(16): c = (a+b)/2; a, b = (a, c) if f(V(x, y, c)[None])[0] < 0 else (c, b)
        return V(x, y, (a+b)/2)
    q = q[int(np.argmin(d))][None]
    for _ in range(8): q = q-grad(f, q)*f(q)[:, None]
    return q[0]
def smax(a, b, k): return -smin(-a, -b, k)
def ring(c, rx, rz, n=24, tilt=0., a0=0., a1=2*pi):
    """Points round a tilted oval: cuffs, collars, hat bands. tilt lifts the front."""
    return [V(c[0]+rx*cos(a), c[1]+tilt*sin(a), c[2]+rz*sin(a)) for a in np.linspace(a0, a1, n+1)]
def hoop(m, c, rx, rz, r, paint, n=24, sides=5, tilt=0., **k):
    """A closed roll of cloth or rubber."""
    n = m.n(n, 10); m.tube(ring(c, rx, rz, n, tilt), r, paint, sides=sides, taper=False, caps=False, **k)
def turned(m, rows, paint, thick=0., rings=None, **k):
    """
    A surface that closes on itself with no seam: a brim, a skirt, a belt. rows run round it; thick adds an
    underside and finishes the first and last edges. rings gives each band between rows its own crisp tone.
    """
    g = np.array(rows, float); a, b, _ = g.shape; dv = np.roll(g, -1, 1)-np.roll(g, 1, 1); du = np.gradient(g, axis=0); n = np.cross(du, dv); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    quad = lambda o: [x for j in range(b) for x in ((o+j, o+(j+1) % b, o+b+j), (o+(j+1) % b, o+b+(j+1) % b, o+b+j))]; up = g+n*thick/2; lo = g-n*thick/2
    if rings:
        for i in range(a-1): tone = lambda p, n, i=i: (paint(p, n) if callable(paint) else np.tile(hexc(paint), (len(p), 1)))*rings[i % len(rings)]; m.raw(up[i:i+2].reshape(-1, 3), n[i:i+2].reshape(-1, 3), quad(0), tone, **k)
    else: m.raw(up.reshape(-1, 3), n.reshape(-1, 3), [t for i in range(a-1) for t in quad(i*b)], paint, **k)
    if thick:
        m.raw(lo.reshape(-1, 3), -n.reshape(-1, 3), [t for i in range(a-1) for t in quad(i*b)], paint, **k)
        for e, s in ((0, -1), (a-1, 1)): o = du[e]*s; o /= np.linalg.norm(o, axis=1, keepdims=True)+1e-9; m.raw(np.concatenate([up[e], lo[e]]), np.concatenate([o, o]), quad(0), paint, **k)
def arm_hoop(m, c, d, rad, r, paint, n=16, **k):
    """A closed ring round a limb that runs along d."""
    d = unit(d); a = unit(np.cross(d, V(0, 0, 1))); b = np.cross(d, a); n = m.n(n, 8)
    m.tube([V(*c)+rad*(a*cos(t)+b*sin(t)) for t in np.linspace(0, 2*pi, n+1)], r, paint, sides=5, taper=False, caps=False, **k)
def patch(m, f, xs, ys, paint, thick=.007, lift=.002, z0=.5, sign=1, **k):
    """Cloth laid on a body: a pocket, a bib. xs and ys are grids of across and up."""
    g = np.array([[onto(f, x, y, z0*sign, 2, sign) for x in xs] for y in ys]); s = g.reshape(-1, 3); s = s+grad(f, s)*(lift+thick/2)
    m.sheet(s.reshape(g.shape), paint, thick, **k)
def over_top(f, x, z): return onto(lambda q: f(np.stack([q[..., 0], q[..., 2], q[..., 1]], -1)), x, z, 1.2)[[0, 2, 1]]
def button(m, f, x, y, r=.011, col=CREAM, lift=.004, skin='body', z0=.5, sign=1):
    c = onto(f, x, y, z0*sign, 2, sign); n = grad(f, c[None])[0]
    m.ball(c+n*lift, (r, r, r*.5), col, 8, 4, skin=skin, ao=0, rot=(-math.asin(n[1]), math.atan2(n[0], n[2]), 0))

# ---------------------------------------------------------------- heads ------
# Neck joint at the origin. The skull is the same on every head: hats and hair are cut to it.
skull = ell((0, .272, -.004), (.214, .204, .206))
HATLINE = lambda p: .318+.27*p[..., 2]      # where every hat sits: high on the brow, low at the back
EAR = lambda s: (s*.212, .205, -.012)

FACE_KID = un([skull, ell((0, .180, .032), (.183, .142, .165)), ell((0, .095, .058), (.095, .055, .082)), *both(lambda s: ell((s*.100, .150, .080), (.088, .076, .085)))], .075)
FACE_GROWN = un([skull, ell((0, .165, .030), (.172, .140, .160)), ell((0, .085, .062), (.092, .062, .085)), *both(lambda s: ell((s*.088, .150, .078), (.080, .076, .085)))], .075)

def head(m, grown=False):
    m.ground = False; m.ao_reach = .12
    ex, ey, er = (.083, .232, .046) if grown else (.087, .222, .054)
    bare = FACE_GROWN if grown else FACE_KID
    neck = cone((0, -.075, -.012), (0, .10, -.006), .064, .066)
    nose = ell((0, .176, .212), (.027, .027, .026)) if grown else ell((0, .168, .212), (.026, .021, .023))
    ears = [cut(ell(EAR(s), (.034, .054, .042), (0, s*.35, s*-.12)), ell((s*.236, .205, .004), (.018, .034, .024), (0, s*.35, 0)), .012) for s in (-1, 1)]
    gz = lambda s: unit((s*.22, .0, 1)); C = []
    for s in (-1, 1): q = onto(bare, s*ex, ey); C.append(q-gz(s)*er*.52)
    m.bones([('head', None, (0, 0, 0)), ('lidL', 'head', C[0]), ('lidR', 'head', C[1])])
    sockets = [ell(C[i]+gz(s)*er*.5, (er*.93,)*3) for i, s in enumerate((-1, 1))]
    def f(p):
        d = smin(smin(bare(p), neck(p), .04), nose(p), .022)
        for e in ears: d = smin(d, e(p), .018)
        for k in sockets: d = cut(lambda q, d=d: d, k, .02)(p)
        return d
    def paint(p, n):
        # Painted over white, so a blush is a warm filter that suits every skin tone.
        c = np.ones((len(p), 3)); 
        for s in (-1, 1): c = mixc(c, V(1, .72, .66), sstep(1.15, .25, np.linalg.norm((p-V(s*.118, .142, .150))/V(.052, .038, .07), axis=1))*.62)
        c = mixc(c, V(1, .80, .74), sstep(.034, .012, np.linalg.norm(p-V(0, .172, .228), axis=1))*.65)
        for s in (-1, 1): c = mixc(c, V(1, .78, .72), sstep(.034, .016, np.linalg.norm((p-V(s*.232, .205, .0))/V(1, 1.5, 1.1), axis=1))*.7)
        return c
    m.sdf(f, (-.29, -.10, -.26), (.29, .52, .29), .0075, 1050, paint, 'head', zone='skin')
    trim(m, below(-.070), .0)
    for i, s in enumerate((-1, 1)):
        k = len(m.parts); eye(m, s, C[i], er, gz(s), iris='#f4f4f4', pupil=(.60, .62, 1.0), iris_size=.86, big=.23, lid=WHITE*.97, lid_skin=('lidL', 'lidR')[i], lash='#2f201b')
        rezone(m, [m.parts[k+1]], 'iris'); rezone(m, [m.parts[-2]], 'skin')
        ball = m.parts.pop(k); m.parts.append(ball); trim(m, f, .004); m.parts.insert(k, m.parts.pop())
        # Brows: lifted and open, so the resting face is never cross.
        by = ey+er+(.030 if grown else .032); br = [onto(bare, s*(ex+x), by+y)+V(0, 0, .003) for x, y in zip(np.linspace(-.036, .040, 5), (.000, .010, .013, .009, -.004))]
        m.tube(br, .0095 if grown else .0085, grey(.80), sides=5, skin='head', ao=0, zone='hair')
    w = .060 if grown else .058; y0 = .098 if grown else .103
    sm = lambda x: y0+6.2*x*x+40*x**4
    stroke(m, [onto(bare, x, sm(x)) for x in np.linspace(-w, w, 17)], .0055, V(.45, .24, .22)); rezone(m, [m.parts[-1]], 'skin')
    for s in (-1, 1): # the tuck at each end of a smile
        q = onto(bare, s*w, sm(w)); m.tube([q+V(-s*.005, .007, 0), q, q+V(s*.005, -.006, -.001)], .0042, V(.52, .30, .27), sides=5, skin='head', ao=0, zone='skin', caps=False)

# ---------------------------------------------------------------- hair -------
def around(p): return np.arctan2(np.abs(p[..., 0]), p[..., 2])  # 0 at the face, pi at the nape
def cap(t, front=.385, side=.235, back=.08, a=(.72, 1.15, 1.9), k=.02):
    """Hair lying t thick on the skull, ending at a hairline that drops from the brow to the nape."""
    def f(p):
        b = around(p); line = front+(side-front)*sstep(a[0], a[1], b)+(back-side)*sstep(a[1]+.15, a[2], b)
        return smax(skull(p)-t, (line-p[..., 1])*.75, k)
    return f
def on_skull(az, y, out=0.):
    """A point on the scalp: az from the face (0) round to the nape (pi), + is +x."""
    c = V(0, .272, -.004); r = V(.214, .204, .206); h = (y-c[1])/r[1]; w = math.sqrt(max(0, 1-h*h))
    q = c+V(r[0]*w*sin(az), y-c[1], r[2]*w*cos(az)); n = unit((q-c)/(r*r)); return q+n*out
def lock(az0, y0, az1, y1, r=.045, out0=-.006, out1=.004, bow=.014, end=.011):
    """A lock of hair lying on the head from one place to another, full at the root and fine at the tip."""
    a = on_skull(az0, y0, out0); b = on_skull(az1, min(max(y1, .07), .474), out1); b[1] = y1; mid = on_skull((az0+az1)/2, (y0+y1)/2, (out0+out1)/2+bow)
    pts = bez([a, mid*2-(a+b)/2, b], 6); return chain(pts, [r*(1-i/5)**.7+end for i in range(6)], .01)
def strands(p, n):
    """Painted over white: long soft streaks running down from the crown, darker at the roots."""
    a = np.arctan2(p[:, 0], p[:, 2]); s = np.sin(a*17+p[:, 1]*9)*.5+np.sin(a*31-p[:, 1]*14+2)*.5
    return np.clip(.87+s*.075+sstep(.2, .48, p[:, 1])*.10, 0, 1)[:, None]*WHITE

def under_hat(f):
    """The same hair with a hat pressed onto it."""
    return lambda p: smax(f(p), np.minimum((p[..., 1]-HATLINE(p)+.004)*.9, skull(p)-.008), .022)

def hair(shape, tris, box=((-.34, -.1, -.36), (.34, .62, .32)), vox=.0085, extra=None, zone='hair', paint=strands):
    """
    Two models from one style: worn free, and under a hat. `shape` gives the base layer and the
    locks that lie on it; a dark line is painted wherever two locks meet, so each one reads.
    """
    def make(hatted):
        def thing(m):
            m.ground = False; m.ao_reach = .10; base, locks = shape(hatted) if shape is puffs else shape(); f = un([base, *locks], .010) if locks else base; g = under_hat(f) if hatted else f
            def shade(p, n):
                c = paint(p, n)
                if len(locks) < 2: return c
                D = np.sort(np.stack([l(p) for l in locks]+[base(p)+.004]), 0); return c*(.66+.34*sstep(.0, .014, D[1]-D[0]))[:, None]
            m.sdf(g, *box, vox, tris*(.8 if hatted else 1), shade, zone=zone); trim(m, skull)
            if extra: extra(m, hatted)
        return thing
    return make(False), make(True)

def mop():
    """The keeper's: a soft, tousled head of hair that could be anybody's."""
    fringe = [lock(.75, .445, .12, .352, .056, out1=.012), lock(.50, .462, -.32, .338, .060, out1=.014), lock(.20, .470, -.74, .318, .060, out1=.016), lock(-.25, .470, -1.08, .262, .056, out1=.016),
              lock(.90, .440, .62, .340, .050, out1=.014), lock(1.0, .430, 1.12, .262, .052, out1=.014)]
    sides = [lock(s*a, y, s*a1, y1, .056, out1=.018) for s in (-1, 1) for a, y, a1, y1 in ((1.75, .425, 1.92, .170), (2.15, .40, 2.35, .105), (2.65, .40, 2.80, .050))]+[lock(3.14, .42, 3.14, .060, .062, out1=.016)]
    tops = [chain(bez([on_skull(2.6, .44, -.015), on_skull(2.4, .46, .06), on_skull(1.9, .45, .085)+V(.0, .020, .0)], 5), [.044, .042, .034, .024, .012], .01),
            chain(bez([on_skull(-2.9, .44, -.015), on_skull(-2.7, .47, .06), on_skull(-2.0, .46, .075)+V(-.015, .0, .0)], 5), [.044, .042, .034, .024, .012], .01),
            chain(bez([on_skull(1.2, .47, -.015), on_skull(.6, .474, .050), on_skull(-.5, .47, .062)], 5), [.046, .044, .036, .026, .013], .01)]
    return cap(.012, .395, .268, .09, a=(.75, 1.2, 2.0)), fringe+sides+tops

def crop():
    """Short at the sides, with a brushed-up front."""
    L = [lock(a, .400, a*.7+.10, .466, .046, out0=.004, out1=.030-.030*abs(a), bow=.030-.018*abs(a), end=.016) for a in (-.66, -.33, 0, .33, .66)]+[lock(a, .455, a*1.1, .44, .050, out0=.004, out1=.014) for a in (-1.5, -.9, .9, 1.5)]
    return cap(.015, .398, .290, .120, a=(.70, 1.12, 2.0)), L

def scalp(n, y_line, seed=0):
    """Points spread evenly over the hairy part of the head."""
    out = []
    for i in range(n):
        y = 1-(i+.5)/n*1.75; w = math.sqrt(max(0, 1-y*y)); a = i*2.39996+seed; q = V(.214*w*sin(a), .272+.204*y, .206*w*cos(a)-.004)
        if q[1] > y_line(around(q[None])[0]): out.append((q, unit((q-V(0, .272, -.004))/V(.214, .204, .206)**2)))
    return out
def curls():
    """Loose round curls all over."""
    line = lambda b: .375 if b < .8 else .375-.15*min(1, (b-.8)/.5) if b < 1.3 else .225-.12*min(1, (b-1.3)/.7); rr = random.Random(3)
    return cap(.016, .395, .262, .10, a=(.75, 1.2, 2.0)), [ell(q+n*(.022+.010*rr.random()), (rr.uniform(.040, .052),)*3) for q, n in scalp(74, line)]
def bumpy(f, amp=.006, k=58.): return lambda p: f(p)-amp*(np.sin(p[..., 0]*k+1)*np.sin(p[..., 1]*k*.93+2)*np.sin(p[..., 2]*k*1.07+3)+.5*np.sin(p[..., 0]*k*1.7)*np.sin(p[..., 1]*k*1.8)*np.sin(p[..., 2]*k*1.6))
def springy(p, n): return np.clip(.86+.14*np.sin(p[:, 0]*62)*np.sin(p[:, 1]*57)*np.sin(p[:, 2]*66)+.10*sstep(.2, .5, p[:, 1]), 0, 1)[:, None]*WHITE
def cloudy(p, n): k = 33.; return np.clip(.84+.20*np.sin(p[:, 0]*k+1)*np.sin(p[:, 1]*k*.93+2)*np.sin(p[:, 2]*k*1.07+3)+.10*sstep(.2, .5, p[:, 1]), 0, 1)[:, None]*WHITE
def afro():
    """A big soft cloud of tight curls."""
    cloud = bumpy(ell((0, .318, -.030), (.292, .262, .262)), .015, 33.); face = un([ell((0, .165, .20), (.190, .225, .17)), *both(lambda s: ell((s*.25, .17, .075), (.085, .100, .10)))], .05)
    return (lambda p: smax(smax(cloud(p), -face(p), .03), .035-p[..., 1], .04)), []
def puffs(hatted=False):
    """A neat parting and two round puffs."""
    return un([cap(.010, .392, .262, .085, a=(.75, 1.2, 2.0)), *[bumpy(ell((s*(.215 if hatted else .222), .200 if hatted else .345, -.130 if hatted else -.085), (.110, .110, .106)), .010, 44.) for s in (-1, 1)]], .012), []
def parting(p, n): return springy(p, n)*(1-.35*sstep(.007, .002, np.abs(p[:, 0]))*(p[:, 1] > .3))[:, None]
def puff_ties(m, hatted):
    if hatted: return
    for s in (-1, 1): d = unit((s*.75, .30, -.28)); c = V(s*.163, .318, -.062); arm_hoop(m, c, d, .052, .014, P.uiStar, 12)
def bob():
    """A smooth bob with a full fringe."""
    fringe = [lock(a, .462, a*1.12, .334, .050, out1=.010) for a in (-.60, -.30, 0, .30, .60)]
    sides = [lock(s*a, .445, s*a*1.0, .070+.012*abs(a-2), .060, out0=.004, out1=.012, bow=.030, end=.024) for s in (-1, 1) for a in (1.02, 1.42, 1.85, 2.3, 2.78)]+[lock(3.14, .445, 3.14, .070, .060, out0=.004, out1=.012, bow=.030, end=.024)]
    return cap(.020, .360, .115, .085, a=(.78, .98, 1.5)), fringe+sides
def swept(to_y, to_z):
    """Hair drawn back from the brow to one point."""
    L = []
    for a in (-1.55, -1.1, -.65, -.22, .22, .65, 1.1, 1.55):
        y0 = .385 if abs(a) < .8 else .30; q0 = on_skull(a, y0, -.002); t = V(0, to_y, to_z); q1 = on_skull(math.copysign(min(2.5, abs(a)+1.25), a), .42 if abs(a) < 1.2 else .34, .012); L.append(chain(bez([q0, q1, t], 6), [.030, .042, .044, .040, .034, .028], .01))
    return L
def pony():
    tail = chain(bez([(0, .385, -.200), (0, .470, -.330), (.02, .260, -.400), (.035, .075, -.300)], 8), [.036, .052, .062, .064, .058, .046, .030, .012], .01)
    return cap(.012, .398, .268, .085, a=(.72, 1.15, 2.0)), swept(.375, -.185)+[tail, lock(.35, .455, -.85, .330, .040, out1=.010)]
def pony_tie(m, hatted): arm_hoop(m, (0, .392, -.222), (0, .45, -.9), .040, .0135, P.barnRed if not hatted else P.waterDeep, 14)
def bun():
    knot = [chain([V(.075*cos(a)*(1-i*.28), .205+.072*sin(a)*(1-i*.28), -.262-.020*i) for a in np.linspace(i, i+4.6, 8)], [.034]*8, .008) for i in range(2)]+[ell((0, .205, -.275), (.045, .045, .040))]
    return cap(.013, .396, .268, .085, a=(.72, 1.15, 2.0)), swept(.230, -.215)+knot
def plaits():
    """Two plaits over the shoulders."""
    L = [lock(s*a, .468, s*b, .20 if a > .5 else .33, .048, out1=.008) for s in (-1, 1) for a, b in ((.25, .78), (.9, 1.32), (1.6, 1.95), (2.3, 2.3))]; beads = []
    for s in (-1, 1):
        pts = bez([(s*.185, .165, -.055), (s*.235, .060, .0), (s*.215, -.050, .070), (s*.185, -.150, .105)], 7); beads += [ell(q+V(s*.007*(-1)**i, 0, .006*(-1)**i), (.046-.003*i, .034, .042-.003*i)) for i, q in enumerate(pts)]; beads.append(chain([pts[-1]+V(0, -.030, .006), pts[-1]+V(0, -.066, .012)], [.026, .012]))
    return cap(.013, .392, .262, .085, a=(.72, 1.15, 2.0)), L+beads
def plait_ties(m, hatted):
    for s in (-1, 1): arm_hoop(m, (s*.185, -.176, .110), (0, -1, .15), .022, .0105, P.chickenComb, 10)
def long():
    """Long loose waves down the back."""
    L = [lock(.55, .462, .95, .30, .052, out1=.014), lock(.45, .465, -.15, .375, .046, out1=.008), lock(.40, .470, -.85, .315, .054, out1=.014)]
    for s in (-1, 1):
        for a, x1, z1, y1 in ((1.15, .205, .040, .02), (1.55, .228, -.045, -.06), (2.0, .190, -.135, -.10), (2.55, .105, -.185, -.12)):
            q = on_skull(s*a, .44, .0); L.append(chain(bez([q, on_skull(s*a, .30, .055), V(s*x1*1.12, .12, z1*1.1), V(s*x1*.9, (y1+.12)/2, z1), V(s*x1, y1, z1)], 9), [.044, .052, .054, .054, .052, .050, .044, .034, .015], .01))
    L.append(chain(bez([on_skull(3.14, .44), on_skull(3.14, .30, .055), V(0, .12, -.235), V(0, -.13, -.205)], 8), [.044, .054, .056, .056, .052, .044, .034, .016], .01)); fall = un([ell((0, .10, -.135), (.170, .215, .070)), cap(.014, .392, .15, .06, a=(.70, 1.02, 1.5))], .03); return fall, L
def locs():
    """Shoulder-length locs, swept off the face."""
    L = []; rr = random.Random(5)
    for i, a in enumerate(np.linspace(-2.95, 2.95, 21)):
        s = math.copysign(1, a); b = abs(a); y1 = .30 if b < .55 else .045+.03*rr.random() if b > 1.25 else .13; e = s*max(b, .95) if b < .55 else a; top = on_skull(a, .455 if i % 2 else .43, .006)
        L.append(chain(bez([top, on_skull((a+e)/2, .36, .050), on_skull(e, max(y1, .10), .040)+V(0, min(0, y1-.10), 0)], 7), [.025, .027, .026, .025, .024, .023, .017], .004))
    return cap(.012, .392, .255, .085, a=(.72, 1.15, 1.9)), L
def thin():
    """Not much on top, and proud of it."""
    return (lambda p: smax(cap(.020, .5, .262, .095, a=(.9, 1.1, 2.0))(p), p[..., 1]-.345-.10*p[..., 2], .03)), [lock(s*a, .33, s*(a+.1), .14, .034, out1=.010) for s in (-1, 1) for a in (1.55, 2.0, 2.5, 3.0)]
def headscarf():
    """A soft headscarf, wrapped under the chin and over one shoulder."""
    over = un([lambda p: np.minimum(skull(p), FACE_GROWN(p)+.012)-.028, *both(lambda s: ell((s*.212, .200, -.012), (.050, .085, .075)))], .04); drape = un([ell((0, .015, -.008), (.150, .105, .138)), ell((0, -.060, .005), (.185, .060, .140)), ell((.035, -.085, .105), (.095, .085, .040))], .06)
    opening = ell((0, .215, .25), (.152, .158, .22)); return (lambda p: smax(smin(over(p), drape(p), .05), -opening(p), .016)), []
def folds(p, n):
    a = np.arctan2(p[:, 0], p[:, 2]); s = np.sin(p[:, 1]*52+np.sin(a)*5.5+a*1.5)
    return np.clip(.91+.07*s*sstep(.30, .10, p[:, 1])+.04*np.sin(a*9+p[:, 1]*12)*sstep(.1, .3, p[:, 1]), 0, 1)[:, None]*WHITE

# ---------------------------------------------------------------- faces' extras
def beard(m):
    m.ground = False; m.ao_reach = .10; f = FACE_GROWN; mouth = ell((0, .108, .20), (.068, .020+.004, .09)); y = lambda p: .118+.10*sstep(.13, .205, np.abs(p[..., 0]))+.0*p[..., 2]
    jaw = lambda p: smax(smax(f(p)-.013-.016*sstep(.12, .03, p[..., 1])*(p[..., 2] > 0), (p[..., 1]-y(p))*.8, .016), (-.015-p[..., 2])*.8, .02)
    tash = un([chain(bez([(s*.004, .141, .226), (s*.045, .146, .222), (s*.082, .112, .186)], 5), [.015, .018, .016, .012, .007]) for s in (-1, 1)], .008)
    g = un([lambda p: smax(jaw(p), -mouth(p), .012), tash], .012)
    m.sdf(bumpy(g, .0022, 120.), (-.23, -.02, -.06), (.23, .28, .28), .0075, 520, springy, zone='hair'); trim(m, f, .006)
def moustache(m):
    m.ground = False; t = un([chain(bez([(s*.003, .143, .228), (s*.045, .155, .232), (s*.092, .122, .190)], 6), [.016, .021, .021, .017, .012, .005]) for s in (-1, 1)], .008)
    m.sdf(t, (-.13, .08, .14), (.13, .19, .27), .006, 180, strands, zone='hair')
def glasses(m):
    m.ground = False
    for s in (-1, 1):
        yaw = s*.20; c = V(s*.088, .226, .243); x = V(cos(yaw), 0, -sin(yaw)); n = m.n(18, 10)
        m.tube([c+x*(.066*cos(t))+V(0, .061*sin(t), 0) for t in np.linspace(0, 2*pi, n+1)], .0068, WHITE, sides=5, taper=False, ao=0, caps=False, zone='frame')
        a = c+x*s*.066; m.tube([a+V(0, .014, 0), a+V(s*.026, .014, -.040), V(s*.226, .236, .02), V(s*.226, .222, -.045)], .0058, WHITE, sides=4, taper=False, ao=0, zone='frame')
    m.tube([V(-.025, .232, .252), V(0, .241, .258), V(.025, .232, .252)], .0062, WHITE, sides=5, taper=False, ao=0, caps=False, zone='frame')

# ---------------------------------------------------------------- hats -------
def brimmed(m, brim, crown, paint, seg=28, thick=.013, wave=0., front=0., rings=None):
    """A hat from profiles of (radius, height above the hat line), following the tilt of the head. Only the brim has an underside."""
    n = m.n(seg, 12)
    for prof, t in ((brim, thick), (crown, 0)):
        rows = []
        for r_, h in (prof if m.q == 1 else [prof[0], prof[len(prof)//2], prof[-1]]):
            out = sstep(.23, .36, r_); row = []
            for a in np.linspace(0, 2*pi, n, endpoint=False):
                f = sin(a); q = r_*(1-front*out*max(0, f)); z = q*.965*sin(a)-.004; row.append(V(q*cos(a), .318+.27*z*(1-.25*out)+h+out*(wave*sin(a*5+1)+front*.16*max(0, f)), z))
            rows.append(row)
        turned(m, rows, paint, t, rings)
    turned(m, [[V(q*cos(a), .318+.27*(q*.965*sin(a)-.004)+h, q*.965*sin(a)-.004) for a in np.linspace(0, -2*pi, n, endpoint=False)] for q, h in ((.240, .001), (.200, .012), (.160, .030))[::m.n(1, 2)]], '#8d7a52')  # the lining: no daylight between hat and brow
def band(m, r0, h, w, paint, **k):
    n = m.n(28, 12); turned(m, [[V(r_*cos(a), .318+.27*(r_*.965*sin(a)-.004)+y, r_*.965*sin(a)-.004) for a in np.linspace(0, 2*pi, n, endpoint=False)] for r_, y in ((r0, h), (r0+.004, h+w*.1), (r0-.001, h+w*.9), (r0-.006, h+w))[::m.n(1, 3)]], paint, **k)

def hat_cap(m):
    m.ground = False; m.ao_reach = .1; crown = un([lambda p: skull(p)-.026, ell((0, .345, -.008), (.226, .168, .216))], .03); f = lambda p: smax(crown(p), HATLINE(p)-.004-p[..., 1], .010)
    cloth = lambda p, n: np.clip(.96-.16*sstep(.030, .018, p[:, 1]-HATLINE(p)), 0, 1)[:, None]*WHITE
    m.sdf(f, (-.27, .22, -.27), (.27, .56, .27), .008, 420, cloth, zone='felt'); trim(m, skull)
    for a in (0, pi/3, 2*pi/3): # three seams crossing under the button
        line = []
        for t in np.linspace(-.46*pi, .46*pi, m.n(11, 6)):
            d = V(sin(t)*sin(a), cos(t), sin(t)*cos(a)); q = V(0, .33, -.008)+d*.4
            for _ in range(40): q = q-d*crown(q[None])[0]*.8
            if q[1] > HATLINE(q)+.02: line.append(q+d*.0005)
        m.tube(line, .0042, grey(.72), sides=3, taper=False, ao=0, caps=False, zone='felt')
    m.ball((0, .518, -.008), (.020, .012, .020), WHITE, 10, 6, zone='felt')
    az = np.linspace(-1.02, 1.02, m.n(13, 7)); rows = []
    for t in (0, .33, .66, 1):
        rows.append([V(.215*sin(a)*(1+.10*t), .318+.27*.2*cos(a)+.004-.030*t*t-.030*(abs(a)/1.02)**2*(1-.3*t)+.012*t, .205*cos(a)+.150*t*math.sqrt(max(0, 1-(a/1.12)**2))+.004) for a in az])
    m.sheet(rows, lambda p, n: np.clip(.97-.12*(n[:, 1] < 0), 0, 1)[:, None]*WHITE, .016, zone='felt')

def weave(p, n): a = np.arctan2(p[:, 0], p[:, 2]); return np.clip(hexc(P.straw)*(1.0+.05*np.sin(a*14))[:, None], 0, 1)
def hat_straw(m):
    """A wide, sun-bleached straw hat with a wobbly brim, a green ribbon and a daisy."""
    m.ground = False; m.ao_reach = .12
    brimmed(m, [(.392, -.020), (.366, -.012), (.340, -.006), (.314, -.003), (.288, -.001), (.262, .001), (.232, .004)], [(.237, .050), (.233, .076), (.227, .104), (.208, .147), (.165, .176), (.085, .190), (.006, .192)], weave, 26, .014, .012, .20, (.90, 1.04))
    band(m, .244, .010, .048, P.meadowDark, ao=.5); c = V(.187, .386, .163)
    for i in range(6): a = i*2*pi/6; d = unit((.74, .05, .66)); u = V(-d[2], 0, d[0]); m.ball(c+u*.026*cos(a)+V(0, .026*sin(a), 0), (.016, .016, .008), '#fdf8ec', m.n(5, 3), m.n(3, 2), rot=(0, .84, 0), ao=0)
    m.ball(c+unit((.74, .05, .66))*.008, (.013, .013, .009), P.uiStar, m.n(8, 5), m.n(4, 3), rot=(0, .84, 0), ao=0)
def hat_sun(m):
    """A floppy cotton sun hat: deep brim turned down, red ribbon and a bow."""
    m.ground = False; m.ao_reach = .12; cot = lambda p, n: np.clip(hexc('#fbf5e6')*(1-.10*sstep(.012, .006, np.abs((np.hypot(p[:, 0], p[:, 2]) % .036)-.018))*(np.hypot(p[:, 0], p[:, 2]) > .25))[:, None], 0, 1)
    brimmed(m, [(.362, -.080), (.346, -.052), (.312, -.020), (.268, .002), (.232, .012)], [(.239, .006), (.234, .050), (.230, .095), (.214, .145), (.172, .178), (.090, .194), (.006, .196)], cot, 28, .015, .007, .26)
    band(m, .246, .014, .052, P.barnRed, ao=.5); c = V(-.236, .352, .075); out = unit((-1, .05, .25))
    for s in (-1, 1): m.ball(c+V(.25, 0, 1)*s*.036+V(0, .006, 0), (.016, .027, .036), P.chickenComb, 10, 6, rot=(s*.35, -.25, 0), ao=.4); m.tube([c, c+V(0, -.03, s*.018)+out*.018, c+V(0, -.066, s*.032)+out*.026], [.012, .013, .016], P.barnRed, sides=4, taper=False, ao=.3)
    m.ball(c+out*.010, (.016, .016, .016), P.barnRed, 8, 6, ao=0)
def hat_bobble(m):
    """A thick knitted hat with a turned-up brim and a splendid bobble."""
    m.ground = False; m.ao_reach = .1; crown = un([lambda p: skull(p)-.024, ell((0, .355, -.010), (.222, .170, .212))], .03)
    rib = lambda p: .0035*np.cos(np.arctan2(p[..., 0], p[..., 2])*26)
    def knit(p, n): a = np.arctan2(p[:, 0], p[:, 2]); return np.clip(.90+.10*np.cos(a*13)*sstep(.50, .40, p[:, 1]), 0, 1)[:, None]*WHITE
    m.sdf(lambda p: smax(crown(p), HATLINE(p)+.02-p[..., 1], .01), (-.27, .26, -.27), (.27, .56, .27), .008, 360, knit, zone='felt'); trim(m, skull)
    def cuff(p): d = skull(p)-.028; h = np.abs(p[..., 1]-HATLINE(p)-.022)-.018; return np.linalg.norm(np.stack([np.maximum(np.abs(d)-.004, 0), np.maximum(h, 0)], -1), axis=-1)-.013-rib(p)
    m.sdf(cuff, (-.28, .21, -.28), (.28, .45, .28), .008, 480, lambda p, n: np.clip(.90+.10*np.cos(np.arctan2(p[:, 0], p[:, 2])*26), 0, 1)[:, None]*WHITE, zone='cuff'); trim(m, lambda p: skull(p)-.012)
    m.sdf(bumpy(ell((0, .565, -.012), (.074, .070, .074)), .011, 78.), (-.11, .46, -.12), (.11, .67, .1), .0075, 300, lambda p, n: springy(p, n)*hexc('#fdf6e6'))
def antennae(m):
    """A bee's feelers, tall enough to stand clear of any hat."""
    m.ground = False
    for s in (-1, 1): pts = bez([(s*.075, .445, .030), (s*.085, .600, .035), (s*.105, .680, .050), (s*.150, .690, .075)], 7); m.tube(pts, .0095, '#4b3626', sides=5, taper=False, ao=0); m.ball(pts[-1], .034, P.uiStar, 10, 7, ao=0)

SCARF = [('rainbow', [P.barnRed, P.carrot, P.uiStar, P.carrotLeaf, P.waterDeep]), ('red', [P.barnRed, '#ecc9a8', P.barnRed, '#a9493a']), ('blue', [P.enamelTrim, P.waterLight, P.enamelTrim, P.waterDeep])]
def stripes(m, path, across, w, t, sides, cols, k0=0):
    """Knitted tube in crisp stripes, one per step of the path; w and t are its half width and thickness."""
    pts = [V(*q) for q in path]; N = len(pts); sides = m.n(sides, max(4, sides//2)); rows = []
    for i, c in enumerate(pts):
        closed = np.linalg.norm(pts[0]-pts[-1]) < 1e-6; d = unit(pts[1]-pts[-2]) if closed and i in (0, N-1) else unit(pts[min(i+1, N-1)]-pts[max(i-1, 0)]); a = across(c); a = unit(a-d*(a@d)); b = np.cross(d, a); rows.append([(c+a*w*cos(h)+b*t*sin(h), unit(a*cos(h)/w+b*sin(h)/t)) for h in np.linspace(0, 2*pi, sides, endpoint=False)])
    for i in range(N-1):
        v = rows[i]+rows[i+1]; T = [x for j in range(sides) for x in ((j, (j+1) % sides, j+sides), ((j+1) % sides, (j+1) % sides+sides, j+sides))]
        m.raw([q for q, _ in v], [n for _, n in v], T, [c[(i+k0) % len(c)] for c in cols])
def scarf(m):
    """A thick knitted scarf, wound once and left hanging, fringe and all. The neck joint is the origin."""
    m.ground = False; m.coats = [c for c, _ in SCARF]; cols = [c for _, c in SCARF]; n = 20
    loop = [V(.107*sin(a), -.030+.10*(.101*cos(a))*-1, .101*cos(a)-.004) for a in np.linspace(pi, 3*pi, n+1)]
    stripes(m, loop, lambda c: V(c[0], 0, c[2]), .045, .047, 9, cols)
    for x, top, steps, lean, z in ((.056, -.045, 6, .10, .012), (-.008, -.050, 4, -.12, 0)):
        path = [V(x+lean*i*.034, top-i*.034, .140+z+.10*i*.034*(x > 0)) for i in range(steps+1)]; stripes(m, path, lambda c: V(1, 0, 0), .037, .013, 8, cols, 1)
        e = path[-1]
        for i in range(m.n(5, 4)): q = e+V(-.028+i*.014, .006, 0); m.tube([q, q+V((i-2)*.002, -.036, .002)], .0062, [c[(steps) % len(c)] for c in cols], sides=4, taper=False)

# ---------------------------------------------------------------- bodies -----
class Build:
    """Proportions of a figure, and the soft volumes every outfit is cut from."""
    def __init__(b, hip, knee, lx, sh, el, wr, neck, torso, thigh, sleeve=.058):
        b.hip, b.knee, b.lx, b.sh, b.el, b.wr, b.neck, b.thigh, b.sleeve = hip, knee, lx, sh, el, wr, neck, thigh, sleeve
        b.torso = un([ell(*e) for e in torso], .09)
        b.arm = [cone((s*sh[0], sh[1], 0), (s*el[0], el[1], 0), sleeve+.006, sleeve) for s in (-1, 1)]
        b.fore = [cone((s*el[0], el[1], 0), (s*wr[0], wr[1], .012), sleeve-.010, .037) for s in (-1, 1)]
        b.leg = [un([cone((s*lx, hip, 0), (s*lx*1.03, knee, .004), thigh, thigh*.80), cone((s*lx*1.03, knee, .004), (s*lx, .08, -.004), thigh*.80, thigh*.76)], .02) for s in (-1, 1)]
    def bones(b, m):
        m.bones([('body', None, (0, b.hip, 0)), ('head', 'body', (0, b.neck, 0)), ('armL', 'body', (-b.sh[0], b.sh[1], 0)), ('armR', 'body', (b.sh[0], b.sh[1], 0)),
                 ('foreL', 'armL', (-b.el[0], b.el[1], 0)), ('foreR', 'armR', (b.el[0], b.el[1], 0)), ('legL', 'body', (-b.lx, b.hip, 0)), ('legR', 'body', (b.lx, b.hip, 0)),
                 ('shinL', 'legL', (-b.lx, b.knee, 0)), ('shinR', 'legR', (b.lx, b.knee, 0))])
        m.extra['hand'] = [round(float(x), 4) for x in b.hand()]  # the right palm, from the elbow: where a tool or an animal is held
    def hand(b): d = unit(V(b.wr[0], b.wr[1], .012)-V(b.el[0], b.el[1], 0)); return V(b.wr[0]-b.el[0], b.wr[1]-b.el[1], .012)+d*.045
    def skin(b, p):
        """Each vertex follows the limbs it is nearest to."""
        D = [b.torso(p)]; T = []
        for k, s in enumerate((-1, 1)):
            e = V(s*b.el[0], b.el[1], 0); d = unit(V(s*b.wr[0], b.wr[1], .012)-V(s*b.sh[0], b.sh[1], 0))
            D.append(np.minimum(b.arm[k](p), b.fore[k](p))); T.append(sstep(-.035, .035, (p-e)@d))
        for k, s in enumerate((-1, 1)): D.append(b.leg[k](p)+(p[:, 0]*s < 0)*.1); T.append(sstep(b.knee+.035, b.knee-.035, p[:, 1]))
        D = np.stack(D, 1); w = np.clip(1-(D-D.min(1, keepdims=True))/.055, 0, 1)**2; o = np.zeros((len(p), 10)); o[:, 0] = w[:, 0]
        for q, (near, far) in enumerate(((2, 4), (3, 5), (6, 8), (7, 9))): o[:, near] = w[:, 1+q]*(1-T[q]); o[:, far] = w[:, 1+q]*T[q]
        return o
    def hands(b, m, bare=True, glove=None):
        """Forearms and mittens with a thumb."""
        for k, s in enumerate((-1, 1)):
            w = V(s*b.wr[0], b.wr[1], .012); d = unit(w-V(s*b.el[0], b.el[1], 0)); c = w+d*.040; tilt = (0, 0, math.atan2(d[0], -d[1]))
            palm = un([ell(c, (.036, .052, .044), tilt), ell(c+d*.030+V(0, 0, .006), (.030, .036, .039), tilt)], .03)
            thumb = cone(c+V(-s*.012, .020, .026), c+V(-s*.020, -.012, .060), .019, .0155)
            f = un([palm, thumb, *([b.fore[k]] if bare else [cone(w-d*.05, w, .036, .036)])], .022); lo = np.minimum(c, V(s*b.el[0], b.el[1], 0))-.09; hi = np.maximum(c, V(s*b.el[0], b.el[1], 0))+.09
            m.sdf(f, lo, hi, .0065, 190, WHITE if glove is None else glove, b.skin, zone='skin' if glove is None else '')
            if bare: trim(m, b.arm[k], .006)
    def boots(b, m, top=.185):
        """Chunky farm boots. In brown they are the everyday pair; in a bright colour, wellies."""
        for k, s in enumerate((-1, 1)):
            x = s*b.lx; r = b.thigh*.76+.010; bn = ('shinL', 'shinR')[k]; out = s*.10
            foot = un([ell((x+s*.004, .050, .048), (.066, .056, .090), (0, out, 0)), ell((x, .050, -.016), (.058, .056, .062)), cone((x, .07, -.006), (x, top+.05, -.004), r+.001, r+.009)], .05)
            f = inter(foot, lambda p: np.maximum(.016-p[..., 1], p[..., 1]-top)); sole = lambda p: smax(foot(p*V(1, 0, 1)+V(0, .045, 0))-.011, np.maximum(.002-p[..., 1], p[..., 1]-.028), .008)
            paint = lambda p, n: (.86+.10*sstep(.03, .12, p[:, 2])*sstep(.2, .8, n[:, 1])+.04*sstep(.1, top, p[:, 1]))[:, None]*WHITE
            m.sdf(f, (x-.12, -.01, -.12), (x+.12, top+.02, .18), .007, 190, paint, bn, zone='boots')
            m.sdf(sole, (x-.12, -.02, -.12), (x+.12, .04, .18), .006, 120, '#d8bd8e', bn, .5)
            hoop(m, (x, top-.004, -.004), r+.008, r+.008, .0105, WHITE, 16, skin=bn, zone='boots')
    def trousers(b, m, paint=None, tris=430):
        pelvis = ell((0, b.hip+.015, 0), (b.lx+.052, .085, .108)); f = lambda p: smin(pelvis(p), smin(b.leg[0](p), b.leg[1](p), .022), .05)
        def cloth(p, n): # a few soft creases at the knee and hip
            return (.93+.05*np.sin(p[:, 1]*95+p[:, 0]*30)*sstep(.09, .0, np.abs(p[:, 1]-b.knee)))[:, None]*WHITE
        m.sdf(lambda p: np.maximum(f(p), .10-p[:, 1]), (-.22, .08, -.16), (.22, b.hip+.13, .16), .0085, tris, paint or cloth, b.skin, zone='' if paint else 'trousers')

KID = Build(hip=.395, knee=.245, lx=.083, sh=(.138, .750), el=(.248, .645), wr=(.335, .556), neck=.84, thigh=.076,
            torso=[((0, .520, .006), (.153, .128, .128)), ((0, .640, .004), (.140, .130, .112)), ((0, .745, -.002), (.122, .072, .084))])

def shirt(m, b, hem, tris=660, cloth=None, sleeve_end=.030, flare=.016):
    """A soft shirt with a collar, a pocket, buttons and rolled sleeves."""
    sl = []
    for s in (-1, 1): e = V(s*b.el[0], b.el[1], 0); d = unit(V(s*b.wr[0], b.wr[1], .012)-e); sl.append(un([b.arm[(s+1)//2], cone(e, e+d*sleeve_end, b.sleeve, b.sleeve-.002)], .01))
    skirt = lambda p: b.torso(p)-.006-flare*sstep(hem+.16, hem, p[:, 1])
    def whole(p): return smin(skirt(p), np.minimum(sl[0](p), sl[1](p)), .035)
    f = lambda p: smax(whole(p), hem+.012*np.cos(p[:, 0]*14)*(p[:, 2] > 0)-p[:, 1], .012)
    cloth = cloth or (lambda p, n: np.clip(.90+.05*np.sin(p[:, 1]*40+p[:, 0]*25)*sstep(.10, .16, np.abs(p[:, 0]))+.05*sstep(hem, b.neck, p[:, 1]), 0, 1)[:, None]*WHITE)
    m.sdf(f, (-.42, hem-.04, -.19), (.42, b.neck+.04, .19), .0085, tris, cloth, b.skin, zone='shirt')
    for k, s in enumerate((-1, 1)):
        e = V(s*b.el[0], b.el[1], 0); d = unit(V(s*b.wr[0], b.wr[1], .012)-e)
        arm_hoop(m, e+d*(sleeve_end+.016), d, b.sleeve-.006, .0155, grey(1.0), 14, skin=('foreL', 'foreR')[k], zone='shirt')
    return f

def belt(m, b, y, rx, rz, col='#7a4e2c', w=.017, pouch=True):
    """A leather belt with a brass buckle, and a pouch at the hip for string and biscuits."""
    n = m.n(24, 12); lean = lambda a, r, dy: V((rx+r)*cos(a), y+dy, (rz+r)*sin(a)); P_ = [(.0, -w), (.007, -w*.8), (.007, w*.8), (.0, w)]
    turned(m, [[lean(a, r, dy) for a in np.linspace(0, 2*pi, n, endpoint=False)] for r, dy in P_], col, skin='body')
    for d in ((-1, 0), (1, 0), (0, -1), (0, 1)): c = V(d[0]*.021, y+d[1]*.017, rz+.011); m.box(c, (.007 if d[0] else .049, .041 if d[0] else .007, .008), BRASS, .003, skin='body', ao=0, seg=0)
    if pouch:
        a = math.radians(38); c = V((rx+.020)*cos(a), y-.030, (rz+.020)*sin(a)); ry = pi/2-a
        m.box(c, (.066, .070, .036), sh(col, 1.12), .014, (0, ry, 0), skin='body'); m.box(c+V(0, .022, 0)+V(sin(ry), 0, cos(ry))*.006, (.072, .036, .038), sh(col, .92), .012, (0, ry, 0), skin='body')
        m.ball(c+V(0, .008, 0)+V(sin(ry), 0, cos(ry))*.027, .007, BRASS, 8, 4, skin='body', ao=0)

def collar(m, b, f, paint=WHITE, zone='shirt', spread=.056):
    """Turned-down collar: a roll round the neck and two points."""
    y = b.neck-.032; hoop(m, (0, y, -.006), .078, .076, .0185, paint, 20, tilt=-.016, skin='body', zone=zone)
    for s in (-1, 1):
        a = onto(f, s*.012, y-.010)+V(0, 0, .010); pts = [a+V(0, .016, -.012), onto(f, s*(spread+.026), y+.006)+V(0, .012, .004), onto(f, s*spread, y-.052)+V(0, 0, .012), onto(f, s*.016, y-.026)+V(0, 0, .012)]
        c = sum(pts)/4; n = unit(np.cross(pts[1]-pts[0], pts[2]-pts[0])); n = n if n[2] > 0 else -n
        g = [[pts[0]+(pts[1]-pts[0])*u+((pts[3]+(pts[2]-pts[3])*u)-(pts[0]+(pts[1]-pts[0])*u))*v for u in (0, .5, 1)] for v in (0, .5, 1)]; m.sheet(g, paint, .012, skin='body', zone=zone)

def knee_patch(m, b, side=1, col='#e0b565'):
    """A mended knee, with stitches: these clothes get used."""
    leg = b.leg[(side+1)//2]; x = side*b.lx*1.03; y = b.knee+.020; patch(m, leg, np.linspace(x-.036, x+.036, 4), np.linspace(y-.036, y+.036, 4), col, .007, .003, skin=b.skin)
    for dx, dy, v in ((-.036, 0, 0), (.036, 0, 0), (0, -.036, 1), (0, .036, 1)):
        for k in m.n((-.014, .014), ()): q = [onto(leg, x+dx+(k if v else e), y+dy+(e if v else k))+V(0, 0, .007) for e in (-.007, .007)]; m.tube(q, .0026, CREAM, sides=3, taper=False, skin=b.skin, ao=0, caps=False)

def body_kid(m):
    b = KID; b.bones(m); b.trousers(m); knee_patch(m, b); b.boots(m); b.hands(m); f = shirt(m, b, .440, flare=.004); collar(m, b, f); belt(m, b, .432, .148, .124)
    m.tube([onto(f, .0, y)+V(0, 0, .001) for y in np.linspace(.770, .450, 9)], .0035, grey(.62), sides=4, taper=False, skin='body', ao=0, zone='shirt', caps=False)
    for y in (.728, .655, .582, .509): button(m, f, .0, y)
    patch(m, f, np.linspace(.040, .100, 4), np.linspace(.590, .665, 4), grey(.97), .008, skin='body', zone='shirt')
    patch(m, f, np.linspace(.037, .103, 4), (.652, .672), WHITE, .010, .004, skin='body', zone='shirt')

# -- the keeper's outfits, also worn by visiting children
def body_dungarees(m):
    """Dungarees over the shirt: a bib with a big pocket, and straps that cross at the back."""
    b = KID; b.bones(m); b.boots(m); b.hands(m); f = shirt(m, b, .49, 620, flare=0.); collar(m, b, f); Z = dict(skin='body', zone='trousers')
    waist = lambda p: smax(b.torso(p)-.013, p[..., 1]-.535, .012); legs = lambda p: smin(b.leg[0](p), b.leg[1](p), .022)
    pants = lambda p: np.maximum(smin(waist(p), smin(ell((0, b.hip+.015, 0), (b.lx+.052, .085, .112))(p), legs(p), .05), .05), .10-p[..., 1])
    m.sdf(pants, (-.22, .08, -.18), (.22, .56, .18), .0085, 640,
          lambda p, n: np.clip(.90+.05*np.sin(p[:, 1]*70+p[:, 0]*26)*sstep(.12, .0, np.abs(p[:, 1]-b.knee))+.06*sstep(.50, .535, p[:, 1]), 0, 1)[:, None]*WHITE, b.skin, zone='trousers')
    wide = lambda t: .098-.022*t; ys = np.linspace(.515, .690, 5)
    g = np.array([[onto(f, u*wide(i/4), y) for u in np.linspace(-1, 1, 6)] for i, y in enumerate(ys)]); q = g.reshape(-1, 3); q = q+grad(f, q)*.009; m.sheet(q.reshape(g.shape), grey(.95), .011, **Z)
    bib = lambda p: f(p)-.014; patch(m, bib, np.linspace(-.050, .050, 5), np.linspace(.555, .640, 4), WHITE, .009, .002, **Z); patch(m, bib, np.linspace(-.053, .053, 5), (.628, .650), grey(.86), .010, .004, **Z)
    for s in (-1, 1):
        over = [onto(f, s*.068, y)+V(0, 0, .012) for y in (.672, .715, .750)]+[over_top(f, s*.077, z)+V(0, .008, 0) for z in (.052, .022, -.012, -.042)]+[onto(f, s*x, y, -.5, 2, -1)-V(0, 0, .009) for x, y in ((.062, .745), (.030, .670), (-.005, .600), (-.040, .530))]
        rows = [[c+V(dx, 0, 0) for c in over] for dx in (-.0165, .0165)]; m.sheet(np.array(rows), grey(.98), .010, **Z)
        button(m, bib, s*.064, .672, .0135, BRASS, .008)
    knee_patch(m, b, -1, '#cf6f5a')
    for k, s in enumerate((-1, 1)): patch(m, pants, np.linspace(s*.080, s*.130, 3), np.linspace(.430, .490, 3), WHITE, .008, .002, **Z)

def body_raincoat(m):
    """A swingy raincoat, hood down on the shoulders, with wooden toggles."""
    b = KID; b.bones(m); b.trousers(m, tris=300); b.boots(m); b.hands(m, bare=False); Z = dict(skin='body', zone='coat'); hem = .335
    sl = []
    for s in (-1, 1): e = V(s*b.el[0], b.el[1], 0); w = V(s*b.wr[0], b.wr[1], .012); sl.append(un([cone((s*b.sh[0], b.sh[1], 0), e, .068, .064), cone(e, w-unit(w-e)*.005, .064, .062)], .02))
    def bell(p): # falls straight from the chest and flares to the hem, with a few soft folds
        t = np.clip((.70-p[..., 1])/(.70-hem), 0, 1); a = np.arctan2(p[..., 0], p[..., 2]); fold = 1+.030*t*np.cos(a*7)
        return (np.sqrt((p[..., 0]/(.142+.062*t))**2+(p[..., 2]/(.120+.058*t))**2)/fold-1)*(.12+.055*t)
    body = lambda p: smin(smax(bell(p), p[..., 1]-.70, .05), b.torso(p)-.012, .05); whole = lambda p: smin(body(p), np.minimum(sl[0](p), sl[1](p)), .04); f = lambda p: smax(whole(p), hem-p[..., 1], .014)
    def swing(p): w = b.skin(p); t = sstep(.46, .33, p[:, 1])*.35*(np.abs(p[:, 0]) < .23); o = np.zeros_like(w); r_ = sstep(-.06, .06, p[:, 0]); o[:, 0] = 1-t; o[:, 6] = t*(1-r_); o[:, 7] = t*r_; k = (p[:, 1] < .47) & (np.abs(p[:, 0]) < .215); w[k] = o[k]; return w
    m.sdf(f, (-.46, hem-.04, -.22), (.46, b.neck+.04, .22), .0085, 1150, lambda p, n: np.clip(.92+.06*sstep(.5, .8, p[:, 1])-.10*(p[:, 1] < hem+.016), 0, 1)[:, None]*WHITE, swing, zone='coat')
    for k, s in enumerate((-1, 1)): w = V(s*b.wr[0], b.wr[1], .012); d = unit(w-V(s*b.el[0], b.el[1], 0)); arm_hoop(m, w-d*.006, d, .054, .013, grey(.86), 14, skin=('foreL', 'foreR')[k], zone='coat')
    hood = un([chain([V(-.085, .800, .058), V(-.118, .812, -.015), V(-.085, .806, -.100), V(0, .796, -.142), V(.085, .806, -.100), V(.118, .812, -.015), V(.085, .800, .058)], [.020, .034, .046, .056, .046, .034, .020], .02), ell((0, .735, -.135), (.092, .075, .046))], .04)
    m.sdf(hood, (-.2, .62, -.24), (.2, .9, .12), .0085, 420, lambda p, n: np.clip(.98-.2*sstep(.2, .7, n[:, 1])*(np.hypot(p[:, 0], p[:, 2]+.02) < .105), 0, 1)[:, None]*WHITE, 'body', zone='coat')
    line = [onto(f, .0, y)+V(0, 0, .001) for y in np.linspace(.775, hem+.01, 9)]; m.tube(line, .004, grey(.60), sides=4, taper=False, skin='body', ao=0, zone='coat', caps=False)
    for y in (.705, .610, .515):
        c = onto(f, 0, y); m.tube([c+V(-.034, 0, .006), c+V(0, .003, .013), c+V(.034, 0, .006)], .0042, '#6d4a2d', sides=4, taper=False, skin='body', ao=0); m.cyl(c+V(.006, -.018, .013), c+V(.006, .018, .013), .0085, .0085, '#e3c08a', 8, .003, skin='body', ao=0)
    for s in (-1, 1): xs = np.linspace(s*.062, s*.140, 4); patch(m, f, xs, np.linspace(.405, .480, 3), grey(.96), .008, .001, **Z); patch(m, f, np.linspace(s*.058, s*.144, 4), (.462, .490), WHITE, .011, .004, **Z)

def body_bee(m):
    """A bumblebee: round and stripy, with gauze wings, a ruff and a very blunt sting."""
    b = KID; b.bones(m); b.trousers(m, '#4b3626', 300); b.boots(m); b.hands(m); YEL = mix(P.uiStar, P.grain, .4); DK = '#4b3626'
    tum = un([ell((0, .575, .004), (.192, .200, .172)), ell((0, .745, 0), (.120, .075, .088))], .06); sl = []
    for s in (-1, 1): e = V(s*b.el[0], b.el[1], 0); w = V(s*b.wr[0], b.wr[1], .012); sl.append(un([b.arm[(s+1)//2], cone(e, w-unit(w-e)*.03, b.sleeve, .050)], .01))
    whole = lambda p: smin(tum(p), np.minimum(sl[0](p), sl[1](p)), .035); f = lambda p: smax(whole(p), .398-p[..., 1], .02)
    fur = lambda col: lambda p, n: np.clip(hexc(col)*(.97+.06*np.sin(p[:, 0]*70)*np.sin(p[:, 1]*64))[:, None], 0, 1)
    m.sdf(f, (-.42, .37, -.21), (.42, b.neck+.04, .21), .008, 700, fur(YEL), b.skin)
    for y0, w_ in ((.665, .026), (.560, .030), (.452, .028)): # plush bands, standing a little proud
        bandv = lambda p: smax(smax(np.maximum(whole(p)-.010, -whole(p)-.022), np.abs(p[..., 1]+.10*p[..., 2]**2-y0)-w_, .014), tum(p)-.022, .01); m.sdf(bandv, (-.24, y0-.06, -.21), (.24, y0+.06, .21), .0075, 230, fur(DK), 'body'); trim(m, f, .004)
    for k, s in enumerate((-1, 1)):
        e = V(s*b.el[0], b.el[1], 0); w = V(s*b.wr[0], b.wr[1], .012); d = unit(w-e); arm_hoop(m, w-d*.034, d, .046, .015, DK, 14, skin=('foreL', 'foreR')[k]);
    ruff = un([ell((.094*cos(a), .800+.008*sin(a*3), .088*sin(a)-.004), (.034, .030, .034)) for a in np.linspace(0, 2*pi, 12, endpoint=False)], .012); m.sdf(ruff, (-.16, .74, -.16), (.16, .86, .16), .008, 260, CREAM, 'body')
    m.sdf(cone((0, .500, -.150), (0, .480, -.232), .034, .008), (-.06, .42, -.26), (.06, .57, -.1), .007, 60, DK, 'body')
    for s in (-1, 1):
        for (cx, cy, rx, ry, tilt) in ((.150, .735, .115, .062, .55), (.130, .610, .085, .046, -.25)):
            R = rotm(0, s*.45, s*tilt); rim = [R@V(s*rx*(1-cos(t))*1.0, ry*sin(t), 0)+V(s*.035, cy-.02, -.150) for t in np.linspace(0, 2*pi, 15)[:-1]]; c = sum(rim)/len(rim)
            m.sheet([[c+(q-c)*k for q in rim+rim[:1]] for k in (.04, .6, 1)], '#eef7fa', .006, skin='body', ao=.3); m.tube(rim+rim[:1], .0055, '#c9dfe6', sides=4, taper=False, skin='body', ao=0, caps=False)

# -- grown-ups
GROWN = Build(hip=.590, knee=.345, lx=.092, sh=(.156, 1.004), el=(.280, .884), wr=(.376, .780), neck=1.10, thigh=.084, sleeve=.060,
              torso=[((0, .735, .006), (.168, .155, .134)), ((0, .880, .002), (.160, .140, .122)), ((0, 1.000, -.002), (.140, .078, .090))])
def placket(m, f, top, hem, ys):
    m.tube([onto(f, .0, y)+V(0, 0, .001) for y in np.linspace(top, hem, 9)], .0035, grey(.62), sides=4, taper=False, skin='body', ao=0, zone='shirt', caps=False)
    for y in ys: button(m, f, .0, y)
def body_grown(m):
    """A loose shirt worn outside the trousers."""
    b = GROWN; b.bones(m); b.trousers(m); b.boots(m, .215); b.hands(m); f = shirt(m, b, .605, 860, flare=.016); collar(m, b, f); placket(m, f, 1.025, .62, (.965, .875, .785, .695))
    patch(m, f, np.linspace(.045, .112, 4), np.linspace(.860, .940, 4), grey(.97), .008, skin='body', zone='shirt')

def body_jumper(m):
    """A hand-knitted jumper with a band of pattern across the chest."""
    b = GROWN; b.bones(m); b.trousers(m); b.boots(m, .215); b.hands(m, bare=False); hem = .610; sl = []
    for s in (-1, 1): e = V(s*b.el[0], b.el[1], 0); w = V(s*b.wr[0], b.wr[1], .012); sl.append(un([b.arm[(s+1)//2], cone(e, w-unit(w-e)*.018, b.sleeve+.002, .052)], .01))
    whole = lambda p: smin(b.torso(p)-.012, np.minimum(sl[0](p), sl[1](p)), .035); f = lambda p: smax(whole(p), hem-p[..., 1], .012)
    def knit(p, n):
        c = np.tile(WHITE*.93, (len(p), 1)); y = p[:, 1];
        return c*(1-.10*(sstep(hem+.035, hem+.028, y)))[:, None]
    m.sdf(f, (-.46, hem-.04, -.20), (.46, b.neck+.04, .20), .0085, 1150, knit, b.skin, zone='shirt')
    for y0, size, tone, turn_ in ((.868, 1., CREAM, 0), (.826, .55, '#f0d489', .5), (.910, .55, '#f0d489', .5)): # rows of knitted diamonds
        for i in range(m.n(14, 14 if size == 1 else 0)):
            a = (i+turn_)*2*pi/14; d = V(sin(a), 0, cos(a)); q = V(0, y0, 0)+d*.5
            for _ in range(60): q = q-d*b.torso(q[None])[0]*.8
            if min(sl[0](q[None])[0], sl[1](q[None])[0]) < .03: continue
            rt = V(d[2], 0, -d[0]); q = q+d*.0155; m.raw([q+rt*.018*size, q+V(0, .024*size, 0), q-rt*.018*size, q-V(0, .024*size, 0)], [d]*4, [(0, 1, 2), (0, 2, 3)], tone, 'body', 0)
    hoop(m, (0, b.neck-.030, -.006), .080, .078, .021, grey(.90), 20, tilt=-.010, skin='body', zone='shirt')
    for k, s in enumerate((-1, 1)): w = V(s*b.wr[0], b.wr[1], .012); d = unit(w-V(s*b.el[0], b.el[1], 0)); arm_hoop(m, w-d*.016, d, .046, .0145, grey(.86), 14, skin=('foreL', 'foreR')[k], zone='shirt')
    hoop(m, (0, hem+.018, .004), .138, .114, .018, grey(.86), 24, skin='body', zone='shirt')

def body_frock(m):
    """A blouse and a full, swishing skirt over leggings."""
    b = GROWN; b.bones(m); b.trousers(m, tris=320); b.boots(m, .215); b.hands(m); f = shirt(m, b, .735, 700, flare=0.); collar(m, b, f); placket(m, f, 1.025, .76, (.965, .885, .805))
    na = m.n(36, 18); rows = []
    for i, t in enumerate(np.linspace(0, 1, m.n(6, 4))):
        rows.append([V((.146+.105*t**.8)*(1+.055*t*cos(9*a))*cos(a), .775-.365*t, .003+(.124+.098*t**.8)*(1+.055*t*cos(9*a))*sin(a)) for a in np.linspace(0, 2*pi, na, endpoint=False)])
    def swish(p): t = sstep(.70, .42, p[:, 1])*.55; r_ = sstep(-.12, .12, p[:, 0]); o = np.zeros((len(p), 10)); o[:, 0] = 1-t; o[:, 6] = t*(1-r_); o[:, 7] = t*r_; return o
    def cloth(p, n): a = np.arctan2(p[:, 2], p[:, 0]); return np.clip(.90+.08*np.cos(9*a)*sstep(.75, .5, p[:, 1])-.18*sstep(.448, .440, p[:, 1])*sstep(.424, .430, p[:, 1]), 0, 1)[:, None]*WHITE
    turned(m, rows, cloth, .010, skin=swish, zone='skirt'); hoop(m, (0, .772, .004), .149, .127, .014, grey(.82), 24, skin='body', zone='skirt')

def body_pip(m):
    """Pip's working clothes: a long canvas waistcoat that is mostly pockets, and a neckerchief."""
    b = GROWN; b.bones(m); b.trousers(m); b.boots(m, .215); b.hands(m); f = shirt(m, b, .66, 760, flare=0.); Z = dict(skin='body', zone='coat'); hem = .515
    def swish(p): w = b.skin(p); w[:, 2:6] = 0; w[:, 0] += 1e-6; t = sstep(.64, .50, p[:, 1])*.45; r_ = sstep(-.08, .08, p[:, 0]); o = np.zeros_like(w); o[:, 0] = 1-t; o[:, 6] = t*(1-r_); o[:, 7] = t*r_; return o
    def coat(p):
        d = np.minimum(b.torso(p)-.026-.014*sstep(.72, hem, p[..., 1]), ell((0, .60, .004), (.186, .17, .150))(p)); d = smax(d, hem-p[..., 1], .016)
        gap = .010+.075*sstep(.90, 1.06, p[..., 1])+.030*sstep(.70, hem, p[..., 1]); d = smax(d, np.minimum(gap-np.abs(p[..., 0]), p[..., 2])*.8, .010) # open down the front, with a deep neck
        for s in (-1, 1): d = smax(d, -cone((s*.150, 1.0, 0), (s*.30, .93, 0), .080, .10)(p), .012)  # armholes
        return smax(d, p[..., 1]-1.055, .012)
    m.sdf(coat, (-.26, hem-.03, -.22), (.26, 1.08, .22), .0085, 1000, lambda p, n: np.clip(.93+.05*sstep(.6, .9, p[:, 1])-.16*sstep(.026, .014, p[:, 1]-hem)-.14*sstep(.10, .02, np.abs(p[:, 0]))*sstep(.016, .006, np.abs(np.abs(p[:, 0])-.022-.075*sstep(.90, 1.06, p[:, 1])-.030*sstep(.70, hem, p[:, 1])))*(p[:, 2] > 0), 0, 1)[:, None]*WHITE, swish, zone='coat')
    trim(m, lambda p: b.torso(p)+.006, .006)
    outer = m.parts.pop(); m.parts.append(m.parts.pop(next(i for i, q in enumerate(m.parts) if m.zones[q['z']] == 'shirt'))); trim(m, coat, .012); m.parts.append(outer)
    for s in (-1, 1):
        for y0, y1, x0, x1 in ((.570, .670, .060, .140), (.815, .885, .058, .118)):
            patch(m, coat, np.linspace(s*x0, s*x1, 4), np.linspace(y0, y1, 3), sh('#ffffff', .95), .010, .001, **Z); patch(m, coat, np.linspace(s*(x0-.004), s*(x1+.004), 4), (y1-.020, y1+.008), WHITE, .012, .004, **Z); button(m, coat, s*(x0+x1)/2, y1-.008, .009, BRASS, .016)
    # a pair of gloves in one pocket and a pencil in the other
    c = onto(coat, -.088, .890)+V(0, .012, .010); m.cyl(c+V(0, -.02, 0), c+V(.006, .045, .004), .0065, .0065, '#d95c4a', 6, .002, skin='body', ao=0)
    c = onto(coat, .105, .690)+V(0, 0, .014)
    for dx, t in ((-.016, -.25), (.014, .22)): m.ball(c+V(dx, .012, 0), (.017, .032, .011), '#e9cf96', 8, 6, rot=(0, 0, t), skin='body', ao=.3)
    # neckerchief: a soft roll, knotted, with two points
    hoop(m, (0, 1.066, -.004), .084, .082, .023, '#f0d489', 20, tilt=-.016, skin='body'); m.ball((0, 1.046, .098), (.022, .019, .017), '#e3bf63', 10, 6, skin='body', ao=.4)
    for s in (-1, 1): a = V(s*.006, 1.042, .106); m.sheet([[a+V(-.006, .004, 0), a+V(.006, .004, 0)], [a+V(s*.026-.018, -.045, .022), a+V(s*.026+.018, -.037, .022)], [a+V(s*.044-.003, -.082, .024), a+V(s*.044+.003, -.080, .024)]], '#f0d489', .008, skin='body', ao=.4)

MODELS = {'head_kid': head, 'head_grown': lambda m: head(m, True), 'body_kid': body_kid, 'body_dungarees': body_dungarees, 'body_raincoat': body_raincoat, 'body_bee': body_bee,
          'body_grown': body_grown, 'body_jumper': body_jumper, 'body_frock': body_frock, 'body_pip': body_pip}
def add_hair(name, *a, **k): MODELS['hair_'+name], MODELS['hair_'+name+'_hat'] = hair(*a, **k)
add_hair('mop', mop, 1050)
add_hair('crop', crop, 700)
add_hair('curls', curls, 1250)
add_hair('afro', afro, 1000, paint=cloudy)
add_hair('puffs', puffs, 950, paint=parting, extra=puff_ties)
add_hair('bob', bob, 800)
add_hair('pony', pony, 900, extra=pony_tie, box=((-.34, -.1, -.46), (.34, .62, .32)))
add_hair('bun', bun, 850)
add_hair('plaits', plaits, 1000, extra=plait_ties, box=((-.34, -.26, -.36), (.34, .62, .32)))
add_hair('long', long, 1000, box=((-.34, -.16, -.36), (.34, .62, .32)))
add_hair('locs', locs, 1250, vox=.0075)
add_hair('thin', thin, 420)
MODELS['hair_headscarf'] = hair(headscarf, 800, box=((-.3, -.2, -.3), (.3, .6, .3)), paint=folds)[0]
MODELS |= dict(beard=beard, moustache=moustache, glasses=glasses, hat_cap=hat_cap, hat_straw=hat_straw, hat_sun=hat_sun, hat_bobble=hat_bobble, hat_antennae=antennae, scarf=scarf)
if __name__ == '__main__': build(MODELS)

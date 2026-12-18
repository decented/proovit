"""
The job rooms: the things a child picks up and counts, what they go in, and
the three rooms themselves. See ART.md for the look.

A job is seen from above and in front, about sixty degrees down, and close. So
tops matter most here, sides a little, undersides and backs not at all.

Clarity outranks beauty. Every piece is one strong colour and one shape that
still reads at sixty pixels, and nothing but a piece ever looks like a piece.
Pieces and vessels are built along +x and stand on y = 0; the game turns and
centres the pieces.
"""
from kit import *
from buildings import slab, spar, bend, pole, unit_, joints, toned, skinned, disc, decal, heart, straw_wisps, strap, IRON, BRASS, DARK, LEAF, LEAF2, clump, bloom, stone, X, Y, Z

METAL, METAL_DK = P.scoopMetal, P.scoopMetalDark
PALE_STRAW = mix(P.straw, '#ffffff', .45)

def polished(base, dark=None, lo=0., hi=.1, shine=.35):
    """Metal and enamel: deeper low down, a soft light where it rolls over to face the sky."""
    dark = dark if dark is not None else sh(base, .80)
    def f(p, n): return mixc(mixc(dark, base, sstep(lo, hi, p[:, 1])), '#ffffff', shine*sstep(.75, 1., n[:, 1]))
    return f

# ---- pieces ------------------------------------------------------------------
def carrot(m):
    """A whole plump carrot lying down: shoulders, creases, a whisker of root and a bushy green top."""
    m.ao_reach = .08; L, R = .172, .052; seg = 13
    creases = (.30, .52, .72); prof = [(.0015, -.030), (.005, -.012), (.011, .004)]
    body = lambda t: R*(.20+.80*math.sin(min(1, t*1.06)*pi/2)**.85)
    for a, b in zip((.12,)+creases, creases+(.92,)):
        prof += [(body((a+b)/2)*1.02, L*(a+b)/2)]
        if b in creases: prof += [(body(b-.035)*1.0, L*(b-.035)), (body(b)*.925, L*b), (body(b+.035)*1.0, L*(b+.035))]
    prof += [(R*1.0, L*.97), (R*.90, L*1.10), (R*.62, L*1.19), (R*.25, L*1.185), (0, L*1.17)]
    if m.q < 1: prof = [prof[i] for i in (0, 2, 3, 7, 11, len(prof)-5, len(prof)-4, len(prof)-3, len(prof)-1)]
    x0 = -L/2-.012
    def paint(p, n):
        t = (p[:, 0]-x0)/L; r = np.hypot(p[:, 1]-R, p[:, 2]); near = sum(np.exp(-((t-c)/.022)**2) for c in creases)
        c = mixc(P.carrot, P.carrotDark, np.clip(near*.95+.55*sstep(.02, -.15, t), 0, 1))
        c = mixc(c, mix(P.carrot, '#ffffff', .35), .55*sstep(.80, 1., n[:, 1])*(near < .2)*sstep(.1, .3, t))
        return mixc(c, P.carrotLeafDark, .9*sstep(1.165, 1.19, t)*sstep(.03, .015, r))
    m.lathe(prof, paint, c=(x0, R, 0), seg=seg, rot=(0, 0, -pi/2), smooth=3)
    q = m.parts[-1]; bow = lambda x: .006*np.sin((x-x0)/L*2.6); q['p'][:, 2] += bow(q['p'][:, 0])
    # The greens: five fat fronds, each a stalk with leaflets, fanned so the green reads from above.
    top = V(x0+L*1.15, R+.004, .002)
    for yaw, lift, l, col in ((-.80, .10, .098, P.carrotLeafDark), (.80, .10, .098, P.carrotLeafDark), (-.40, .30, .128, P.carrotLeaf), (.40, .30, .128, P.carrotLeaf), (0, .50, .140, P.carrotLeaf))[0 if m.q == 1 else 2:]:
        d = V(cos(lift)*cos(yaw), sin(lift), -cos(lift)*sin(yaw)); s = unit_(np.cross(Y, d)); up = np.cross(d, s)
        frond(m, top, d, s, up, l, col)
def frond(m, a, d, s, up, l, col):
    """One leaf: a soft lobed blade, like a chunky feather, arched along its stalk and domed across."""
    lobe = lambda t: .075+.175*math.sin(pi*min(1., t*.97+.05))**.8*(.80+.20*math.cos(2*pi*(t*3.1-.42)))
    ts = np.linspace(0, 1, m.n(10, 4)); P_ = []; n = len(ts); at = lambda t, u, h: a+d*l*t+s*l*u+up*l*(.13*sin(t*pi)+h)
    for t in ts: w = lobe(t) if t < 1 else .05; P_ += [at(t, -w, -.03), at(t, 0, .085*sin(pi*(.1+.8*t))), at(t, w, -.03)]
    T_ = [q for i in range(n-1) for j in (0, 1) for q in ((i*3+j, i*3+j+1, i*3+3+j), (i*3+j+1, i*3+4+j, i*3+3+j))]
    k = np.arange(n*3); mid = k % 3 == 1; dip = np.array([lobe(t)/.25 for t in ts for _ in range(3)])
    def paint(p, n_): return np.where(mid[:, None], sh(col, m.n(1.22, 1.)), mixc(sh(col, .80), col, sstep(.72, .95, dip)))
    skinned(m, np.array(P_), T_, paint, up=up, ao=.35)
    if m.q == 1: m.raw(np.array(P_)-up*.005, np.tile(-up, (n*3, 1)), T_, sh(col, .62), ao=0)

def strawBale(m):
    """The bale that stands in the farm's barn, small enough to carry: plump, tied twice, whiskery."""
    m.ao_reach = .07; L, H, W = .212, .128, .150; rr = random.Random(5)
    for i, (w, l, dx) in enumerate(((W, L, 0), (W*.965, L*.975, .003), (W*.99, L*.995, -.002))):
        h = H/3; tone = (P.strawDark, mix(P.straw, P.strawDark, .45), P.straw)[i]
        slab(m, (dx, h*(i+.5), 0), (l, h*1.04, w), tone, .013, axis=0, long=3 if i == 2 else 1, wobble=.0015, seed=i+3, var=.015, pale=.12, ao=.7)
    # Stalks lying along it, proud of the top and the front, in three shades: this is what says straw from above.
    cols = (P.strawDark, PALE_STRAW, P.straw, mix(P.strawDark, P.woodDark, .18))
    for i in range(m.n(19, 5)):
        z = (i+.5)/m.n(19, 5)*W*.92-W*.46; l = L*rr.uniform(.55, 1.06); x = rr.uniform(-.018, .018); a = rr.uniform(-.07, .07)
        stalk(m, V(x-l/2, H+.0005, z-a*l/2), V(x+l/2, H+.0005, z+a*l/2), .0044, cols[i % 4])
    for i in range(m.n(13, 0)):
        y = (i+.5)/13*H*.94+.004; l = L*rr.uniform(.5, 1.04); x = rr.uniform(-.02, .02)
        stalk(m, V(x-l/2, y, W/2+.0005), V(x+l/2, y+rr.uniform(-.006, .006), W/2+.0005), .0042, cols[(i+2) % 4], face=Z)
    for x in (-.050, .050):
        a, b = H+.0045, W/2+.0045; q = [(x, .002, b), (x, a-.014, b+.001), (x, a, b-.014), (x, a+.001, 0), (x, a, -b+.014), (x, a-.014, -b), (x, .002, -b)]
        m.tube(q if m.q == 1 else q[::2], .0062, P.twine, sides=5, taper=False, caps=False, ao=.2)
    m.ball((.050, H+.009, W/2-.030), (.011, .008, .010), P.twine, 6, 4, ao=0)
    if m.q == 1: [m.tube([(.050, H+.010, W/2-.030), (.050+sx*.016, H+.013, W/2-.018), (.050+sx*.022, H+.005, W/2-.004)], .0040, P.twine, sides=3, ao=0) for sx in (-1, 1)]
    for i in range(m.n(20, 6)):   # the whiskery ends
        s = 1 if i % 2 else -1; y, z = rr.uniform(.012, H-.008), rr.uniform(-W*.44, W*.44); a = V(s*(L/2-.010), y, z); e = a+V(s*m.n(rr.uniform(.026, .046), .046), rr.uniform(-.014, .012), rr.uniform(-.014, .014)); stalk(m, a, e, .0055, cols[i % 4], tip=.4)
def stalk(m, a, b, r, col, face=Y, tip=.75):
    """One stalk: a three-sided sliver, closed at neither end because nobody can see in."""
    d = unit_(b-a); s = unit_(np.cross(d, V(*face) if abs(d@V(*face)) < .9 else Z)); u = unit_(np.cross(s, d)); u = u*np.sign(u@V(*face) or 1)
    P_ = np.array([a-s*r, a+u*r, a+s*r, b-s*r*tip, b+u*r*tip, b+s*r*tip]); N_ = np.array([unit_(u*.5-s), u, unit_(u*.5+s)]*2)
    m.raw(P_, N_, [(0, 1, 3), (1, 4, 3), (1, 2, 4), (2, 5, 4)], col, ao=.15)

def grainHeap(m):
    """A golden double handful: a soft mound packed with fat kernels."""
    m.ao_reach = .05; R, H = .134, .072; dome = lambda r: H*max(0., 1-(r/R)**2.4)
    m.lathe([(R, 0), (R*.93, dome(R*.93)), (R*.78, dome(R*.78)), (R*.5, dome(R*.5)), (R*.22, dome(R*.2)), (0, H)], lambda p, n: mixc(mix(P.grainDark, P.woodDark, .30), P.grainDark, sstep(0, .03, p[:, 1])), seg=22, smooth=3)
    tones = (P.grain, mix(P.grain, '#ffffff', .22), P.grain, mix(P.grain, P.grainDark, .45)); k = m.n(41, 17)
    for i in range(k):
        a = i*2.39996+.4; r = R*.97*math.sqrt((i+.35)/k); up = unit_(V(cos(a), 0, sin(a))*(2.4*H/R*(min(r/R, .9))**1.4)+Y); s = m.n(.0198, .034)
        kernel(m, V(cos(a)*r, max(dome(r), s*.55), sin(a)*r), up, i*2.17, s, tones[i % 4])
    for q in m.parts: q['p'][:, 0] *= OVAL; q['p'][:, 2] /= OVAL   # tipped out of two hands, so a little longer than it is deep
OVAL = 1.04
def kernel(m, c, up, turn, s, col):
    """One plump grain, the half that shows."""
    a = unit_(np.cross(up, V(cos(turn), .05, sin(turn)))); b = np.cross(a, up); k = m.n(8, 5); P_ = [c+up*s*.80]; N_ = [up]
    if m.q == 1:
        for j in range(5): t = 2*pi*j/5+.3; v = a*cos(t)*1.36+b*sin(t)*.88; P_.append(c+v*s*.74+up*s*.46); N_.append(unit_(v*.8+up*.8))
    o = len(P_); k = 6
    for j in range(k): t = 2*pi*j/k; v = a*cos(t)*1.42+b*sin(t)*.92; P_.append(c+v*s-up*s*.15); N_.append(unit_(v+up*.15))
    if m.q == 1: T_ = [(0, 1+j, 1+(j+1) % 5) for j in range(5)]+[q for j in range(5) for q in ((1+j, 6+j, 6+j+1), (1+j, 6+(j+1) % 6, 1+(j+1) % 5))]+[(1, 11, 6)]
    else: T_ = [(0, 1+j, 1+(j+1) % k) for j in range(k)]
    m.raw(np.array(P_), np.array(N_), T_, lambda p, n: mixc(mix(col, P.grainDark, .55), col, sstep(-.1, .35, (p-c)@up/s)), ao=.25)

def feedScoop(m):
    """A tin scoop heaped with pellets: a round-bottomed trough with a rolled rim and a turned wooden handle."""
    m.ao_reach = .10; W = .078; x1, x0 = .068, -.098; h = lambda x: .030+(.092-.030)*sstep(-.11, .05, np.array(x))
    sec = np.linspace(-1, 1, m.n(9, 5)); xs = np.linspace(x0, x1, m.n(5, 3)); nose = lambda t: -.030*(1-t*t)
    def skin(d): return [[(x+(nose(u) if i == 0 else nose(u)*.35 if i == 1 and m.q == 1 else 0), max(d, (.004+d+(h(x)-.004)*abs(u)**3.2)), u*(W-d)) for u in sec] for i, x in enumerate(xs)]
    out, inn = np.array(skin(0)), np.array(skin(.006))
    idx = lambda a, b: [q for i in range(a-1) for j in range(b-1) for q in ((i*b+j, i*b+j+1, i*b+b+j), (i*b+j+1, i*b+b+j+1, i*b+b+j))]
    grid = idx(len(xs), len(sec)); c = np.array([0, .06, 0])
    P_ = out.reshape(-1, 3); N_ = np.cross(np.gradient(out, axis=0), np.gradient(out, axis=1)).reshape(-1, 3); N_ /= np.linalg.norm(N_, axis=1, keepdims=True); N_ *= np.where(np.einsum('ij,ij->i', N_, P_-V(*c)*V(0, 1, 0)-P_*V(1, 0, 0)) < 0, -1, 1)[:, None]
    m.raw(P_, N_, grid, polished(METAL, METAL_DK, .0, .05, 0)); m.raw(inn.reshape(-1, 3), -N_, grid, METAL_DK, ao=.8)
    rim = [(x, h(x)+.002, -W+.002) for x in xs[::-1]]+[(x0+nose(u), .004+h(x0)*abs(u)**3.2+.003, u*W) for u in np.linspace(-.9, .9, m.n(7, 3))]+[(x, h(x)+.002, W-.002) for x in xs]
    m.tube(rim, .0062, sh(METAL, 1.25), sides=3, taper=False, caps=False, ao=.2)
    back = [(u*W, .004+(h(x1)-.004)*abs(u)**3.2) for u in sec]; m.prism([(z, y) for z, y in back]+[(W*.6, .104), (-W*.6, .104)], -.004, .005, lambda p, n: mixc(METAL_DK, METAL, sstep(.02, .10, p[:, 1])), rot=(0, pi/2, 0), at=(x1, 0, 0))
    m.lathe([(0, 0), (.020, 0), (.020, .012), (.013, .020), (.018, .055), (.014, .080), (0, .085)], lambda p, n: mixc(METAL_DK, mixc(P.woodLight, P.woodDark, .5*sstep(.2, -.8, n[:, 1])), sstep(x1+.015, x1+.018, p[:, 0])), c=(x1+.002, .064, 0), rot=(0, 0, -pi/2+.10), seg=6, smooth=.5)
    # Pellets: short fat rods, like the ones in the sack, heaped over the rim.
    rr = random.Random(3); m.ball((-.018, .048, 0), (.072, .042, .062), P.feedPelletDark, 7, 4, ao=.6)
    spots = [(-.088, .036, -.026), (-.090, .036, .024), (-.060, .062, -.044), (-.066, .066, .004), (-.056, .062, .046), (-.026, .080, -.030), (-.028, .084, .020), (.004, .084, -.048), (.010, .094, -.006), (.006, .084, .042), (.040, .086, -.022), (.036, .086, .026)]
    for i, (x, y, z) in enumerate(spots if m.q == 1 else spots[1::2]):
        a = i*1.9; d = V(cos(a), rr.uniform(-.25, .25), sin(a)); d /= np.linalg.norm(d); r = m.n(.0165, .024); col = (P.feedPellet, sh(P.feedPellet, 1.16), mix(P.feedPellet, P.feedPelletDark, .5))[i % 3]
        pellet(m, V(x, y, z), d, r, r*1.15, col)
def pellet(m, c, d, r, h, col):
    """A pressed pellet: a stubby rod with softened ends."""
    x = unit_(np.cross(d, Y if abs(d[1]) < .9 else X)); y = np.cross(d, x); k = m.n(6, 5); P_, N_ = [], []
    for t, rr_, nd in ((-h, r*.72, -.9), (-h*.72, r, -.25), (h*.72, r, .25), (h, r*.72, .9)) if m.q == 1 else ((-h, r*.85, -.4), (h, r*.85, .4)):
        for j in range(k): a = 2*pi*j/k; s = x*cos(a)+y*sin(a); P_.append(c+d*t+s*rr_); N_.append(unit_(s+d*nd))
    rings = len(P_)//k; T_ = [q for i in range(rings-1) for j in range(k) for q in ((i*k+j, i*k+(j+1) % k, i*k+k+j), (i*k+(j+1) % k, i*k+k+(j+1) % k, i*k+k+j))]
    for e, s in ((0, -1), (rings-1, 1)): T_ += [(e*k, e*k+j, e*k+j+1) for j in range(1, k-1)] if s > 0 or m.q == 1 else []
    m.raw(np.array(P_), np.array(N_), T_, col, ao=.45)

def waterFace(m, r, k):
    """A bright disc of water, domed the least bit at its edge where it clings to the tin, two glints on it."""
    m.ground = False; rings = [(r*.34, .0030), (r*.68, .0030), (r*.90, .0038), (r, .0060)]
    disc(m, (0, 0, 0), rings if m.q == 1 else rings[1::2], m.n(k, 9), lambda p, n: mixc(P.water, P.waterDeep, .55*sstep(r*.72, r, np.hypot(p[:, 0], p[:, 2]))), ao=0)
    glint = lambda cx, cz, a, b, t: decal(m, [(cx+a*cos(s)*cos(t)-b*sin(s)*sin(t), cz+a*cos(s)*sin(t)+b*sin(s)*cos(t)) for s in np.linspace(0, 2*pi, m.n(10, 6), endpoint=False)], (0, .0038, 0), Y, P.waterLight, up=-Z, ao=0)
    glint(-r*.30, r*.34, r*.36, r*.15, .55); glint(r*.12, r*.60, r*.09, r*.07, 0)
def dipperWater(m): waterFace(m, .0745, 16)
def jugWater(m): waterFace(m, .0600, 14)
def dipper(m):
    """A tin dipper, brim full: a round cup with a rolled rim and a long strap of a handle to hook on the barrel."""
    m.extra['waterAt'] = [0, .078, 0]; m.ao_reach = .08; r0, r1, H = .054, .082, .100; at = lambda y: r0+(r1-r0)*(y/H)**.7
    m.lathe([(0, .002), (r0*.86, 0), (r0, .008), (at(.035), .035), (at(.070), .070), (r1-.002, H-.006)], polished(METAL, METAL_DK, .0, .06, 0), seg=18)
    m.lathe([(at(.034)+.0015, .026), (at(.034)+.0055, .031), (at(.040)+.0055, .041), (at(.044)+.0015, .046)], METAL_DK, seg=18, smooth=3, ao=.3)
    m.lathe([(r1-.004, H), (at(.075)-.004, .074), (0, .072)], METAL_DK, seg=18, ao=.5)
    ring(m, H-.001, r1, .0105, sh(METAL, 1.22), 18)
    a = .16; p0 = V(r1-.022, H+.004, 0); d = V(cos(a), sin(a), 0); e = p0+d*.150
    spar(m, p0, e, .032, .013, lambda p, n: mixc(METAL, sh(METAL, 1.3), sstep(.6, 1, n[:, 1])), r=.005, ao=.3)
    m.ball(p0+V(.012, .009, 0), (.008, .005, .008), METAL_DK, m.n(7, 4), m.n(4, 2), ao=0); m.cyl(e-V(0, .009, 0), e+V(0, .009, 0), .023, .023, METAL, seg=12, r=m.n(.005, 0)); decal(m, [(.009*cos(t), .009*sin(t)) for t in np.linspace(0, 2*pi, 9, endpoint=False)], e+V(.002, .009, 0), Y, sh(METAL_DK, .6), up=Z, ao=0, lift=.0006)
def ring(m, y, R, r, col, seg=20, sides=None, c=(0, 0), **k):
    """A rolled rim: a plain round ring lying flat."""
    seg = m.n(seg, max(8, int(seg*.45))); sides = m.n(sides or 6, 4); P_, N_, T_ = [], [], []
    for i in range(seg):
        a = 2*pi*i/seg
        for j in range(sides): b = 2*pi*j/sides; n = V(cos(a)*cos(b), sin(b), sin(a)*cos(b)); P_.append(V(c[0]+cos(a)*R, y, c[1]+sin(a)*R)+n*r); N_.append(n)
    for i in range(seg):
        for j in range(sides): q = i*sides+j; w = i*sides+(j+1) % sides; s, t = ((i+1) % seg)*sides+j, ((i+1) % seg)*sides+(j+1) % sides; T_ += [(q, w, s), (w, t, s)]
    m.raw(np.array(P_), np.array(N_), T_, col, ao=k.pop('ao', .3), **k)
def jug(m):
    """The kitchen jug: cream enamel with blue bands, a pinched lip and a generous handle."""
    m.extra['waterAt'] = [0, .116, 0]; m.ao_reach = .08; BLUE = P.enamelTrim; prof = [(0, .002), (.054, 0), (.063, .006), (.078, .026), (.0835, .052), (.079, .078), (.066, .104), (.0615, .120), (.066, .134)]; lip = .030; top = .134
    def pinch(q): w = np.exp(-((np.arctan2(q[:, 2], -q[:, 0]))/.42)**2)*sstep(.096, .134, q[:, 1]); q[:, 0] -= w*lip; q[:, 1] += w*.010
    def paint(p, n): y = p[:, 1]; return mixc(P.enamel, mix(P.enamel, P.enamelTrim, .28), sstep(.03, -.01, y))
    m.lathe(prof, paint, seg=18, smooth=3); pinch(m.parts[-1]['p'])
    for y, r, w in ((.062, .0838, .0065), (.078, .0796, .0030)): m.lathe([(r-.001, y-w), (r+.0030, y), (r-.003, y+w)], BLUE, seg=18, smooth=3, ao=.2)
    m.lathe([(.0625, .134), (.0600, .1185), (0, .113)], lambda p, n: mixc(P.waterDeep, mix(P.enamel, P.enamelTrim, .25), sstep(.119, .128, p[:, 1])), seg=18, smooth=.3, ao=.3); pinch(m.parts[-1]['p']); ring(m, top, .0655, .0068, BLUE, 18, 5); pinch(m.parts[-1]['p'])
    m.tube(bez([(.058, .112, 0), (.118, .132, 0), (.140, .072, 0), (.074, .028, 0)], m.n(9, 4)), .0120, lambda p, n: mixc(P.enamel, mix(P.enamel, P.enamelTrim, .2), sstep(.2, -.8, n[:, 1])), sides=6, taper=False, ao=.5)

# ---- what the pieces go in ------------------------------------------------------
# Walls stay low: a deep one would hide a piece from the child who is counting. The floor
# inside is always darker than the rim, so whatever lies there is what the eye finds.
CW, CD, CH = 1.32, 1.32*.7, .17          # CRATE_W, its depth and CRATE_H in vesselArt.ts
PULP = mix(P.rabbitGrey, P.woodLight, .45)
def bowl(m):
    """An enamel feeding bowl: sea-blue outside, cream inside, a fat rolled rim and one painted line."""
    m.ao_reach = .22; k = 40; line = lambda y: np.exp(-((y-.138)/.007)**2)
    m.lathe([(.455, 0), (.485, .010), (.520, .040), (.575, .100), (.612, .160)], lambda p, n: mixc(P.bowlEnamelDark, P.bowlEnamel, sstep(.01, .12, p[:, 1])), seg=k, smooth=3)
    m.lathe([(.592, .172), (.584, .150), (.581, .143), (.575, .131), (.571, .125), (.548, .104), (.500, .093), (.35, .090), (0, .090)], lambda p, n: mixc(mixc(P.enamel, mix(P.enamel, P.bowlEnamel, .22), sstep(.45, .56, np.hypot(p[:, 0], p[:, 2]))*(1-line(p[:, 1]))), P.bowlEnamel, line(p[:, 1])), seg=k, smooth=3, ao=.55)
    ring(m, .170, .603, .021, lambda p, n: mixc(P.bowlEnamelDark, mix(P.bowlEnamel, '#ffffff', .45), sstep(.55, 1, n[:, 1])), k, 7)
def pail(m):
    """A tin pail, its wire handle fallen back with a turned wooden grip on it."""
    m.ao_reach = .22; k = 34; r0, r1 = .50, .62; at = lambda y: r0+(r1-r0)*y/CH; DEEP = mix(METAL_DK, P.uiInk, .52)
    m.lathe([(r0-.02, 0), (r0, .012), (at(.05), .05), (at(.11), .11), (r1, CH)], polished(METAL, METAL_DK, 0, .12, 0), seg=k, smooth=3)
    m.lathe([(r1-.014, CH), (at(.08)-.012, .08), (r0+.005, .046), (r0-.03, .040), (0, .040)], lambda p, n: mixc(DEEP, mix(METAL_DK, DEEP, .45), sstep(.04, .17, p[:, 1])), seg=k, smooth=.9, ao=.5)
    for y in (.042, .112): m.lathe([(at(y-.013)+.001, y-.013), (at(y)+.011, y), (at(y+.013)+.001, y+.013)], METAL_DK, seg=k, smooth=3, ao=.3)
    ring(m, CH, r1-.004, .020, sh(METAL, 1.28), k, 6); t = .16; arc = lambda a: V(.6*cos(a), CH+.005+.6*sin(a)*sin(t), -.6*sin(a)*cos(t))
    m.tube([arc(a) for a in np.linspace(0, pi, m.n(19, 10))], .0115, METAL_DK, sides=5, taper=False, ao=.2)
    m.tube([arc(a)+V(0, .002, 0) for a in np.linspace(pi/2-.22, pi/2+.22, m.n(6, 4))], [.026, .032, .034, .034, .032, .026], P.woodDark, sides=7, taper=False, ao=.2)
    for s in (-1, 1): slab(m, (s*.627, CH-.028, 0), (.040, .062, .075), METAL_DK, .010, var=0, pale=0)
def crate(m):
    """A slatted crate, nailed together by somebody patient, with a heart sawn in the front to lift it by."""
    m.ao_reach = .2; W, D = CW, CD; n = 6; FLOOR = sh(P.woodDark, .82)
    for i in range(n): z = -D/2+.02+(i+.5)*(D-.04)/n; slab(m, (0, .028, z), (W-.05, .044, (D-.04)/n-.010), FLOOR, .008, seed=i+1, var=.05, pale=0, ao=.8, axis=0, caps=False)
    for i, y in enumerate((.072, .146)):
        for s in (-1, 1):
            slab(m, (0, y, s*(D/2-.020)), (W-.012, .064, .034), mix(P.woodDark, P.woodLight, .22), .012, seed=i*2+s+5, long=3, wobble=.0022, var=.06, axis=0)
            slab(m, (s*(W/2-.020), y, 0), (.034, .064, D-.07), mix(P.woodDark, P.woodLight, .22), .012, seed=i*2+s+11, long=2, wobble=.0018, var=.06, axis=2, caps=False)
    for sx in (-1, 1):
        for sz in (-1, 1): slab(m, (sx*(W/2-.034), (CH+.03)/2, sz*(D/2-.034)), (.062, CH+.03, .062), P.woodLight, .014, seed=sx+sz*3+20, var=.04, pale=.25, axis=1, caps=1)
    if m.q == 1:
        for sx in (-1, 1):
            for y in (.072, .146): m.ball((sx*(W/2-.10), y, D/2-.002), (.0075, .0075, .004), IRON, 6, 4, ao=0)
    h = [(x, y) for x, y in heart(.062, m.n(16, 8))]; decal(m, h, (0, .112, D/2-.0015), Z, DARK, ao=0, lift=.0012); decal(m, [(x*1.28, y*1.28+.001) for x, y in h], (0, .112, D/2-.0025), Z, mix(P.woodDark, P.woodLight, .75), ao=0, lift=.0012)
def tray(m):
    """An egg tray of pressed pulp, as on the egg stall, but plain inside: it must not say how many belong."""
    m.ao_reach = .12; W, D = CW, CD; o = random.Random(4); speck = lambda p: wob(p, 61, 1)*.5+wob(p, 37, 4)*.5; LOW = mix(PULP, sh(P.woodDark, .6), .34)
    g = [[(x, .0605+.0012*math.sin(x*9+z*7), z) for x in np.linspace(-W/2+.05, W/2-.05, m.n(13, 2))] for z in np.linspace(-D/2+.05, D/2-.05, m.n(9, 2))]
    m.sheet(g, lambda p, n: hexc(LOW)*(1+.10*speck(p))[:, None], ao=.8)
    slab(m, (0, .028, 0), (W-.02, .056, D-.02), sh(PULP, .80), .018, var=0, pale=0)
    P0 = [(sx*(W/2-.03), sz*(D/2-.03)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; path = []; rc = .07; k = m.n(5, 2)
    for i, (cx, cz) in enumerate(P0):
        a0 = pi+i*pi/2; c = (cx-math.copysign(rc, cx), cz-math.copysign(rc, cz)); path += [(c[0]+rc*cos(a), c[1]+rc*sin(a)) for a in np.linspace(a0, a0+pi/2, k)]
    loop(m, [V(x, .078, z) for x, z in path], .040, .026, lambda p, n: (mixc(sh(PULP, .84), sh(PULP, 1.10), sstep(.0, .9, n[:, 1])))*(1+.05*speck(p))[:, None], 6)
    for x, z in P0: m.lathe([(.047, .086), (.040, .118), (.031, .128), (0, .130)], sh(PULP, 1.02), c=(x*.972, 0, z*.96), seg=10, smooth=3, ao=.4)
def loop(m, path, rx, ry, paint, sides=6, **k):
    """A closed roll of oval section lying flat along a path."""
    n = len(path); sides = m.n(sides, 4); P_, N_, T_ = [], [], []
    for i, c in enumerate(path):
        d = unit_(path[(i+1) % n]-path[i-1]); s = unit_(np.cross(Y, d))
        for j in range(sides): b = 2*pi*j/sides; P_.append(c+s*cos(b)*rx+Y*sin(b)*ry); N_.append(unit_(s*cos(b)/rx+Y*sin(b)/ry))
    for i in range(n):
        for j in range(sides): q, w = i*sides+j, i*sides+(j+1) % sides; u, v = ((i+1) % n)*sides+j, ((i+1) % n)*sides+(j+1) % sides; T_ += [(q, w, u), (w, v, u)]
    m.raw(np.array(P_), np.array(N_), T_, paint, ao=k.get('ao', .5))

def basket(m):
    """A willow basket: rods woven over and under their stakes, a plaited rim, two ears to carry it by."""
    m.ao_reach = .12; r0, r1, H = .445, .520, .20; at = lambda y: r0+(r1-r0)*y/H; k = m.n(24, 12); WILLOW = (mix(P.woodLight, P.woodDark, .25), mix(P.woodDark, P.woodLight, .30), P.woodLight, mix(P.woodDark, P.woodLight, .12), mix(P.woodLight, P.woodDark, .4)); rows = m.n(5, 3)
    m.lathe([(r0-.02, 0), (r0-.012, .10), (r1-.02, H)], mix(DARK, P.woodDark, .3), seg=m.n(24, 26), ao=.3)
    for i in range(rows):   # each rod bellies out over one stake and tucks in behind the next
        y0, y1 = H*i/rows+.003, H*(i+1)/rows-.001; P_, N_, T_ = [], [], []; c = k*2
        for j in range(c):
            a = 2*pi*j/c; out = .016*(1 if (j//2+i) % 2 == 0 else -.4) if j % 2 == 0 else .004; d = V(cos(a), 0, sin(a))
            for y, e, u in ((y0, -.010, -.7), ((y0+y1)/2, .008, 0), (y1, -.010, .7)) if m.q == 1 else ((y0, 0, -.3), (y1, 0, .3)): P_.append(d*(at(y)+out+e)+Y*y); N_.append(unit_(d+Y*u))
        w = m.n(3, 2); T_ = [q for j in range(c) for e in range(w-1) for q in ((j*w+e, j*w+e+1, ((j+1) % c)*w+e), (j*w+e+1, ((j+1) % c)*w+e+1, ((j+1) % c)*w+e))]
        m.raw(np.array(P_), np.array(N_), T_, WILLOW[i], ao=.9)
    # The bottom shows as a dark woven round, so whatever sits in the basket stands out.
    def base(p, n): r = np.hypot(p[:, 0], p[:, 2]); a = np.arctan2(p[:, 2], p[:, 0]); return mixc(mix(P.woodDark, DARK, .46), mix(P.woodDark, DARK, .34), sstep(-.9, .9, np.cos(a*12+np.round(r/.085)*pi)))
    rs = [.17, .255, .34, .425, .505]; disc(m, (0, 0, 0), [(r, .226) for r in (rs if m.q == 1 else rs[1::3])], m.n(24, 14), base, ao=.8)
    for s in range(2):   # two strands twisted round each other make the rim
        c = m.n(48, 24); path = [V(cos(a)*(r1+.014*cos(b)), .222+.013*sin(b), sin(a)*(r1+.014*cos(b))) for a in np.linspace(0, 2*pi, c, endpoint=False) for b in (a*12+s*pi,)]
        loop(m, path, .022, .020, (mix(P.woodDark, P.woodLight, .06), mix(P.woodDark, P.woodLight, .72))[s], 5, ao=.5)
    for s in (-1, 1):
        a = [V(s*(r1-.012), .175, -.085), V(s*(r1+.075), .185, -.075), V(s*(r1+.092), .188, 0), V(s*(r1+.075), .185, .075), V(s*(r1-.012), .175, .085)]; m.tube(bez(a, m.n(9, 5)), .022, mix(P.woodDark, P.woodLight, .35), sides=6, taper=False, ao=.4)
def feedBin(m):
    """A planked feed bin with iron corners and a pale worn rim round a dark well."""
    m.ao_reach = .2; W, D = .70, .56; WELL = mix(P.woodDark, DARK, .55)
    for i, y in enumerate((.048, .146, .236)):
        for s in (-1, 1): slab(m, (0, y, s*D/2), (W, .092, .034), P.woodLight, .012, seed=i*3+s+2, long=2, wobble=.002, var=.07, axis=0, caps=False); slab(m, (s*W/2, y, 0), (.034, .092, D), P.woodLight, .012, seed=i*3+s+40, var=.07, axis=2, caps=False)
    n = 5
    for i in range(n): z = -(D+.03)/2+(i+.5)*(D+.03)/n; slab(m, (0, .252, z), (W+.03, .036, (D+.03)/n-.006), WELL, .006, seed=i, var=.04, pale=0, axis=0, caps=False, ao=.8)
    for s in (-1, 1): slab(m, (0, .277, s*(D/2+.030)), (W+.116, .048, .044), mix(P.woodLight, '#ffffff', .18), .014, seed=s+60, long=2, wobble=.0015, var=.03, axis=0); slab(m, (s*(W/2+.030), .277, 0), (.044, .048, D+.022), mix(P.woodLight, '#ffffff', .18), .014, seed=s+70, var=.03, axis=2, caps=False)
    for sx in (-1, 1):
        for sz in (-1, 1): slab(m, (sx*(W/2+.006), .126, sz*(D/2+.006)), (.052, .252, .052), P.woodDark, .012, seed=sx+3*sz+80, var=.04, axis=1, caps=False); slab(m, (sx*(W/2+.0345), .277, sz*(D/2+.0345)), (.052, .054, .052), IRON, .010, var=0, pale=0)
    for s in (-1, 1): m.tube(bez([(s*(W/2+.018), .16, -.07), (s*(W/2+.075), .12, -.05), (s*(W/2+.075), .12, .05), (s*(W/2+.018), .16, .07)], m.n(7, 4)), .012, IRON, sides=5, taper=False, ao=.3)
def barrel(m):
    """A rain barrel with its planked lid on: bellied staves, iron hoops and a brass tap."""
    m.ao_reach = .15; r0, r1, H = .335, .398, .246; at = lambda y: r0+(r1-r0)*(y/H)**.8; k = 16; per = m.n(3, 2); HOOP = mix(IRON, METAL_DK, .45)
    for i in range(k):
        P_, N_ = [], []; c = P.woodLight if i % 2 else mix(P.woodLight, P.woodDark, .28)
        for y in np.linspace(0, H, m.n(3, 2)):
            for j in range(per): u = j/(per-1); a = 2*pi*(i+u*.97)/k; q = .006*(1-(2*u-1)**2); P_.append((cos(a)*(at(y)+q), y, sin(a)*(at(y)+q))); t = a+(2*u-1)*.16; N_.append((cos(t), -.2, sin(t)))
        T_ = [q for r in range(len(P_)//per-1) for j in range(per-1) for q in ((r*per+j, r*per+j+1, r*per+per+j), (r*per+j+1, r*per+per+j+1, r*per+per+j))]; m.raw(np.array(P_), np.array(N_), T_, toned(c, V(0, .12, 0), Y, .12, i+1, .05, 0), ao=.6)
    R = r1-.016; edges = [-R, -.235, -.08, .075, .23, R]; top = H+.004
    for i, (a, b) in enumerate(zip(edges, edges[1:])):   # the lid, plank by plank, each cut to the round
        a, b = a+.004, b-.004; zs = np.linspace(a, b, m.n(4, 2)); hw = [math.sqrt(max(0, R*R-z*z))+.001 for z in zs]; n = len(zs); P_ = [(s*h, top, z) for z, h in zip(zs, hw) for s in (-1, 1)]
        m.raw(np.array(P_, float), np.tile(Y, (2*n, 1)), [q for j in range(n-1) for q in ((2*j, 2*j+1, 2*j+2), (2*j+1, 2*j+3, 2*j+2))], toned(mix(P.woodLight, P.woodDark, .10), V(0, top, (a+b)/2), X, R, i+30, .045, 0), ao=.7)
    disc(m, (0, 0, 0), [(R+.004, top-.004)], m.n(26, 14), DARK, ao=0)
    for y, r in ((.045, .0150), (.168, .0150), (H, .0165)): ring(m, y, at(min(y, H))+.008, r, lambda p, n: mixc(HOOP, sh(HOOP, 1.4), sstep(.4, 1, n[:, 1])), 32, 5)
    m.cyl((0, .075, r0+.004), (0, .075, r0+.085), .019, .016, BRASS, seg=8, r=.004, ao=.4); m.cyl((0, .080, r0+.068), (0, .034, r0+.072), .013, .016, BRASS, seg=8, r=.003, ao=.2); slab(m, (0, .116, r0+.050), (.068, .016, .018), P.barnRed, .006, var=0, pale=0); m.cyl((0, .085, r0+.050), (0, .112, r0+.050), .007, .007, BRASS, seg=6, r=.001, ao=0)
def barrow(m):
    """A red wheelbarrow with a fat tyre, ash handles and a tub dented by years of work."""
    m.ao_reach = .2; cx = -.06; RED = P.barnRed; WELL = mix(RED, sh(P.barnRoof, .55), .62); top = .252; hx0, hz0, hx1, hz1 = .32, .21, .455, .300
    def rim_(hx, hz, y, r=.06): k = m.n(4, 2); return [V(cx+sx*(hx-r)+r*cos(a), y, sz*(hz-r)+r*sin(a)) for sx, sz, a0 in ((1, 1, 0), (-1, 1, pi/2), (-1, -1, pi), (1, -1, 1.5*pi)) for a in np.linspace(a0, a0+pi/2, k)]
    rings = [rim_(hx0, hz0, .105), rim_(hx0+.05, hz0+.035, .155), rim_(hx1, hz1, top)]; n = len(rings[0]); skinned(m, np.array([q for r in rings for q in r]), [t for i in range(2) for j in range(n) for t in ((i*n+j, i*n+(j+1) % n, i*n+n+j), (i*n+(j+1) % n, i*n+n+(j+1) % n, i*n+n+j))], lambda p, n_: mixc(sh(RED, .72), RED, sstep(.10, .24, p[:, 1])), up=None)
    q = m.parts[-1]; o = q['p']-V(cx, .18, 0); flip = np.einsum('ij,ij->i', q['n'], o) < 0; q['n'][flip] *= -1; q['p'], q['n'], q['t'] = orient(q['p'], q['n'], q['t'])
    gx, gz = np.linspace(-hx1+.012, hx1-.012, m.n(9, 2)), np.linspace(-hz1+.012, hz1-.012, m.n(7, 2)); m.sheet([[(cx+x, .2575-.004*(1-(x/hx1)**4)*(1-(z/hz1)**4), z) for x in gx] for z in gz], lambda p, n_: mixc(WELL, RED, .40*sstep(.82, 1., np.maximum(np.abs((p[:, 0]-cx)/hx1), np.abs(p[:, 2]/hz1)))), ao=.7)
    loop(m, rim_(hx1, hz1, top+.006), .022, .019, lambda p, n_: mixc(RED, mix(RED, '#ffffff', .16), sstep(.3, 1, n_[:, 1])), 6, ao=.3)
    wx = .52; TYRE = mix(P.uiInk, P.woodDark, .25); turn = (pi/2, 0, 0)
    m.lathe([(.086, -.026), (.112, -.034), (.130, -.018), (.134, 0), (.130, .018), (.112, .034), (.086, .026)], TYRE, c=(wx, .134, 0), rot=turn, seg=20, smooth=3, ao=.4); m.lathe([(0, -.024), (.090, -.018), (.090, .018), (0, .024)], mix(RED, P.enamel, .12), c=(wx, .134, 0), rot=turn, seg=14, ao=.5); m.cyl((wx, .134, -.052), (wx, .134, .052), .026, .026, METAL, seg=8, r=.005, ao=.2)
    for s in (-1, 1):
        spar(m, (.30, .165, s*.10), (wx+.035, .142, s*.052), .026, .034, P.woodDark, r=.007, seed=s+2); slab(m, (-.385, .062, s*.20), (.050, .124, .046), P.woodDark, .012, seed=s+4, axis=1, caps=False)
        bend(m, [(-.34, .165, s*.205), (-.50, .178, s*.21), (-.66, .215, s*.21), (-.755, .243, s*.21)], .036, .038, P.woodLight, r=.011, seed=s+7, caps=-1); m.cyl((-.738, .238, s*.21), (-.852, .268, s*.21), .0245, .0225, RED, seg=8, r=.006, ao=.3)

# ---- lids, the bell, the handle ----------------------------------------------------
PALE = mix(P.woodLight, '#ffffff', .12)
def lidRect(m):
    """A crate's lid: a light wooden frame round a clear pane (the game adds the pane), hinged at z = 0."""
    m.ground = False; m.ao_reach = .1; W, D, t, b = CW*.99, CD*.99, .034, .075
    for z, sd in ((b/2, 1), (D-b/2, 2)): slab(m, (0, t/2, z), (W, t, b), PALE, .011, seed=sd, long=2, axis=0, var=.03)
    for s in (-1, 1): slab(m, (s*(W/2-b/2), t/2, D/2), (b, t, D-b*2+.01), PALE, .011, seed=s+6, axis=2, caps=False, var=.03); spar(m, (s*.46, t+.004, -.004), (s*.46, t+.004, .13), .040, .010, IRON, r=.003, var=0, pale=0)
    slab(m, (0, t+.006, D-.030), (.26, .014, .060), BRASS, .006, var=0, pale=0); m.tube(bez([(-.075, t+.010, D-.028), (-.075, t+.072, D-.020), (.075, t+.072, D-.020), (.075, t+.010, D-.028)], m.n(8, 5)), .0125, mix(BRASS, '#ffffff', .15), sides=6, taper=False, ao=.3)
def lidRound(m):
    """The same lid for a pail: a bent-wood hoop."""
    m.ground = False; m.ao_reach = .1; R = .63; ring(m, .017, R-.032, .026, lambda p, n: mixc(mix(P.woodDark, P.woodLight, .4), PALE, sstep(.2, .9, n[:, 1])), 36, 6, c=(0, R))
    slab(m, (0, .040, 2*R-.040), (.26, .014, .064), BRASS, .006, var=0, pale=0); m.tube(bez([(-.075, .044, 2*R-.038), (-.075, .106, 2*R-.030), (.075, .106, 2*R-.030), (.075, .044, 2*R-.038)], m.n(8, 5)), .0125, mix(BRASS, '#ffffff', .15), sides=6, taper=False, ao=.3)
def bellStand(m):
    """A post with a little pitched cap and a braced arm: the bell hangs from the hook at its end."""
    m.ao_reach = .2; slab(m, (0, .026, 0), (.22, .052, .20), P.woodDark, .018, var=0); slab(m, (0, .45, 0), (.088, .86, .088), mix(P.woodDark, P.woodLight, .25), .020, seed=3, long=4, wobble=.002, axis=1, caps=False)
    slab(m, (0, .905, .085), (.080, .062, .300), mix(P.woodDark, P.woodLight, .35), .020, seed=5, axis=2); bend(m, [(0, .66, .040), (0, .75, .060), (0, .83, .115), (0, .875, .185)], .046, .042, P.woodDark, across=X, r=.012, seed=7)
    m.lathe([(.062, .934), (.066, .946), (.040, .972), (0, .985)], P.barnRed, c=(0, 0, -.010), seg=12, smooth=.5, ao=.2); m.cyl((0, .868, .14), (0, .946, .14), .014, .014, IRON, seg=7, r=.003, ao=.3); m.ball((0, .947, .14), (.026, .012, .026), IRON, 8, 4, ao=0)
def bellBody(m):
    """A brass bell, thick at the lip, hanging from the origin."""
    m.ground = False; m.ao_reach = .15; seg = 26; hi = mix(BRASS, '#ffffff', .38); lo = mix(BRASS, P.woodDark, .42)
    m.lathe([(.218, -.290), (.222, -.276), (.196, -.245), (.168, -.200), (.148, -.145), (.132, -.085), (.104, -.038), (.058, -.014), (0, -.008)], lambda p, n: mixc(mixc(lo, BRASS, sstep(-.04, -.12, p[:, 1])*sstep(-.31, -.23, p[:, 1])), hi, .75*sstep(.35, .95, n[:, 1])+.45*np.exp(-((p[:, 1]+.272)/.012)**2)-.0), seg=seg, smooth=3, ao=.3)
    m.lathe([(0, -.09), (.10, -.13), (.140, -.21), (.200, -.286)], mix(lo, sh(P.woodDark, .4), .6), seg=seg, smooth=3, ao=.4); ring(m, -.289, .210, .0125, hi, seg, 5); ring(m, -.112, .140, .0075, hi, seg, 4, ao=0); m.tube([(0, -.010, 0), (0, .020, 0)], .020, lo, sides=6, taper=False, ao=0)
def bellClapper(m):
    """The clapper, with a plaited cord and a red tassel to ring it by."""
    m.ground = False; m.ao_reach = .1; m.tube([(0, 0, 0), (0, -.13, 0)], .011, IRON, sides=5, taper=False, ao=0); m.ball((0, -.165, 0), .048, IRON, 12, 8, ao=0)
    m.tube([(0, -.20, 0), (.004, -.28, .002), (-.003, -.36, 0)], .0115, mix(P.straw, P.twine, .35), sides=5, taper=False, ao=0); m.lathe([(0, -.345), (.020, -.352), (.023, -.368), (.016, -.378), (.029, -.405), (.033, -.455), (0, -.450)], P.barnRed, seg=10, smooth=.5, ao=.2)
def leverStand(m):
    """An oak post with iron cheeks for the handle to turn in."""
    m.ao_reach = .2; slab(m, (0, .026, .02), (.24, .052, .24), P.woodDark, .018, var=0); slab(m, (0, .32, 0), (.104, .60, .104), mix(P.woodDark, P.woodLight, .25), .022, seed=3, long=3, wobble=.002, axis=1, caps=1)
    for s in (-1, 1): slab(m, (s*.056, .545, .040), (.018, .130, .130), IRON, .008, var=0, pale=0, axis=2)
    m.cyl((-.084, .56, .06), (.084, .56, .06), .022, .022, BRASS, seg=9, r=.005, ao=.2)
def leverHandle(m):
    """The handle: red, waisted to fit a hand, with a brass knob. It turns about the origin."""
    m.ground = False; m.ao_reach = .1; RED = P.barnRed
    m.lathe([(0, -.035), (.036, -.028), (.040, .0), (.033, .05), (.030, .12), (.034, .20), (.037, .245), (.030, .262), (0, .264)], lambda p, n: mixc(RED, mix(RED, '#ffffff', .3), .5*sstep(.3, 1, n[:, 2])), seg=12, smooth=.7, ao=.4)
    m.lathe([(.034, .252), (.040, .262), (.034, .272)], BRASS, seg=12, smooth=3, ao=.2); m.ball((0, .338, 0), (.083, .076, .083), lambda p, n: mixc(mixc(mix(BRASS, P.woodDark, .3), BRASS, sstep(-.7, .1, n[:, 1])), mix(BRASS, '#ffffff', .45), .8*sstep(.72, 1, n@unit_(V(.25, .8, .5)))), 18, 12, ao=.3)

# ---- the big egg tray, built up cell by cell ------------------------------------------
SHADE = mix(PULP, sh(P.woodDark, .6), .30)
def trayCell(m):
    """One place in the pulp, half a metre square, with a soft hollow. Every cell is this cell."""
    m.ground = False; m.ao_reach = .05; k = m.n(16, 8); E = .25; P_ = [(0, .058, 0)]
    for r, y in ((.126, .062), (.148, .067), (.164, .072), (.186, .0815)): P_ += [(r*cos(2*pi*j/k), y, r*sin(2*pi*j/k)) for j in range(k)]
    for j in range(k): c, s_ = cos(2*pi*j/k), sin(2*pi*j/k); f = E/max(abs(c), abs(s_)); P_.append((f*c, .0845, f*s_))
    T_ = [(0, 1+j, 1+(j+1) % k) for j in range(k)]+[q for r in range(4) for j in range(k) for a, b in ((1+r*k+j, 1+r*k+(j+1) % k),) for q in ((a, b, a+k), (b, b+k, a+k))]
    # A shaded rim with an empty centre keeps vacant slots distinct from pieces.
    def hollow(p, n):
        y = p[:, 1]
        rim = sstep(.062, .067, y) * (1 - sstep(.072, .0815, y))
        return mixc(mix(PULP, SHADE, .30), sh(SHADE, .77), rim)
    skinned(m, np.array(P_), T_, hollow, up=Y, ao=0)
    q = m.parts[-1]; edge = q['p'][:, 1] > .084; q['n'][edge] = Y
def trayCup(m):
    """The collar that turns a hollow into a cup. Shown only when the job may say how long a row is."""
    m.ground = False; m.ao_reach = .05; m.lathe([(.205, .082), (.192, .0925), (.180, .0945), (.160, .078)], lambda p, n: mixc(SHADE, sh(PULP, 1.14), sstep(.080, .093, p[:, 1])), seg=18, smooth=3, ao=0)
def trayRim(m):
    """One metre of rolled edge, along x. The game stretches it to the tray."""
    m.ground = False; n = m.n(10, 6); P_, N_ = [], []
    for x in (-.5, .5):
        for j in range(n): b = 2*pi*j/n; P_.append((x, .098+.074*sin(b), .040*cos(b))); N_.append(unit_(V(0, sin(b)/.074, cos(b)/.040)))
    m.raw(np.array(P_), np.array(N_), [q for j in range(n) for q in ((j, (j+1) % n, n+j), ((j+1) % n, n+(j+1) % n, n+j))], lambda p, n_: mixc(sh(PULP, .74), sh(PULP, 1.10), sstep(-.4, .9, n_[:, 1])), ao=0)
def trayCorner(m):
    m.ground = False; m.lathe([(.046, .020), (.062, .060), (.062, .130), (.050, .168), (.030, .186), (0, .190)], lambda p, n: mixc(sh(PULP, .78), sh(PULP, 1.14), sstep(.04, .17, p[:, 1])), seg=12, smooth=3, ao=0)
def trayLid(m):
    """The lid's board, one metre of it along x: a pulp flap with a pressed groove, rolled round its hinge."""
    m.ground = False; prof = [(-.17, .005), (.150, .005), (.170, .018), (.170, .045), (.155, .060), (.115, .062), (.100, .052), (-.060, .052), (-.080, .062), (-.17, .062)]; P_, N_, T_ = [], [], []
    for i, ((z0, y0), (z1, y1)) in enumerate(zip(prof, prof[1:])):
        nn = unit_(V(0, z1-z0, -(y1-y0))); nn = nn if i else V(0, -1, 0); nn = nn*(1 if i == 0 or nn[1] >= 0 and z1 < z0 or abs(z1-z0) < 1e-6 and nn[2] > 0 else -1); o = len(P_); P_ += [(-.5, y0, z0), (.5, y0, z0), (-.5, y1, z1), (.5, y1, z1)]; N_ += [nn]*4; T_ += [(o, o+1, o+2), (o+1, o+3, o+2)]
    m.raw(np.array(P_), np.array(N_), T_, lambda p, n: mixc(sh(PULP, .80), sh(PULP, 1.04), sstep(.02, .058, p[:, 1])), ao=0); m.cyl((-.5, .060, -.17), (.5, .060, -.17), .036, .036, sh(PULP, .72), seg=10, r=.004, ao=0)
    for s in (-1, 1): m.raw(np.array([(s*.5, y, z) for z, y in prof]), np.tile(V(s, 0, 0), (len(prof), 1)), [(0, i, i+1) for i in range(1, len(prof)-1)], sh(PULP, .92), ao=0)
def trayPull(m):
    """The brass handle on the lid."""
    m.ground = False; m.tube(bez([(-.17, .050, .10), (-.17, .185, .10), (.17, .185, .10), (.17, .050, .10)], m.n(11, 6)), .023, lambda p, n: mixc(BRASS, mix(BRASS, '#ffffff', .45), sstep(.5, 1, n[:, 1])), sides=8, taper=False, ao=0)
    for s in (-1, 1): m.cyl((s*.17, .052, .10), (s*.17, .070, .10), .042, .038, mix(BRASS, P.woodDark, .2), seg=10, r=.004, ao=0)

# ---- what plays when a job is done -------------------------------------------------------
WHEEL_R = .12                            # as in payoffScenes.ts
def cartBed(m):
    """The bed of the farm cart at one metre by one metre: the game stretches it to its load."""
    m.ground = False; m.ao_reach = .12; top = WHEEL_R*2; n = 5
    for i in range(n): slab(m, (0, top-.024, -.5+(i+.5)/n), (1, .044, 1/n-.010), P.woodLight, .010, seed=i+2, var=.06, axis=0)
    for s in (-1, 1): slab(m, (0, top+.020, s*.475), (1.0, .080, .050), P.barnRed, .012, seed=s+20, var=.02, pale=0, axis=0); slab(m, (s*.470, top+.020, 0), (.060, .080, .90), P.barnRed, .012, seed=s+30, var=.02, pale=0, axis=2, caps=False); slab(m, (s*.36, top-.085, 0), (.07, .075, .94), P.woodDark, .012, seed=s+40, axis=2)
def cartBar(m):
    """The draw-bar, from the front of the bed."""
    m.ground = False; m.ao_reach = .1; y = WHEEL_R*2-.05; slab(m, (.16, y, 0), (.40, .05, .06), P.woodDark, .012, axis=0, seed=2); m.cyl((.34, y, -.17), (.34, y, .17), .030, .030, P.woodLight, seg=9, r=.008)
    for s in (-1, 1): m.cyl((.34, y, s*.17-.012), (.34, y, s*.17+.012), .036, .036, BRASS, seg=9, r=.004)
def cartWheel(m):
    """A spoked wheel facing z, turning about the origin."""
    m.ground = False; m.ao_reach = .06; r = WHEEL_R; t = (pi/2, 0, 0)
    m.lathe([(r*.74, -.022), (r*.96, -.024), (r, -.012), (r, .012), (r*.96, .024), (r*.74, .022), (r*.74, -.022)], lambda p, n: mixc(P.barnRed, IRON, sstep(r*.955, r*.985, np.hypot(p[:, 0], p[:, 1]))), rot=t, seg=20, smooth=.4, ao=.4)
    for i in range(6): a = pi*i/3+.3; d = V(cos(a), sin(a), 0); spar(m, d*r*.14, d*r*.80, .024, .026, P.woodLight, up=Z, r=.005, caps=False, var=.04, seed=i)
    m.cyl((0, 0, -.034), (0, 0, .036), .032, .028, BRASS, seg=10, r=.006, ao=.3)
def strawBed(m):
    """A deep bed of fresh straw, one metre to its edge, fluffed high in the middle with a dent to lie in."""
    m.ground = False; m.ao_reach = .3; f = cut(ell((0, .06, 0), (.94, .36, .80)), ell((.04, .56, .04), (.50, .26, .40)), .22)
    m.sdf(lambda p: f(p)+wob(p, 13)*.030+wob(p, 29, 2)*.012, (-1.05, .0, -.95), (1.05, .5, .95), .045, 760, lambda p, n: mixc(mixc(P.strawDark, P.straw, sstep(-.5, .4, wob(p, 21, 1)+(p[:, 1]-.22)*3)), PALE_STRAW, .6*sstep(.5, .95, n[:, 1])))
    rr = random.Random(9); cols = (P.strawDark, PALE_STRAW, P.straw, mix(P.straw, '#ffffff', .25))
    for i in range(m.n(74, 18)):
        a = i*2.39996; r = .92*math.sqrt((i+.5)/m.n(74, 18)); c = V(cos(a)*r, .33*(1-r*r)**.5+.05+.05*r, sin(a)*r*.86); d = unit_(V(cos(a+1.3+rr.uniform(-.8, .8)), rr.uniform(-.12, .32), sin(a+1.3+rr.uniform(-.8, .8)))); l = rr.uniform(.16, .30); stalk(m, c-d*l, c+d*l, .018, cols[i % 4])

# ---- the rooms ------------------------------------------------------------------------------
# Painted near white where the game lays on a colour from feel.rooms (the zone's name is the token's).
def planked(tones, seed, drift=.05):
    """Paint for boards the game will colour: only the differences between them."""
    r = random.Random(seed*31+7); k = r.uniform(*tones); o = r.uniform(0, 9)
    def f(p, n): return np.clip(np.repeat((k*(1+drift*np.sin(p[:, 0]*1.7+o)*.5+.03*np.sin(p[:, 0]*5.1+o*2))*(1+.10*np.clip(1.3-np.abs(n[:, 1])*1.3, 0, 1)))[:, None], 3, 1), 0, 1)
    return f
def bench(m):
    """The work bench: six broad painted planks over an apron. Plain on purpose, because the work goes on it."""
    m.ground = False; m.ao_reach = .05; n = 6; D = 3.4; W = 7.2
    for i in range(n):
        z = -D/2+(i+.5)*D/n; slab(m, (0, .185, z), (W, .070, D/n-.012), planked((.90, .99), i+1), .016, axis=0, long=8, zone='benchB' if i % 2 else 'bench', ao=.6)
    slab(m, (0, .085, 0), (W+.06, .166, D+.06), '#f4f0ea', .02, axis=0, long=2, zone='apron', ao=.5)
def floorBoards(m):
    """Wide old boards, each its own length and shade, with a groove between."""
    m.ground = False; rr = random.Random(2); w = .55; z = -8; i = 0
    while z < 10:
        x = -20-rr.uniform(0, 3)
        while x < 20: l = rr.uniform(3.2, 6.5)*m.n(1, 2); boardTop(m, x, x+l, z, z+w, rr.uniform(.86, 1.0), 'floorB' if i % 2 else 'floorA'); x += l; i += 1
        z += w; i += 1
def boardTop(m, x0, x1, z0, z1, k, zone):
    g = .014; P_ = [(x0+g, 0, z0+g), (x1-g, 0, z0+g), (x1-g, 0, z1-g), (x0+g, 0, z1-g), (x0, -.02, z0), (x1, -.02, z0), (x1, -.02, z1), (x0, -.02, z1)]; N_ = [(0, 1, 0)]*4+[(0, .6, -.8), (0, .6, -.8), (0, .6, .8), (0, .6, .8)]
    m.raw(np.array(P_, float), np.array(N_, float), [(0, 1, 2), (0, 2, 3), (4, 5, 0), (5, 1, 0), (3, 2, 7), (2, 6, 7), (4, 0, 7), (0, 3, 7), (1, 5, 6), (1, 6, 2)], lambda p, n: np.repeat(np.where(p[:, 1] < -.01, k*.55, k)[:, None], 3, 1), ao=0, zone=zone)
def floorSoft(m, seed, amp, zones=('floorA', 'floorB'), band=.9):
    """A soft floor, straw or grass: gently uneven, in broad mown or raked bands."""
    m.ground = False; nz = int(18/band); xs = np.linspace(-20, 20, m.n(41, 9))
    for i in range(nz):
        z = -8+i*band; g = [[(x, amp*(math.sin(x*1.9+q*2.3+seed)*math.sin(q*1.7+x*.7)-1), q) for x in xs] for q in (z, z+band)]
        m.sheet(g, lambda p, n: np.repeat((.95+.05*np.sin(p[:, 0]*2.3+p[:, 2]*3.1+seed)*np.sin(p[:, 0]*.9))[:, None], 3, 1), ao=0, zone=zones[i % 2])
def floorStraw(m):
    """The hen house: raked straw, with stalks lying about in it."""
    floorSoft(m, 1, .012, band=.6); rr = random.Random(5)
    for i in range(m.n(260, 60)):
        x, z = rr.uniform(-9, 9), rr.uniform(-4.6, 4.6); a = rr.uniform(0, pi); l = rr.uniform(.10, .24); d = V(cos(a), rr.uniform(-.05, .12), sin(a)); c = V(x, .006, z); stalk(m, c-d*l, c+d*l, .011, (P.strawDark, PALE_STRAW, P.straw)[i % 3])
def floorGrass(m):
    """The paddock: mown stripes, longer tufts here and there, a little clover."""
    floorSoft(m, 3, .02); rr = random.Random(8)
    for i in range(m.n(210, 50)):
        x, z = rr.uniform(-9, 9), rr.uniform(-4.6, 5.0); tuft(m, V(x, -.01, z), rr.uniform(.07, .15), rr, (P.meadowDark, mix(P.meadowDark, P.meadow, .6), mix(P.meadowDark, P.meadow, .3))[i % 3])
def tuft(m, c, h, rr, col):
    """A few blades of grass."""
    for j in range(m.n(5, 3)): a = j*2.4+rr.uniform(0, 1); d = V(cos(a), 0, sin(a)); s = V(-d[2], 0, d[0])*h*.16; tip = c+d*h*rr.uniform(.35, .7)+Y*h*rr.uniform(.7, 1.1); m.raw(np.array([c-s, c+s, tip]), np.array([unit_(Y+d*.3)]*3), [(0, 1, 2)], lambda p, n: mixc(sh(col, .8), mix(col, P.meadow, .6), sstep(0, h, p[:, 1]-c[1])), ao=0); q = m.parts[-1]; m.raw(q['p'], q['n']*V(-1, 1, -1), q['t'][:, ::-1], q['paint'], ao=0)

def barnWall(m):
    """One bay of the barn, 4.8 m of it: broad boards, red posts with braces, a low window full of morning."""
    m.ao_reach = .3; W = 4.8; from_ = -W/2
    wallBoards(m, W, 3.2, 10, 3, sill=(-.62, .62, .62, 1.50))
    for x in (-W/2, W/2-1e-6):
        slab(m, (x, 1.6, .085), (.20, 3.2, .16), P.barnRed, .03, seed=int(x)+9, var=.03, pale=0, axis=1, caps=False, dirt=.25, long=3)
        for s in (-1, 1): spar(m, (x+s*.06, .92, .07), (x+s*.62, .30, .07), .09, .09, P.barnRed, up=Z, r=.02, caps=False, var=.04, seed=s+5)
    slab(m, (0, .13, .085), (W, .26, .12), P.woodDark, .025, var=.03, pale=0, axis=0, caps=False, long=3, dirt=.1); slab(m, (0, 3.22, .08), (W, .22, .16), P.barnRoof, .03, axis=0, caps=False)
    paneWindow(m, 0, 1.06, 1.24, .88, P.barnRed); sunPatch(m, 0, 1.24, P.woodLight)
    # tools on pegs: a fork and a broom, heads down where the light catches them
    for x, kind in ((-1.35, 0), (1.42, 1)):
        a, b = V(x, .34, .26), V(x+.10, 1.95, .13); pole(m, a, b, .022, .020, P.woodLight, seg=7, ao=.4); d = unit_(a-b); s = unit_(np.cross(d, Z))
        if kind == 0:
            spar(m, a-s*.13, a+s*.13, .035, .035, IRON, r=.008, var=0, pale=0)
            for u in (-.12, -.04, .04, .12): m.tube([a+s*u, a+s*u+d*.16+Z*.02, a+s*u+d*.31+Z*.055], [.011, .010, .006], METAL_DK, sides=5, taper=False, ao=.2)
        else:
            spar(m, a-s*.16, a+s*.16, .07, .07, P.barnRoof, r=.02, var=0, pale=0)
            for i in range(m.n(11, 5)): u = -.145+.29*i/(m.n(11, 5)-1); m.tube([a+s*u, a+s*u*1.22+d*.22+Z*.02*(i % 3-1)], [.017, .012], (P.strawDark, P.straw)[i % 2], sides=4, taper=False, ao=.4)
    m.cyl((.98, 1.02, .06), (.98, 1.02, .20), .022, .018, P.woodDark, seg=7, ao=.2)   # a coil of rope
    for i in range(3): R = .165+.012*i; m.tube([V(.98+R*sin(a), .88-R*cos(a)*1.08, .12+.028*i+.01*sin(3*a)) for a in np.linspace(0, 2*pi, m.n(17, 9))], .018, mix(P.straw, P.twine, .25+.12*i), sides=5, taper=False, caps=False, ao=.5)
def wallBoards(m, W, H, n, seed, sill=None, zoneA='wallA', zoneB='wallB', z=0., g=.018):
    """Upright boards, coloured by the game, with grooves; sill = (x0, x1, y0, y1) leaves room for a window."""
    edges = joints(-W/2, W/2, n, seed)
    if sill: edges = sorted([e for e in edges if not (abs(e-sill[0]) < .12 or abs(e-sill[1]) < .12 or sill[0] < e < sill[1])]+[sill[0], sill[1], (sill[0]+sill[1])/2])
    for i, (a, b) in enumerate(zip(edges, edges[1:])):
        for y0, y1 in (((0, sill[2]), (sill[3], H)) if sill and sill[0]-1e-6 <= a and b <= sill[1]+1e-6 else ((0, H),)):
            line = [(a, -g, -.7), (a+.02, 0, 0), (b-.02, 0, 0), (b, -g, .7)]; P_, N_ = [], []
            for y in (y0, min(y1, y0+.9), y1) if y1-y0 > 1.2 else (y0, y1):
                for u, d, t in line: P_.append((u, y, z+d)); N_.append(unit_(V(t, 0, 1)))
            T_ = [q for j in range(len(P_)//4-1) for e in range(3) for q in ((j*4+e, j*4+e+1, j*4+4+e), (j*4+e+1, j*4+5+e, j*4+4+e))]; k = random.Random(seed*17+i).uniform(.88, 1.0)
            m.raw(np.array(P_, float), np.array(N_), T_, lambda p, n_, k=k: np.repeat((k*np.where(p[:, 2] < z-.005, .62, 1))[:, None], 3, 1), zone=zoneB if i % 2 else zoneA, ao=.6)
SUNWARD = unit_(V(-2.6, 7, 3.2))           # where the rooms' sun is: a face turned to it is as bright as paint gets
def sunPatch(m, x, w, floor):
    """The window's light lying on the floor, pane by pane, slanting away from the sun."""
    for u0, u1 in ((-.47, -.03), (.03, .47)):
        for z0, z1 in ((.30, .52), (.55, .77)): m.sheet([[(x+u*w+z*.45, .004, z) for u in (u0, u1)] for z in (z0, z1)], mix(floor, '#fff6dc', .42), ao=0)
def paneWindow(m, x, y, w, h, frame):
    """A window with the sun behind it: glowing panes, a deep sill."""
    def glow(p, n): v = (p[:, 1]-y)/h; return mixc(mixc(P.skyHorizon, '#ffffff', sstep(-.2, .5, v)), P.straw, .30*sstep(.1, -.5, v))
    g = np.linspace(-.5, .5, 3); m.sheet([[(x+u*w, y+v*h, -.03) for v in g] for u in g], glow, ao=0); m.parts[-1]['n'][:] = SUNWARD; f = lambda c, s_, sd: slab(m, c, s_, frame, .018, seed=sd, var=.03, pale=0, ao=.6)
    for s in (-1, 1): f((x+s*w/2, y, .035), (.10, h+.10, .12), s+2); f((x, y+s*h/2, .035), (w+.10, .10, .12), s+5)
    f((x, y, .015), (.055, h, .07), 8); f((x, y, .015), (w, .055, .07), 9); slab(m, (x, y-h/2-.07, .10), (w+.30, .055, .26), mix(frame, P.woodLight, .25), .02, seed=3, var=.03, pale=0)
def coopWall(m):
    """One bay of the hen house: whitewashed boards, sky-blue trim, nesting holes deep in straw, and a perch."""
    m.ao_reach = .3; W = 4.8; BLUE = mix(P.sky, P.enamelTrim, .18); wallBoards(m, W, 2.8, 12, 7, sill=(-.55, .55, 1.12, 1.80)); paneWindow(m, 0, 1.46, 1.10, .68, BLUE); sunPatch(m, 0, 1.10, P.straw)
    for x in (-W/2, W/2): slab(m, (x, 1.4, .07), (.16, 2.8, .13), BLUE, .025, seed=3, var=.02, pale=0, axis=1, caps=False, long=3)
    slab(m, (0, .10, .07), (W, .20, .12), BLUE, .025, var=.02, pale=0, axis=0, caps=False); slab(m, (0, 2.82, .07), (W, .20, .14), BLUE, .025, var=.02, pale=0, axis=0, caps=False)
    for x in (-1.60, 1.60):   # a pair of nesting boxes either side, empty but for straw
        for s in (-.26, .26): decal(m, [(-.20, 0), (.20, 0), (.20, .22)]+[(.20*cos(t), .22+.20*sin(t)) for t in np.linspace(.3, pi-.3, 6)]+[(-.20, .22)], (x+s, .36, .225), Z, DARK, ao=.2); decal(m, [(-.19, 0), (.19, 0), (.17, .07), (.06, .10), (-.05, .075), (-.16, .085)], (x+s, .36, .228), Z, P.strawDark, ao=.1); straw_wisps(m, [((x+s, .40, .25), (.14, .03, .01))], 6, .13, .010, int(x*9+s*20))
        slab(m, (x, .62, .11), (1.14, .62, .22), mix(P.enamel, P.woodLight, .30), .03, seed=int(x)+4, var=.02, pale=0, back=-Z); slab(m, (x, .95, .15), (1.24, .05, .36), BLUE, .02, rot=(.18, 0, 0), var=.02, pale=0); slab(m, (x, .33, .27), (1.14, .07, .05), BLUE, .02, var=.02, pale=0)
def meadowView(m):
    """The paddock: a long sky, soft hills and a round tree or two. The fence in front is the farm's own."""
    m.ground = False; m.sheet([[(x, y, -1.6) for x in np.linspace(-17, 17, 3)] for y in (-.2, 1.2, 4.2)], lambda p, n: np.repeat(np.ones(len(p))[:, None], 3, 1), zone='wallA', ao=0)
    for x, r, col, y, z in ((-10, 3.6, P.meadowDark, -.5, -1.3), (-3.6, 3.0, P.meadow, -.5, -1.0), (3.4, 3.5, P.meadowDark, -.7, -1.2), (9.8, 3.1, P.meadow, -.4, -1.0)): m.ball((x, y, z), (r*1.5, r*.55, r*.16), lambda p, n, col=col: mixc(sh(col, .86), mix(col, '#ffffff', .12), sstep(-.1, .9, n[:, 1])), 20, 10, ao=0)
    for i, (x, z, r) in enumerate(((-6.4, -.95, .62), (-5.5, -.9, .46), (6.3, -.95, .66), (1.0, -.95, .40))): pole(m, (x, .2, z), (x, 1.0, z), .07, .05, P.woodDark, seg=7, ao=0); clump(m, (x, 1.15+r*.5, z), (r, r*.9, r*.45), LEAF2 if i % 2 else LEAF, i, 12, 8)

# Odds and ends on the floor beside the bench. Never a thing that a job counts: no bale, egg, scoop, jug or pail.
def sack(m, c, yaw, s=1., seed=0):
    """A full feed sack slumped on the floor: ears at the corners, the neck gathered in red cord."""
    c = V(*c); JUTE = mix(P.path, P.woodLight, .5); R = rotm(0, yaw, 0)
    f = un([rbox((0, .19, 0), (.245, .19, .165), .12), ell((-.03, .10, .02), (.285, .12, .215)), cone((0, .34, 0), (.01, .455, .0), .150, .052)], .09); g = lambda p: f(((p-c)@R)/s)*s
    cloth = lambda p, n: mixc(sh(JUTE, .86), mix(JUTE, '#ffffff', .16), sstep(-.4, .9, n[:, 1]+wob(p, 40, 2)*.4)); m.sdf(lambda p: g(p)+wob(p, 15, seed)*.010, c+V(-.33, .001, -.33)*s, c+V(.33, .49, .33)*s, .026*s, 420, cloth)
    at = lambda x, y, z: c+R@(V(x, y, z)*s); k = m.n(18, 9); rows = [(.440, .050, 0), (.480, .078, .010), (.535, .125, .026)]; P_ = []
    for y, r, w in rows:
        for j in range(k): a = 2*pi*j/k; q = r*(1+.16*math.sin(a*5+seed)*(y > .45)); P_.append(at(.01+q*cos(a), y+w*math.sin(a*5+seed+1), q*.8*sin(a)))
    T_ = [q for i in range(2) for j in range(k) for u, v in ((i*k+j, i*k+(j+1) % k),) for q in ((u, v, u+k), (v, v+k, u+k))]; mid = at(.01, .47, 0); P_ = np.array(P_); n = unit_rows((P_-mid)*V(1, .0, 1)+V(0, -.02, 0)); m.raw(P_, n, T_, JUTE, ao=.4); m.raw(P_, -n+V(0, .6, 0), np.array(T_), sh(JUTE, .80), ao=.8)
    t = np.asarray(m.parts[-1]['t']); m.parts[-1]['t'] = np.concatenate([t[:, ::-1]]) if (np.cross(P_[t[:, 1]]-P_[t[:, 0]], P_[t[:, 2]]-P_[t[:, 0]])[:, 1].mean() < 0) else t
    q = at(.01, .452, 0); loop(m, [q+R@V(.060*cos(a), .004*math.sin(a*3), .050*sin(a))*s for a in np.linspace(0, 2*pi, m.n(14, 8), endpoint=False)], .016*s, .015*s, P.barnRed, 5, ao=.2)
def unit_rows(a): return a/np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)
def welly(m, c, yaw, col):
    """One rubber boot."""
    c = V(*c); R = rotm(0, yaw, 0); f = un([cone((0, .10, -.03), (0, .34, -.035), .072, .084), ell((0, .062, .075), (.070, .062, .115)), ell((0, .055, -.030), (.066, .058, .075))], .05); f = cut(f, cone((0, .30, -.035), (0, .46, -.035), .070, .076), .012)
    m.sdf(lambda p: f((p-c)@R), c+V(-.2, .0, -.2), c+V(.2, .40, .24), .016, 420, lambda p, n: mixc(mixc(col, mix(col, '#ffffff', .30), .6*sstep(.4, 1, n[:, 1])), P.enamel, ((p[:, 1] < .026))*.9)); ring(m, c[1]+.362, .080, .012, P.enamel, 14, 5, c=tuple((c+R@V(0, 0, -.035))[[0, 2]]))
def lantern(m, c):
    """A stable lantern, not lit: it is morning."""
    c = V(*c); L = mix(P.barnRoof, P.uiInk, .2); m.lathe([(0, 0), (.092, 0), (.098, .015), (.085, .045), (.070, .055), (0, .056)], L, c=c, seg=14, smooth=.6); m.lathe([(.058, .055), (.076, .10), (.074, .17), (.050, .215)], mix(GLASSY, '#ffffff', .4), c=c, seg=14, smooth=3, ao=.3); m.lathe([(.060, .212), (.072, .222), (.040, .262), (.044, .285), (0, .292)], L, c=c, seg=14, smooth=.6)
    for s in (-1, 1): m.tube([c+V(s*.088, .03, 0), c+V(s*.098, .13, 0), c+V(s*.066, .23, 0)], .008, L, sides=5, taper=False)
    m.tube([c+V(-.085, .20, 0), c+V(-.07, .33, .04), c+V(0, .375, .06), c+V(.07, .33, .04), c+V(.085, .20, 0)], .007, IRON, sides=5, taper=False)
GLASSY = mix(P.water, P.sky, .45)
def barnLeft(m): m.ao_reach = .25; sack(m, (0, 0, .05), .3, 1.05, 1); sack(m, (-.52, 0, -.10), -.5, 1.15, 4); lantern(m, (.36, 0, .32)); straw_wisps(m, [((0, .01, .25), (.7, .005, .35))], 24, .16, .009, 3)
def barnRight(m): m.ao_reach = .25; welly(m, (-.12, 0, .16), .35, P.carrotLeafDark); welly(m, (.10, 0, .10), .05, P.carrotLeafDark); sack(m, (.58, 0, -.05), -.3, 1.15, 2); straw_wisps(m, [((.1, .01, .25), (.7, .005, .35))], 24, .16, .009, 6)
def coopLeft(m): m.ao_reach = .25; sack(m, (-.15, 0, 0), .4, 1.1, 5); straw_wisps(m, [((0, .02, .15), (.6, .02, .4))], 44, .20, .011, 9)
def coopRight(m): m.ao_reach = .25; welly(m, (-.12, 0, .10), .3, mix(P.barnRed, P.chickenComb, .5)); welly(m, (.11, 0, .06), -.1, mix(P.barnRed, P.chickenComb, .5)); straw_wisps(m, [((.1, .02, .15), (.6, .02, .4))], 44, .20, .011, 12)
def penLeft(m):
    """A stump in the long grass, and a mallet left on it by whoever mended the fence."""
    m.ao_reach = .25; BARK = mix(P.woodDark, P.soil, .4); m.lathe([(.33, 0), (.27, .07), (.245, .20), (.25, .30), (.235, .315)], lambda p, n: mixc(sh(BARK, .85), BARK, sstep(-.6, .6, np.sin(np.arctan2(p[:, 2], p[:, 0])*9))), seg=18, smooth=.8)
    disc(m, (0, .314, 0), [(.07, .003), (.15, .002), (.205, .001), (.238, 0)], 18, lambda p, n: mixc(P.woodLight, mix(P.woodLight, P.woodDark, .45), .5+.5*np.cos(np.hypot(p[:, 0], p[:, 2])*62)), ao=.4); m.tube([(-.13, .345, .09), (.17, .345, -.03)], .016, P.woodLight, sides=6, taper=False); m.cyl((.10, .362, -.11), (.185, .362, .075), .055, .055, P.woodDark, seg=10, r=.012)
    rr = random.Random(3); [tuft(m, V(.34*cos(a)*rr.uniform(.9, 1.5), 0, .34*sin(a)*rr.uniform(.9, 1.5)), rr.uniform(.12, .22), rr, LEAF2 if i % 2 else LEAF) for i, a in enumerate(np.linspace(0, 2*pi, m.n(18, 8), endpoint=False))]
def penRight(m):
    """Field stones with poppies and buttercups growing through them."""
    m.ao_reach = .25; rr = random.Random(6)
    for i, (x, z, s) in enumerate(((0, 0, .42), (.36, .06, .30), (-.30, .10, .26), (.10, .24, .20))): stone(m, (x, s*.12, z), (s, s*.62, s*.8), i+2, moss=.7)
    for i in range(m.n(20, 9)): a = i*2.4; tuft(m, V(.05+.48*cos(a)*rr.uniform(.6, 1.1), 0, .10+.30*sin(a)*rr.uniform(.6, 1.1)), rr.uniform(.12, .24), rr, LEAF2 if i % 2 else LEAF)
    for i, (x, z, h) in enumerate(((-.16, .26, .26), (.22, .34, .22), (.46, .24, .28), (-.42, .20, .20), (.02, -.16, .34))): m.tube([(x, 0, z), (x+.01, h*.6, z), (x+.02, h, z+.01)], .008, LEAF, sides=4, taper=False, ao=0); bloom(m, (x+.02, h, z+.01), (.1, 1, .5), .055, (P.chickenComb, P.uiStar)[i % 2], (DARK, P.woodDark)[i % 2], seed=i)

PIECES = (carrot, strawBale, grainHeap, feedScoop, dipper, dipperWater, jug, jugWater)
VESSELS = (bowl, pail, crate, tray, basket, feedBin, barrel, barrow)
GEAR = (lidRect, lidRound, bellStand, bellBody, bellClapper, leverStand, leverHandle, trayCell, trayCup, trayRim, trayCorner, trayLid, trayPull, cartBed, cartBar, cartWheel, strawBed)
ROOMS = (bench, floorBoards, floorStraw, floorGrass, barnWall, coopWall, meadowView, barnLeft, barnRight, coopLeft, coopRight, penLeft, penRight)
MODELS = {f.__name__: f for f in PIECES+VESSELS+GEAR+ROOMS}
if __name__ == '__main__': build(MODELS)

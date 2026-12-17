"""
The land: trees, grass, flowers, hedgerow bushes, stones and mushrooms, the
clouds, and the hills and fields beyond the park.

Run:  bash art/build.sh landscape.py [names...]
"""
from kit import *

up = lambda n: n[:, 1]
LEAF, LEAF_DARK, LEAF_SUN = mix(P.meadowDark, P.carrotLeaf, .45), sh(mix(P.meadowDark, P.carrotLeafDark, .55), .86), mix(mix(P.meadow, P.carrotLeaf, .25), P.straw, .34)
BARK, BARK_DARK = mix(P.woodDark, P.goatBrown, .45), sh(mix(P.woodDark, P.goatBrown, .5), .66)

# ---- trees -------------------------------------------------------------------
def lean(base, top, n=3, bend=.06, s=0):
    """A trunk line that wanders a little on its way up."""
    r = random.Random(s); return [V(*base)+(V(*top)-V(*base))*t+V(r.uniform(-1, 1), 0, r.uniform(-1, 1))*bend*sin(pi*t) for t in np.linspace(0, 1, n+1)]
def trunk(line, r0, r1, roots=5, reach=.2, s=0):
    """Bole and root flare as one soft volume."""
    n = len(line)-1; r = random.Random(s); parts = [cone(line[i], line[i+1], r0+(r1-r0)*i/n, r0+(r1-r0)*(i+1)/n) for i in range(n)]
    for i in range(roots):
        a = 2*pi*(i+r.uniform(-.2, .2))/roots; d = V(cos(a), 0, sin(a)); L = reach*r.uniform(.8, 1.2); parts.append(cone(d*r0*.5+V(0, r0*1.3, 0), d*(r0+L)+V(0, -.015, 0), r0*.55, .028))
    return inter(un(parts, .10), above(-.03))   # flat underneath, just below the turf
def bark(a=BARK, b=BARK_DARK, f=26):
    """Broad soft streaks running up the trunk; mossy at the foot."""
    def paint(p, n):
        th = np.arctan2(p[:, 2], p[:, 0]); s = np.sin(th*5+np.sin(p[:, 1]*7)*.9)*.5+.5; c = mixc(b, a, .35+s*.65)
        return mixc(c, P.meadowDark, sstep(.20, .02, p[:, 1]+wob(p, f)*.05)*.55)
    return paint
def foliage(clumps, dark=LEAF_DARK, mid=LEAF, sun=LEAF_SUN, lo=1.2, hi=3.1):
    """Each clump is lit on its own crown and dark underneath, so the tree reads as soft masses."""
    C = np.array([c for c, _ in clumps]); R = np.array([r for _, r in clumps]); r = random.Random(2); tone = np.array([r.uniform(-.13, .13) for _ in clumps])
    def paint(p, n):
        d = np.linalg.norm(p[:, None]-C[None], axis=2)/R[None]; i = d.argmin(1); q = (p-C[i])/R[i][:, None]
        t = np.clip(.5+q[:, 1]*.42+(p[:, 1]-lo)/(hi-lo)*.22-.12+tone[i]+wob(p, 8)*.10, 0, 1); return np.where((t < .5)[:, None], mixc(dark, mid, t*2), mixc(mid, sun, (t-.5)*2))
    return paint
def crown(clumps, k=.10, lumps=.06, f=8.5):
    body = un([ell(c, (r, r*.88, r)) for c, r in clumps], k)
    return lambda p: body(p)+np.sin(p[..., 0]*f+1)*np.sin(p[..., 1]*f*1.1+2)*np.sin(p[..., 2]*f*.95)*lumps
def tree_oak(m):
    cl = [((0, 2.20, 0), .74), ((.66, 1.90, .20), .52), ((-.64, 1.96, .24), .50), ((.08, 1.82, .68), .50), ((-.14, 1.92, -.66), .50), ((.38, 2.58, -.16), .48), ((-.34, 2.56, .14), .46), ((.56, 2.10, -.50), .42), ((-.50, 2.28, -.40), .40)]
    line = lean((0, 0, 0), (.02, 1.5, 0), 3, .05, 3); f = crown(cl, .07)
    limbs = [cone((.02, 1.0, 0), (.48, 1.62, .10), .085, .05), cone((-.02, 1.1, 0), (-.46, 1.68, .14), .075, .045)]
    m.sdf(un([trunk(line, .20, .135, 5, .26, 3), *limbs], .07), (-.8, -.05, -.8), (.8, 1.8, .8), .035, 300, bark())
    m.sdf(f, (-1.5, 1.1, -1.5), (1.5, 3.3, 1.5), .05, 1150, foliage(cl))
def tree_blossom(m):
    """The park's sweetheart: a low round crown in full pink blossom, with petals on the grass."""
    rose = '#e0567a'; pink, pale, deep = mix(rose, '#ffffff', .50), mix(rose, '#fff4f4', .80), mix(mix(rose, P.barnRoof, .25), '#ffffff', .18)
    cl = [((0, 2.02, 0), .72), ((.70, 1.78, .16), .50), ((-.68, 1.80, .12), .52), ((.14, 1.70, .68), .50), ((-.16, 1.76, -.66), .48), ((.40, 2.42, .06), .46), ((-.36, 2.38, -.10), .48), ((-.44, 1.94, .52), .40), ((.50, 1.98, -.50), .42)]
    line = lean((0, 0, 0), (-.04, 1.3, .02), 3, .08, 8); f = crown(cl, .07)
    limbs = [cone((0, .78, 0), (.50, 1.50, .08), .085, .05), cone((-.02, .9, 0), (-.50, 1.52, .08), .08, .045), cone((0, .9, .02), (.10, 1.45, .46), .07, .04)]
    m.sdf(un([trunk(line, .18, .12, 5, .24, 8), *limbs], .08), (-.8, -.05, -.8), (.8, 1.7, .8), .035, 340, bark(mix(BARK, P.barnRoof, .18), sh(mix(BARK_DARK, P.barnRoof, .2), .95)))
    m.sdf(f, (-1.5, 1.0, -1.5), (1.5, 3.1, 1.5), .05, 1100, foliage(cl, deep, pink, pale, 1.1, 2.9))
    r = random.Random(6)
    for i in range(m.n(16, 0)):
        a, d = r.uniform(0, 2*pi), r.uniform(.5, 1.35); x, z, t = d*cos(a), d*sin(a), r.uniform(0, pi); u, v = V(cos(t), 0, sin(t))*.045, V(-sin(t), 0, cos(t))*.03; c = V(x, .012, z)
        m.raw([c-u, c-v, c+u, c+v], [(0, 1, 0)]*4, [(0, 1, 2), (0, 2, 3)], pale, ao=0)
def tree_pine(m):
    """Four drooping skirts, each with a scalloped hem, like a child's drawing of a fir."""
    tiers = [(.52, 1.02, 1.10), (1.16, .86, 1.00), (1.78, .66, .90), (2.36, .44, .80)]   # hem height, radius, height
    def tier(y0, R, H, s):
        def f(p):
            a = np.arctan2(p[..., 2], p[..., 0]); t = np.clip((p[..., 1]-y0)/H, 0, 1); rr = np.hypot(p[..., 0], p[..., 2]); k = np.abs(np.sin(a*4+s))
            R_ = (R*(1-t)**.82+.03)*(1-(.16*(1-k))*(1-t)); hem = y0+.10*(1-k)-p[..., 1]+.16*(1-np.clip(rr/R, 0, 1)); side = (rr-R_)*.72
            h = np.maximum(.08-np.abs(hem-side), 0)/.08; return np.maximum(np.maximum(hem, side), p[..., 1]-y0-H)+h*h*.02
        return f
    ts = [tier(*t, i*.9) for i, t in enumerate(tiers)]; f = un(ts, .03); deep, mid, sun = sh(mix(P.meadowDark, P.waterDeep, .22), .62), mix(P.meadowDark, P.waterDeep, .16), mix(P.meadow, P.meadowDark, .25)
    def needles(p, n):
        D = np.stack([g(p) for g in ts], 1); i = D.argmin(1); y0 = np.array([t[0] for t in tiers])[i]; H = np.array([t[2] for t in tiers])[i]; t = np.clip((p[:, 1]-y0)/H*1.5, 0, 1)
        c = mixc(sun, mid, sstep(.0, .42, t)); c = mixc(c, deep, sstep(.5, 1., t)*.8); return mixc(c, deep, sstep(-.1, -.5, up(n)))*(1+wob(p, 11)*.08)[:, None]
    m.sdf(trunk(lean((0, 0, 0), (0, .8, 0), 2, .0, 1), .17, .13, 5, .20, 5), (-.6, -.05, -.6), (.6, 1., .6), .035, 190, bark())
    m.sdf(f, (-1.2, .4, -1.2), (1.2, 3.35, 1.2), .05, 1050, needles)
def tree_birch(m):
    """Slim, pale and airy: a white trunk with dark ticks and small hanging clumps."""
    cl = [((0, 2.55, 0), .50), ((.36, 2.20, .10), .42), ((-.38, 2.26, .04), .42), ((.06, 2.04, .40), .40), ((-.06, 2.12, -.40), .38), ((.10, 2.95, -.04), .34), ((-.52, 1.82, .16), .30), ((.54, 1.76, -.08), .30), ((.02, 1.66, .50), .26)]
    line = lean((0, 0, 0), (.05, 2.2, 0), 4, .07, 12); f = crown(cl, .05, .04, 10); white = mix(P.enamel, P.scoopMetal, .12); tick = sh(P.goatBrown, .55)
    def paper(p, n):
        th = np.arctan2(p[:, 2], p[:, 0]); c = mixc(white, sh(white, .84), sstep(-.2, -.9, np.cos(th)))
        return mixc(c, mix(P.meadowDark, tick, .4), sstep(.22, .02, p[:, 1])*.7)
    m.sdf(un([trunk(line, .115, .06, 4, .14, 2), cone((.02, 1.2, 0), (.42, 1.72, -.04), .045, .025), cone((.02, 1.3, 0), (-.40, 1.78, .12), .045, .025)], .05), (-.6, -.05, -.6), (.7, 2.4, .6), .028, 460, paper)
    bole = trunk(line, .115, .06, 4, .14, 2); q = random.Random(5)
    for i in range(m.n(15, 7)):   # the dark ticks every birch has, each wrapped a little way round
        y, a, w = .22+i*(1.75/m.n(15, 7))+q.uniform(-.04, .04), q.uniform(-.4, pi+.4), q.uniform(.25, .5); c = V(line[min(int(y/.55), 4)][0], y, line[min(int(y/.55), 4)][2]); pts = []
        for da in (-w, 0, w):
            for dy in (-.011-.010*(da == 0), .011+.010*(da == 0)):
                s = (c+V(cos(a+da), 0, sin(a+da))*.1+V(0, dy, 0))[None]
                for _ in range(5): s = s-grad(bole, s)*bole(s)[:, None]
                pts.append(s[0]+grad(bole, s)[0]*.004)
        m.raw(pts, grad(bole, np.array(pts)), [(0, 1, 2), (1, 3, 2), (2, 3, 4), (3, 5, 4)], tick, ao=0)
    sun, mid, dark = mix(P.meadow, P.straw, .55), mix(P.meadow, P.carrotLeaf, .3), mix(P.meadowDark, P.carrotLeafDark, .3)
    m.sdf(f, (-1.1, 1.2, -1.1), (1.1, 3.5, 1.1), .045, 900, foliage(cl, dark, mid, sun, 1.4, 3.2))

# ---- ground life ---------------------------------------------------------------
def blade(m, root, yaw, h, out, w, tone, rows=3):
    """
    One curved blade, a ribbon coming to a point. It has a face only towards the
    camera, which never turns: half the triangles for the same picture. `yaw` is
    the way it leans.
    """
    d = V(sin(yaw), 0, cos(yaw)); root = V(*root); P_, T_ = [], []; s = V(1, 0, -.5*sin(yaw)); s /= np.linalg.norm(s); n = V(0, .9, .25)+d*.25; n /= np.linalg.norm(n)
    for i in range(rows):
        t = i/rows; c = root+d*out*t**1.8+V(0, h*(1-(1-t)**1.6), 0); ww = w*(1-t*.5); P_ += [c-s*ww/2, c+s*ww/2]
    P_.append(root+d*out+V(0, h*.97, 0)); k = len(P_)
    for i in range(rows-1): a = i*2; T_ += [(a, a+1, a+2), (a+1, a+3, a+2)]
    T_.append((k-3, k-2, k-1))
    # lit like the ground it grows from, so a tuft never turns black against the sun
    foot, tip = sh(mix(P.meadowDark, P.meadow, .68), tone), sh(mix(P.meadow, P.straw, .34), tone)
    m.parts.append(dict(p=np.array(P_), n=np.tile(n, (k, 1)), t=np.array(T_), paint=lambda p, n: mixc(foot, tip, sstep(.0, .17, p[:, 1])), W=None, ao=0, z=0))
def grass_tuft(m):
    """A patch of blades: a tall heart with low ones straying out from it."""
    r = random.Random(11); k = m.n(11, 5)
    for i in range(k):
        a = i*2.39996+.4; c = i/k; rad = .03+.27*c**1.2; tall = i < k*.45
        blade(m, (sin(a)*rad*1.25, -.01, cos(a)*rad*.8), a, r.uniform(.20, .29) if tall else r.uniform(.11, .18), .05+.10*c, m.n(.058, .10), r.uniform(.94, 1.06), 2)

def flat(m, pts, tris, n, paint): m.parts.append(dict(p=np.array(pts, float), n=np.tile(V(*n)/np.linalg.norm(n), (len(pts), 1)), t=np.array(tris), paint=paint, W=None, ao=0, z=0))
def stalk(m, a, b, w, c=None): blade_c = c or mix(P.meadowDark, P.meadow, .4); flat(m, [V(*a)-V(w, 0, 0), V(*a)+V(w, 0, 0), b], [(0, 1, 2)], (0, .9, .3), blade_c)
def bloom(m, c, r, petals, paint, heart, dish=0., tilt=.45, wide=.62):
    """A flower facing the sky and a little towards the camera."""
    R = rotm(tilt, 0, 0); c = V(*c); n = R@V(0, 1, 0); P_, T_ = [c], []
    for i in range(petals):
        a = 2*pi*i/petals; h = pi/petals*wide; o = len(P_)
        P_ += [c+R@(V(cos(a-h), dish*.7, sin(a-h))*r*.72), c+R@(V(cos(a), dish, sin(a))*r), c+R@(V(cos(a+h), dish*.7, sin(a+h))*r*.72)]; T_ += [(0, o+1, o), (0, o+2, o+1)]
    flat(m, P_, T_, n, paint); k = m.n(5, 4); q = r*m.n(.36, .5); flat(m, [c+n*q*.9]+[c+R@(V(cos(2*pi*i/k)*q, .004, sin(2*pi*i/k)*q)) for i in range(k)], [(0, (i+1) % k+1, i+1) for i in range(k)], n, heart)
def flowers(m, seed, count, r, spread, height, petals, paint, heart, dish=0., wide=.62):
    q = random.Random(seed); k = m.n(count, max(2, round(count*.55)))
    for i in range(k):
        a = i*2.39996+seed; d = spread*math.sqrt((i+.3)/k); b = V(sin(a)*d*1.25, 0, cos(a)*d*.8); h = height*q.uniform(.75, 1.2); t = b+V(q.uniform(-.03, .03), h, q.uniform(-.02, .03))
        stalk(m, b, t, .011); bloom(m, t, r*q.uniform(.85, 1.15)*m.n(1, 1.15), m.n(petals, 4 if petals > 5 else 3), paint(i), heart, dish, q.uniform(.3, .6), wide)
    for i in range(m.n(3, 1)): a = i*2.5+1; d = spread*.8; blade(m, (sin(a)*d, -.01, cos(a)*d*.7), a, .12, .08, .05, 1., 2)
def daisies(m): flowers(m, 3, 5, .070, .24, .16, 7, lambda i: mix(P.enamel, '#ffffff', .5), P.uiStar, .05, .70)
def buttercups(m): flowers(m, 5, 5, .060, .24, .20, 5, lambda i: mix(P.uiStar, '#ffe14a', .55), mix(P.grainDark, P.uiStar, .4), .42, 1.)
def bluebells(m):
    """Soft blue spires for the shade under the trees."""
    q = random.Random(4); blue = mix(P.enamelTrim, '#b9b4ee', .55)
    for i in range(m.n(5, 3)):
        a = i*2.39996; d = .05+.17*i/5; b = V(sin(a)*d*1.2, 0, cos(a)*d*.8); h = q.uniform(.20, .28); lean_ = V(q.uniform(-.04, .04), 0, .03); stalk(m, b, b+V(0, h, 0)+lean_, .012)
        for j in range(m.n(4, 2)): t = .5+.5*(j+1)/m.n(4, 2); c = b+(V(0, h, 0)+lean_)*t+V((-1)**j*.022, 0, .01); z = .034*(1.35-t*.5); flat(m, [c+V(0, z, 0), c+V(-z, -z*.8, 0), c+V(0, -z*.5, z), c+V(z, -z*.8, 0)], [(0, 1, 2), (0, 2, 3)], (0, .6, .6), sh(blue, .92+.07*j))
    for i in range(m.n(4, 3)): a = i*1.7+.4; blade(m, (sin(a)*.12, -.01, cos(a)*.1), a, .15, .12, .05, .92, 2)
def clover(m):
    """A low cushion of three-part leaves with a few pink pompoms."""
    q = random.Random(9); leaf, edge = mix(P.carrotLeafDark, P.meadowDark, .5), mix(P.carrotLeaf, P.meadow, .45)
    for i in range(m.n(11, 5)):
        a = i*2.39996; d = .30*math.sqrt((i+.4)/m.n(11, 5)); c = V(sin(a)*d*1.2, q.uniform(.035, .075), cos(a)*d*.85); R = rotm(q.uniform(0, .5), q.uniform(0, 2), 0); z = q.uniform(.046, .062)*m.n(1, 1.3)
        for k in range(3): b = 2*pi*k/3; u, v = V(cos(b), 0, sin(b)), V(-sin(b), 0, cos(b)); pts = [c, c+R@(u*z-v*z*.62+V(0, .010, 0)), c+R@(u*z*1.25+V(0, .004, 0)), c+R@(u*z+v*z*.62+V(0, .010, 0))]; flat(m, pts, [(0, 2, 1), (0, 3, 2)], (0, 1, .2), sh(mix(leaf, edge, q.random()), 1.02))
    for i in range(m.n(3, 2)): a = i*2.2+.5; c = V(sin(a)*.17, .125, cos(a)*.11); stalk(m, (c[0], 0, c[2]), c, .01); m.ball(c, (.036, .034, .036), lambda p, n, y=c[1]: mixc(mix(P.chickenComb, '#ffffff', .62), '#fdeef0', sstep(y-.02, y+.03, p[:, 1])), 6, 3, ao=0)
def bush(m):
    """A round little shrub with a scatter of pale flowers."""
    cl = [((0, .34, 0), .36), ((.34, .26, .08), .27), ((-.33, .27, .05), .28), ((.05, .24, .28), .25), ((-.02, .28, -.26), .26), ((.16, .50, -.04), .22)]; f = inter(crown(cl, .06, .02, 12), above(-.02))
    m.sdf(f, (-.8, -.04, -.7), (.8, .85, .7), .035, 260, foliage(cl, sh(LEAF_DARK, .95), mix(P.carrotLeafDark, P.meadowDark, .35), mix(P.meadow, P.carrotLeaf, .4), .05, .75)); q = random.Random(3); got = 0
    while got < m.n(7, 3):
        d = V(q.gauss(0, 1), abs(q.gauss(.5, .7)), q.gauss(.3, 1)); d /= np.linalg.norm(d); c, R = cl[q.randrange(6)]; s = (V(*c)+d*R)[None]
        for _ in range(4): s = s-grad(f, s)*f(s)[:, None]
        if s[0, 1] < .12: continue
        n = grad(f, s)[0]; bloom(m, s[0]+n*.012, .05, 5, '#fff6f2', P.uiStar, .05, math.atan2(n[2], max(n[1], .2)), .8); got += 1
def stones(m):
    """Three stones that have sat here for years: moss on top, grass at the foot."""
    rock = mix(P.scoopMetalDark, P.rabbitGrey, .62); body = [((0, .12, 0), (.27, .21, .22), (0, .4, .12)), ((.31, .06, .10), (.16, .12, .14), (0, -.5, 0)), ((-.22, .04, .19), (.11, .08, .10), (0, 1, 0))]
    for i, (c, r, t) in enumerate(body):
        e = ell(c, r, t); f = inter(lambda p, e=e: e(p)+np.sin(p[..., 0]*13+i)*np.sin(p[..., 1]*11)*np.sin(p[..., 2]*12+2)*.018, above(-.02))
        def paint(p, n, i=i, r=r, c=c):
            b = mixc(sh(rock, .80), sh(rock, 1.16-.05*i), sstep(-.3, .9, up(n)))*(1+wob(p, 19)*.10)[:, None]; return mixc(b, mix(P.meadowDark, P.meadow, .5), sstep(.45, .8, up(n)+wob(p, 12, i)*.55)*(.85 if i < 2 else .3))
        m.sdf(f, V(*c)-.34, V(*c)+.34, .025, (120, 60, 34)[i], paint)
    for i, (x, z) in enumerate([(-.12, .26), (.18, .25), (.46, .20), (-.36, .18)][:m.n(4, 2)]): blade(m, (x, -.01, z), i*2+.6, .15, .05, .05, .95, 2); blade(m, (x+.04, -.01, z), i*2-1, .11, .05, .05, 1., 2)
def mushrooms(m):
    """A family of three under the trees: plump cream stalks, warm russet caps."""
    cap, rim, stem = mix(P.carrotDark, P.barnRed, .55), mix(P.straw, P.enamel, .5), mix(P.goatCream, '#ffffff', .4)
    for x, z, s, t in [(0, 0, 1., .06), (.115, .055, .68, -.14), (-.085, .08, .52, .16)]:
        R = dict(c=(x, -.005, z), rot=(0, 0, t), ao=.6); z_ = lambda pr: [(a*s, b*s) for a, b in pr]
        m.lathe(z_([(.038, 0), (.034, .05), (.027, .125)]), stem, seg=6, **R)
        m.lathe(z_([(.026, .118), (.088, .112), (.098, .128), (.074, .180), (0, .207)]), lambda p, n, y=s*.13: mixc(rim, cap, sstep(y-.012*s, y+.006*s, p[:, 1])), seg=9, **R)
        if m.q == 1 and s > .6:
            for k in range(3): a = k*1.75+.5; q = rotm(0, 0, t)@V(cos(a)*.058*s, .186*s, sin(a)*.058*s); m.ball(V(x, 0, z)+q, (.012*s+.003, .006, .012*s+.003), rim, 5, 3, ao=0)

# ---- the mess a pen gathers -------------------------------------------------------
def mud_patch(m):
    """
    Churned wet mud, about a metre across: a soft raised rim round a wet pool that
    catches the sky. Nothing lies loose beside it, because droppings get counted.
    """
    base = mix(P.soil, P.woodDark, .55); wet, dry, crust = sh(base, .62), sh(base, .80), sh(mix(P.soil, P.woodDark, .25), .94); sheen = mix(wet, P.waterLight, .42)
    edge = lambda a: .47*(1+.11*np.sin(a*2+.6)+.10*np.sin(a*3+1.3)+.07*np.sin(a*6+.6)); rings, seg = m.n([.2, .42, .62, .78, .9, 1.], [.45, .78, 1.]), m.n(22, 12)
    def at(t, a): q = edge(a)*t; x, z = q*cos(a), q*sin(a)*.88; return V(x, .008+.030*math.exp(-((t-.78)/.17)**2)*(1+.4*sin(a*4+.6))+.005*sin(x*21)*sin(z*18)-(.014 if t > .99 else 0), z)
    P_, N_, T_ = [at(0, 0)], [(0, 1, 0)], [(0, 1+i, 1+(i+1) % seg) for i in range(seg)]
    for j, t in enumerate(rings):
        for i in range(seg):
            a = 2*pi*i/seg; u, v = at(min(t+.02, 1), a)-at(min(t+.02, 1)-.04, a), at(t, a+.05)-at(t, a-.05); n = np.cross(v, u); P_.append(at(t, a)); N_.append(n/np.linalg.norm(n) if t < 1 else V(0, 1, 0))
            if j: e, f, d = 1+j*seg+i, 1+j*seg+(i+1) % seg, seg; T_ += [(e, f, e-d), (f, f-d, e-d)]
    def paint(p, n):
        x, z = p[:, 0], p[:, 2]/.88; t = np.hypot(x, z)/edge(np.arctan2(z, x)); c = mixc(wet, dry, sstep(.40, .80, t+wob(p, 13)*.15)); c = mixc(c, crust, sstep(.78, 1., t)*.8)
        return mixc(c, sheen, sstep(.62, .40, np.hypot(x*2.34+.15, z*3.6+.1)+wob(p, 15)*.12)*.75)
    m.raw(P_, N_, T_, paint, ao=0)

# ---- sky ------------------------------------------------------------------------
def clouds(m):
    """A ring of rounded clouds low over the hills, seen only from the park in the middle."""
    r = random.Random(21); k = 9
    for i in range(k):
        a = 2*pi*(i+r.uniform(-.28, .28))/k; D = 128; s = r.uniform(.8, 1.5); y = r.uniform(7, 17); side = V(-sin(a), 0, cos(a)); c = V(cos(a)*D, y, sin(a)*D); n = r.choice((4, 5, 6))
        puffs = [(c+side*(j-(n-1)/2)*5.2*s+V(0, r.uniform(-.4, .9)*s+2.6*s*math.sin(pi*(j+.5)/n), 0), s*(2.2+3.2*math.sin(pi*(j+.5)/n)*r.uniform(.85, 1.15))) for j in range(n)]
        f = inter(un([ell(q, (R*1.12, R*.86, R)) for q, R in puffs], 1.6*s), above(y-1.5*s)); lo = np.min([q-R*1.3 for q, R in puffs], 0); hi = np.max([q+R*1.3 for q, R in puffs], 0)
        m.sdf(f, lo, hi, m.n(1.1, 1.5)*s, 170, lambda p, n, y=y, s=s: mixc('#dfe9f2', '#ffffff', sstep(y-1.5*s, y+3.5*s, p[:, 1]+n[:, 1]*1.2*s)), ao=0)

# ---- the country beyond the hedge --------------------------------------------------
EDGE = 32.   # half the park, as GROUND_HALF in layout.ts
def countryside(m):
    """
    The park's own hedge, then a patchwork of fields climbing into low hills with
    hedgerows, trees and a neighbour's farm. The camera never looks south, so
    little is built there.
    """
    r = random.Random(14); R0, R1 = EDGE, 118.; quick = m.q < 1
    def land(x, z):
        d = max(abs(x), abs(z))-EDGE; t = min(max(d-1.5, 0)/70, 1); rise = t*t*(3-2*t)
        return -.02+rise*(3.4+1.9*sin(x*.045+1)+1.6*sin(z*.052+x*.02))+min(max(d-2, 0)/14, 1)*(.45+.45*sin(x*.13+z*.07)*sin(z*.11+2))
    # Field corners: a grid that tightens towards the park and is pulled about so nothing is square.
    xs = [-R1, -92, -70, -52, -R0-1.2, -15, 4, 18, R0+1.2, 50, 70, 94, R1]; zs = [-R1, -90, -70, -52, -R0-1.2, -12, 10, R0+1.2, 44]
    inner = lambda x, z: abs(x) <= R0+1.3 and abs(z) <= R0+1.3
    def corner(i, j):
        x, z = xs[i], zs[j]
        if inner(x, z): return (x, z)
        q = random.Random(i*31+j); w = 5.5 if max(abs(x), abs(z)) < 100 else 0
        if abs(x) < R0 and z == zs[4]: return (x, z)
        return (x+q.uniform(-w, w)*(abs(abs(x)-R0-1.2) > .1), z+q.uniform(-w, w)*(abs(abs(z)-R0-1.2) > .1))
    crops = [(P.meadow, .06), (mix(P.meadow, P.straw, .34), .05), (mix(P.meadowDark, P.meadow, .5), .07), (mix(P.straw, P.grain, .35), .10), (mix(P.meadow, P.carrotLeaf, .5), .06), (mix(P.soil, P.path, .5), .12), (mix(P.meadow, P.straw, .62), .07)]
    haze = lambda c, x, z: c
    def lerp2(a, b, c, d, u, v): return tuple((a[k]*(1-u)+b[k]*u)*(1-v)+(c[k]*(1-u)+d[k]*u)*v for k in (0, 1))
    up3 = lambda x, z: (lambda n: n/np.linalg.norm(n))(V(land(x-.5, z)-land(x+.5, z), 1, land(x, z-.5)-land(x, z+.5)))
    edges = []; P_, N_, C_, T_ = [], [], [], []
    for i in range(len(xs)-1):
        for j in range(len(zs)-1):
            if abs((xs[i]+xs[i+1])/2) < R0 and abs((zs[j]+zs[j+1])/2) < R0: continue
            a, b, c, d = corner(i, j), corner(i+1, j), corner(i, j+1), corner(i+1, j+1); near_ = max(min(abs(xs[i]), abs(xs[i+1])), min(abs(zs[j]), abs(zs[j+1]))) < 72
            col, con = crops[(i*3+j*5+(i*j) % 3) % len(crops)]; col = sh(col, r.uniform(.95, 1.05)); across = (i+j) % 2; nu, nv = (m.n(6, 4), m.n(2, 1)) if near_ else (m.n(4, 2), m.n(2, 1))
            for s in range(nu):
                cc = sh(col, 1+con*(1 if s % 2 else -1)); o = len(P_)
                for k in range(nv+1):
                    for e in (s/nu, (s+1)/nu): q = lerp2(a, b, c, d, *((e, k/nv) if across else (k/nv, e))); P_.append((q[0], land(*q), q[1])); N_.append(up3(*q)); C_.append(cc)
                for k in range(nv): g = o+k*2; T_ += [(g, g+1, g+2), (g+1, g+3, g+2)]
            for p, q, far in ((a, b, zs[j]), (a, c, xs[i])): edges.append((p, q))
    C_ = np.array(C_); m.raw(P_, N_, T_, lambda p, n: C_, ao=0)
    g_sun, g_mid, g_dark = mix(P.meadow, P.meadowDark, .35), mix(P.meadowDark, P.carrotLeafDark, .35), sh(mix(P.meadowDark, P.carrotLeafDark, .6), .72)
    def hedge(path, w, h, sides, seed):
        """A clipped bank of leaves along a line, lumpy on top."""
        q = random.Random(seed); k = len(path); rows = []
        for i, (x, z) in enumerate(path):
            a, b = path[max(i-1, 0)], path[min(i+1, k-1)]; d = V(b[0]-a[0], 0, b[1]-a[1]); d /= np.linalg.norm(d); s = V(-d[2], 0, d[0]); ww, hh, y = w*q.uniform(.84, 1.16), h*q.uniform(.84, 1.18), land(x, z)
            if i in (0, k-1): hh *= .75; ww *= .7
            rows.append([V(x, y-.12, z)+s*ww*math.copysign(abs(cos(t))**.7, cos(t))*(1-.12*sin(t))+V(0, hh*sin(t)**.6 if sin(t) > 0 else 0, 0) for t in np.linspace(pi, 0, sides)])
        base = np.array([[q_[1] for q_ in row] for row in rows]); lo = base.min(1); g = np.array(rows); p = g.reshape(-1, 3); foot = np.repeat(lo, sides)
        tone = np.repeat([q.uniform(-.12, .12) for _ in range(k)], sides)
        def paint(p, n): t = np.clip((p[:, 1]-foot)/h+tone, 0, 1); return np.where((t < .55)[:, None], mixc(g_dark, g_mid, t/.55), mixc(g_mid, g_sun, (t-.55)/.45))
        o = len(m.parts); m.sheet(g, paint, ao=0)
        nn = m.parts[o]['n']; c_ = np.repeat(np.array([row[0]*.5+row[-1]*.5 for row in rows]), sides, 0); flip = np.einsum('ij,ij->i', nn, p-c_) < 0
        if flip.mean() > .5: m.parts[o]['n'] = -nn; m.parts[o]['t'] = m.parts[o]['t'][:, ::-1]
        for e in (0, k-1): m.raw(rows[e], [(V(*(rows[e][0]*.5+rows[e][-1]*.5))-V(*(rows[min(max(e, 1), k-2)][0]*.5+rows[min(max(e, 1), k-2)][-1]*.5)))/1.]*sides, [(0, i, i+1) for i in range(1, sides-1)], g_dark, ao=0)
    def along(p, q, step): L = math.hypot(q[0]-p[0], q[1]-p[1]); k = max(2, round(L/step)); return [(p[0]+(q[0]-p[0])*i/k, p[1]+(q[1]-p[1])*i/k) for i in range(k+1)]
    H = EDGE+.6; lane = 1.7
    for n_, (p, q) in enumerate([((-H, H), (-H, -H)), ((-H, -H), (H, -H)), ((H, -H), (H, H)), ((-H, H), (-lane, H)), ((lane, H), (H, H))]): hedge(along(p, q, m.n(1.6, 4)), .62, 1.25, m.n(6, 4), n_)
    trees = []; homes = [(-13, -58), (-21, -60), (47, -40)]
    for n_, (p, q) in enumerate(edges):
        mx, mz = (p[0]+q[0])/2, (p[1]+q[1])/2; d = max(abs(mx), abs(mz))
        if d < EDGE+3 or d > 100 or mz > 30 or (n_ % 3 == 2 and d > 50) or any(min(math.hypot(p[0]+(q[0]-p[0])*t-hx, p[1]+(q[1]-p[1])*t-hz) for t in (0, .25, .5, .75, 1)) < 8 for hx, hz in homes): continue
        hedge(along(p, q, (3.6 if d < 56 else 8)*m.n(1, 2.4)), .75, 1.3 if d < 56 else 1.7, m.n(4, 3) if d < 56 else 3, 40+n_)
        for k in range(r.choice((0, 0, 1))): t = r.uniform(.1, .9); trees.append((p[0]+(q[0]-p[0])*t, p[1]+(q[1]-p[1])*t, r.uniform(2.2, 3.4)))
    for x, z, s in trees[::m.n(1, 3)]:
        y = land(x, z); m.cyl((x, y-.2, z), (x, y+s*.6, z), .16*s*.6, .11*s*.6, BARK_DARK, 6, ao=0) if not quick else None; col = r.choice((g_mid, mix(g_mid, g_sun, .6), mix(g_mid, P.straw, .22)))
        for dx, dy, dz, w in [(0, 1.05, 0, .62), (.42, .80, .1, .44), (-.40, .86, .16, .46)][:2 if quick or max(abs(x), abs(z)) > 62 else 3]:
            c = V(x+dx*s, y+dy*s, z+dz*s); m.ball(c, (w*s, w*s*.86, w*s), lambda p, n, col=col, c=c, w=w*s: mixc(sh(col, .62), sh(col, 1.14), sstep(-.8, .9, (p[:, 1]-c[1])/w+wob(p, 2)*.3)), 6, 4, ao=0)
    def house(x, z, yaw, w, d, h, wall, roof):
        y = land(x, z)-.3; R = rotm(0, yaw, 0); at = lambda p: R@V(*p)+V(x, y, z); rh = d*.55
        m.box(at((0, h/2, 0)), (w, h, d), wall, .05, (0, yaw, 0), ao=0, seg=0)
        for s in (-1, 1): m.sheet([[at((a*(w/2+.3), h+rh, 0)) for a in (-1, 1)], [at((a*(w/2+.3), h-.25, s*(d/2+.4))) for a in (-1, 1)]], roof, .18, ao=0)
        for s in (-1, 1): m.raw([at((s*w/2, h, -d/2)), at((s*w/2, h, d/2)), at((s*w/2, h+rh, 0))], [R@V(s, 0, 0)]*3, [(0, 1, 2)], wall, ao=0)
        return at
    at = house(-13, -58, .35, 6.4, 4, 2.7, mix(P.enamel, P.goatCream, .5), P.barnRed)
    for x in (-1.9, 0, 1.9): m.box(at((x, 1.6, 2.02)), (.8, .9, .08), P.enamelTrim, .01, (0, .35, 0), ao=0, seg=0)
    m.box(at((1.9, 5.0, -.5)), (.7, 1.6, .7), P.barnRoof, .02, (0, .35, 0), ao=0, seg=0)
    house(-21, -60, 1.2, 5.6, 4.2, 2.6, P.barnRed, P.barnRoof); house(47, -40, -.5, 5.2, 3.6, 2.4, mix(P.enamel, P.straw, .25), P.barnRoof)

build({'treeOak': tree_oak, 'treeBlossom': tree_blossom, 'treePine': tree_pine, 'treeBirch': tree_birch, 'grassTuft': grass_tuft,
       'daisies': daisies, 'buttercups': buttercups, 'bluebells': bluebells, 'clover': clover, 'bush': bush, 'stones': stones, 'mushrooms': mushrooms,
       'mudPatch': mud_patch, 'clouds': clouds, 'countryside': countryside})

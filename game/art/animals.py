"""The farm's animals. See ART.md for the look; the goat is the reference."""
from kit import *
from faces import *

PINK = '#e3a596'

# ---------------------------------------------------------------- goat -------
GOAT_COATS = [
    dict(name='cream', base='#efe3cb', patch='#c39a6c', pale='#fbf4e4', tuft='#fbf4e4', horn='#8a7059', hoof='#54412f', lay='saddle'),
    dict(name='chestnut', base='#9a7350', patch='#6d4d35', pale='#f0e2c8', tuft='#f0e2c8', horn='#5d4a3a', hoof='#3d2e22', lay='stripes'),
    dict(name='splotch', base='#f6efe0', patch='#7d6049', pale='#fdf8ec', tuft='#7d6049', horn='#766050', hoof='#4a392b', lay='blotch'),
    dict(name='belted', base='#c89e6e', patch='#f3e6cd', pale='#f7ecd6', tuft='#a67c50', horn='#6b5645', hoof='#4a3828', lay='belt')]

def goat(m):
    m.coats = [c['name'] for c in GOAT_COATS]; per = lambda f: [(lambda p, n, c=c: f(c, p, n)) for c in GOAT_COATS]; flat = lambda f: [f(c) for c in GOAT_COATS]
    HX = .135; legs = [(-1, .205), (1, .205), (-1, -.25), (1, -.25)]; L4 = ('FL', 'FR', 'BL', 'BR')
    EYE = [V(s*.128, .985, .488) for s in (-1, 1)]; ER = .055; gz = lambda s: unit((s*.66, .06, .75))
    m.bones([('body', None, (0, .55, 0)), ('neck', 'body', (0, .66, .2)), ('head', 'neck', (0, .90, .35)), ('jaw', 'head', (0, .855, .47)),
             ('earL', 'head', (-.15, 1.01, .35)), ('earR', 'head', (.15, 1.01, .35)), ('lidL', 'head', EYE[0]), ('lidR', 'head', EYE[1]), ('tail', 'body', (0, .70, -.40))]
            + [('leg'+L4[i], 'body', (s*(.145 if z < 0 else HX), .43, z)) for i, (s, z) in enumerate(legs)]
            + [('shin'+L4[i], 'leg'+L4[i], (s*(.14 if z < 0 else HX), .225, z-.03 if z < 0 else z)) for i, (s, z) in enumerate(legs)])
    # volumes
    torso = un([ell((0, .555, -.05), (.262, .235, .34)), ell((0, .585, -.25), (.225, .215, .19)), ell((0, .57, .18), (.205, .225, .19)), ell((0, .47, -.06), (.225, .17, .25))], .10)
    neck = cone((0, .63, .2), (0, .88, .345), .165, .125)
    head = un([ell((0, .975, .375), (.188, .172, .178)), cone((0, .945, .44), (0, .885, .60), .135, .1), ell((0, .878, .635), (.112, .082, .085)), *both(lambda s: ell((s*.095, .905, .455), (.085, .085, .1)))], .075)
    jaw = ell((0, .823, .575), (.078, .05, .095))
    def leg(s, z):
        if z < 0: return un([ell((s*.15, .43, z+.005), (.098, .15, .125)), cone((s*.145, .36, z), (s*.14, .225, z-.035), .075, .052), cone((s*.14, .225, z-.035), (s*.14, .09, z-.005), .05, .046), ell((s*.14, .088, z), (.058, .034, .06))], .05)
        return un([ell((s*HX, .45, z), (.085, .12, .09)), cone((s*HX, .40, z), (s*HX, .225, z+.006), .07, .054), cone((s*HX, .225, z+.006), (s*HX, .09, z), .052, .046), ell((s*HX, .088, z), (.058, .034, .06))], .045)
    lf = [leg(s, z) for s, z in legs]; erot = lambda s: (.12, s*-.28, s*-.34)
    def ear(s):
        c = (s*.268, .962, .335); outer = un([ell(c, (.135, .062, .03), erot(s)), cone((s*.15, 1.01, .35), (s*.2, .99, .345), .042, .05)], .035)
        return cut(outer, ell((c[0]+s*.008, c[1]+.002, c[2]+.031), (.102, .04, .025), erot(s)), .014)
    ef = [ear(-1), ear(1)]; sockets = [ell(EYE[i]+gz(s)*.032, (.052,)*3) for i, s in enumerate((-1, 1))]
    trunk = un([torso, neck], .14)
    bib = tufts([((0, .69, .30), (0, .535, .385), (0, 0, .03), .075), ((-.07, .66, .285), (-.078, .56, .36), (-.005, 0, .025), .055), ((.07, .66, .285), (.078, .56, .36), (.005, 0, .025), .055), ((-.03, .60, .30), (-.028, .465, .335), (0, 0, .025), .05), ((.03, .60, .30), (.034, .465, .335), (0, 0, .025), .05)])
    def main(p):
        d = smin(smin(trunk(p), head(p), .09), jaw(p), .05)
        for l in lf: d = smin(d, l(p), .07)
        for s in sockets: d = cut(lambda q, d=d: d, s, .03)(p)
        for e in ef: d = smin(d, e(p), .022)
        return smin(d, bib(p), .045)
    def skin(p):
        """Each vertex follows the volumes it is nearest to."""
        D = np.full((len(p), len(m.bone)), 9.); D[:, 0] = torso(p); D[:, 1] = neck(p)+.012; D[:, 2] = head(p); D[:, 3] = jaw(p)+.004+np.maximum(p[:, 1]-.845, 0)*2; D[:, 4] = ef[0](p); D[:, 5] = ef[1](p)
        for k in range(4): d = lf[k](p); t = sstep(.265, .185, p[:, 1]); D[:, 9+k] = d+t*.12; D[:, 13+k] = d+(1-t)*.12
        return np.clip(1-(D-D.min(1, keepdims=True))/.085, 0, 1)**2
    def coat(c, p, n):
        W = skin(p); W = W/W.sum(1, keepdims=True); hd = W[:, 2:6].sum(1); ax = np.abs(p[:, 0]); lay = c['lay']; patch, pale = c['patch'], c['pale']; col = np.tile(hexc(c['base']), (len(p), 1))
        if lay == 'saddle': col = mixc(col, patch, blob(p, (0, .80, -.13), (.30, .17, .27)))
        if lay == 'stripes': col = mixc(col, patch, sstep(.075, .035, ax)*sstep(.66, .74, p[:, 1])*(p[:, 2] < .25))
        if lay == 'blotch':
            for cc, r, s in [((.22, .62, -.22), (.17,)*3, 0), ((-.24, .58, .02), (.15, .16, .15), 2), ((.17, .64, .22), (.1, .12, .12), 4), ((-.13, .72, -.33), (.14, .12, .12), 5), ((.14, 1.01, .46), (.11, .12, .13), 0)]: col = mixc(col, patch, blob(p, cc, r, s=s))
        if lay == 'belt': col = mixc(col, patch, sstep(.13, .10, np.abs(p[:, 2]+.03+wob(p, 10)*.05))*(1-hd))
        col = mixc(col, pale, sstep(.035, .005, bib(p))*.95); col = mixc(col, pale, sstep(-.55, -.85, n[:, 1])*(p[:, 1] > .28)*(p[:, 1] < .6)*.8)
        col = mixc(col, pale, sstep(.575, .615, p[:, 2]-.25*(p[:, 1]-.88))*(hd > .5))
        if lay != 'blotch': col = mixc(col, pale, sstep(.026, .012, np.abs(ax-(.083-.10*(p[:, 2]-.5))))*sstep(.40, .45, p[:, 2])*sstep(.90, .94, p[:, 1])*(hd > .5)*(.7 if lay == 'saddle' else .95))
        sock = mix(c['hoof'], patch, .65) if lay == 'saddle' else pale if lay in ('stripes', 'belt') else c['base']; col = mixc(col, sock, sstep(.20, .165, p[:, 1]+wob(p, 30)*.015))
        inner = np.zeros(len(p))
        for s in (-1, 1): inner = np.maximum(inner, sstep(.012, -.002, ell((s*.276, .964, .345), (.105, .045, .05), erot(s))(p)))
        col = mixc(col, PINK, sstep(.35, .65, n[:, 2])*sstep(.175, .20, ax)*(W[:, 4:6].sum(1) > .5)*inner)
        for s in (-1, 1): col = mixc(col, PINK, np.clip(1-np.linalg.norm((p-V(s*.145, .905, .52))/V(.06, .045, .06), axis=1), 0, 1)**.7*.55)
        return col
    m.sdf(main, (-.46, .03, -.5), (.46, 1.2, .78), .0095, 3000, per(coat), skin)
    for s in (-1, 1):
        pts = bez([(s*.072, 1.09, .35), (s*.085, 1.26, .385), (s*.15, 1.36, .29), (s*.178, 1.335, .15)], 22); rs = [.047*(1-i/21)**.8+.011+(.0035*sin(i*2.1) if i < 17 else 0) for i in range(22)]
        m.sdf(chain(pts, rs), (min(0, s*.3), 1., .08), (max(0, s*.3), 1.42, .46), .007, 230, per(lambda c, p, n: mixc(c['horn'], sh(c['horn'], 1.2), sstep(1.12, 1.36, p[:, 1]))), 'head')
    fore = tufts([((0, 1.135, .36), (.012, 1.075, .535), (0, .032, .02), .045), ((-.045, 1.125, .36), (-.072, 1.07, .505), (-.01, .03, .02), .036), ((.045, 1.125, .36), (.085, 1.085, .50), (.01, .03, .02), .036), ((0, 1.13, .33), (.0, 1.175, .25), (0, .015, 0), .035)])
    beard = tufts([((0, .80, .595), (0, .655, .60), (0, 0, .018), .044), ((-.026, .805, .58), (-.04, .695, .565), (-.008, 0, .01), .034), ((.026, .805, .58), (.04, .70, .57), (.008, 0, .01), .034)])
    tail = tufts([((0, .70, -.41), (0, .895, -.515), (0, .005, -.04), .056), ((0, .715, -.425), (-.045, .85, -.52), (-.015, 0, -.03), .044), ((0, .715, -.425), (.045, .86, -.515), (.015, 0, -.03), .044)])
    m.sdf(fore, (-.16, 1.0, .18), (.16, 1.24, .6), .0075, 300, flat(lambda c: c['tuft']), 'head'); m.sdf(beard, (-.1, .62, .5), (.1, .87, .68), .0075, 200, flat(lambda c: c['tuft']), 'jaw')
    m.sdf(tail, (-.13, .6, -.6), (.13, .95, -.33), .0075, 220, per(lambda c, p, n: mixc(c['patch'] if c['lay'] == 'saddle' else c['base'], c['pale'], sstep(.78, .84, p[:, 1]))), 'tail')
    for k, (s, z) in enumerate(legs):
        x = s*(.14 if z < 0 else HX); hoof = cut(inter(cone((x, .062, z), (x, .036, z+.012), .05, .06), above(.002)), ell((x, .02, z+.075), (.009, .07, .045)), .008)
        m.sdf(hoof, (x-.09, -.01, z-.08), (x+.09, .13, z+.1), .0065, 110, flat(lambda c: c['hoof']), 'shin'+L4[k], .6)
    m.sdf(un([ell((0, .922, .703), (.048, .027, .026)), ell((0, .902, .712), (.02, .022, .016))], .02), (-.07, .87, .66), (.07, .97, .75), .005, 120, flat(lambda c: '#6b4538' if c['lay'] == 'stripes' else '#b0705f'), 'head', 0)
    for i, s in enumerate((-1, 1)):
        eye(m, s, EYE[i], ER, gz(s), lid=flat(lambda c: sh(c['patch'] if c['lay'] == 'blotch' and i == 1 else c['base'], .93)), lid_skin=('lidL', 'lidR')[i])
        m.ball((s*.026, .922, .7255), (.0095, .007, .006), '#4b2d25', 8, 6, skin='head', ao=0)
    stroke(m, [onto(main, x, .838+5.2*x*x+60*x**4) for x in np.linspace(-.086, .086, 21)], .0052); stroke(m, [onto(main, 0, y) for y in np.linspace(.890, .840, 5)], .0045)
    grow(m, 'head', 1.17, ['head', 'jaw', 'earL', 'earR', 'lidL', 'lidR'])

# ---------------------------------------------------------------- shared by the rest ---
def leaf(path, ws, hs, face, k=.004):
    """
    A flat tapering blade along a path: an ear, a feather, a webbed toe. ws and hs are its half width
    and half thickness along the way, face the side it shows. f.at(p) gives where a point lies on it:
    across (-1..1), along (0..1) and through (-1 back .. 1 front).
    """
    P_ = [V(*q) for q in path]; F = V(*face); N = len(P_)-1; st = lambda a, i, t: a[i]+(a[i+1]-a[i])*t
    ws = np.interp(np.linspace(0, 1, N+1), np.linspace(0, 1, len(ws)), ws); hs = np.interp(np.linspace(0, 1, N+1), np.linspace(0, 1, len(hs)), hs); S = []
    for a, b in zip(P_, P_[1:]): d = b-a; L = np.linalg.norm(d); d = d/L; n = F-d*(F@d); n /= np.linalg.norm(n); S.append((a, d, L, np.cross(d, n), n))
    def at(p):
        best = np.full(len(p), 9.); u = np.zeros(len(p)); al = np.zeros(len(p)); th = np.zeros(len(p)); d_ = None
        for i, (a, d, L, s, n) in enumerate(S):
            q = p-a; t = np.clip(q@d/L, 0, 1); e = q@d-t*L; w = st(ws, i, t); h = st(hs, i, t); x = q@s; y = q@n
            k0 = np.sqrt((x/w)**2+(y/h)**2+(e/w)**2); k1 = np.sqrt((x/w**2)**2+(y/h**2)**2+(e/w**2)**2)
            v = np.where(k1 < 1e-6, -np.minimum(w, h), k0*(k0-1)/np.maximum(k1, 1e-6)); m = v < best; best = np.where(m, v, best)
            d_ = v if d_ is None else smin(d_, v, k); u = np.where(m, x/w, u); al = np.where(m, (i+t)/N, al); th = np.where(m, y/h, th)
        return d_, u, al, th
    f = lambda p: at(p)[0]; f.at = lambda p: at(p)[1:]; return f
def follow(m, vols, soft=.05):
    """Skin weights: each vertex follows the volumes it is nearest to. vols: [(bone, volume), ...]."""
    ids = [m.bone.index(b) for b, _ in vols]
    def skin(p):
        D = np.full((len(p), len(m.bone)), 9.)
        for i, (_, f) in zip(ids, vols): D[:, i] = np.minimum(D[:, i], f(p))
        return np.clip(1-(D-D.min(1, keepdims=True))/soft, 0, 1)**2
    return skin
def part(f, axis, a, b, far=.12):
    """f, but only as a bone's share: it fades out of reach beyond b (a < b: towards +axis is away)."""
    return lambda p: f(p)+sstep(a, b, p[:, axis])*far
def locks_of(items, k=.02):
    """Like tufts, but each lock ends soft and round: fur rather than feathers."""
    return un([chain([V(*a), (V(*a)+V(*b))/2+V(*o), V(*b)], [r, r*.86, r*.42]) for a, b, o, r in items], k)
# The farm is seen from above, where a low lid slants and looks cross: these lids rest high, inner ends up.
WIDE_EYED = dict(lift=math.radians(74), wide=.95, tilt=.36)
def per(coats, f): return [(lambda p, n, c=c: f(c, p, n)) for c in coats]
def flat(coats, f): return [f(c) for c in coats]
def glow(col, p, c, r, tone=PINK, amount=.5): return mixc(col, tone, np.clip(1-np.linalg.norm((p-V(*c))/V(*r), axis=1), 0, 1)**.7*amount)
def bake(m):
    """Settle every paint now. Call it before grow(), or the patterns slide off the bigger head."""
    for q in m.parts:
        f = q['paint']; f = f if isinstance(f, (list, tuple)) and len(f) == len(m.coats) else [f]*len(m.coats); n = len(q['p'])
        one = lambda g: g(q['p'], q['n']) if callable(g) else np.tile(hexc(g), (n, 1)); q['paint'] = [np.broadcast_to(one(g), (n, 3)) for g in f]
def within(f, p, soft=.012): return sstep(soft, -soft*.2, f(p))

# -------------------------------------------------------------- rabbit -------
RABBIT_COATS = [
    dict(name='grey', base='#a9a19b', back='#8f8782', pale='#f6f1ea', ear='#9a918b', eye='#7a4b2c', lay='belly'),
    dict(name='white', base='#f7f2ea', back='#ece2d4', pale='#fffdf8', ear='#f3ebdf', eye='#5d7f9a', lay='belly'),
    dict(name='dutch', base='#8a6244', back='#76523a', pale='#f9f3e8', ear='#7d573d', eye='#6b4226', lay='dutch'),
    dict(name='sandy', base='#dcb178', back='#c9975c', pale='#fbf0da', ear='#cf9f66', eye='#7a4b2c', lay='belly')]

def rabbit(m):
    C = RABBIT_COATS; m.coats = [c['name'] for c in C]; m.ao_reach = .2
    EYE = [V(s*.118, .462, .262) for s in (-1, 1)]; ER = .041; EYE0 = list(EYE); gz = lambda s: unit((s*.70, .16, .69))
    m.bones([('body', None, (0, .20, -.10)), ('chest', 'body', (0, .24, .02)), ('head', 'chest', (0, .355, .13)), ('nose', 'head', (0, .42, .33)),
             ('earL', 'head', (-.055, .555, .17)), ('earR', 'head', (.055, .555, .17)), ('tipL', 'earL', (-.085, .72, .135)), ('tipR', 'earR', (.085, .72, .135)),
             ('lidL', 'head', EYE[0]), ('lidR', 'head', EYE[1]), ('tail', 'body', (0, .235, -.315)),
             ('legFL', 'chest', (-.085, .17, .13)), ('legFR', 'chest', (.085, .17, .13)), ('legBL', 'body', (-.14, .175, -.13)), ('legBR', 'body', (.14, .175, -.13)),
             ('shinBL', 'legBL', (-.145, .055, -.14)), ('shinBR', 'legBR', (.145, .055, -.14)), ('shinFL', 'legFL', (-.08, .075, .155)), ('shinFR', 'legFR', (.08, .075, .155))])
    rump = un([ell((0, .235, -.140), (.180, .190, .195)), ell((0, .285, -.06), (.15, .15, .16))], .08); chest = un([ell((0, .245, .055), (.155, .165, .155)), ell((0, .235, .13), (.115, .125, .09))], .06)
    head = un([ell((0, .452, .205), (.158, .142, .15)), *both(lambda s: ell((s*.07, .405, .268), (.082, .068, .075)))], .06)
    snout = un([*both(lambda s: ell((s*.03, .397, .345), (.042, .034, .036))), ell((0, .425, .325), (.048, .035, .045))], .03); chin = ell((0, .368, .315), (.04, .026, .035))
    haunch = [ell((s*.150, .160, -.115), (.083, .13, .132), (.15, 0, 0)) for s in (-1, 1)]; foot = [un([ell((s*.14, .036, -.045), (.048, .037, .125)), ell((s*.142, .04, .04), (.053, .038, .05))], .03) for s in (-1, 1)]
    arm = [cone((s*.085, .19, .13), (s*.078, .06, .165), .058, .04) for s in (-1, 1)]; paw = [ell((s*.076, .034, .195), (.043, .034, .058)) for s in (-1, 1)]
    paths = [bez([(-.052, .54, .18), (-.06, .70, .115), (-.105, .80, .10), (-.165, .795, .16)], 9), bez([(.052, .54, .18), (.055, .70, .12), (.10, .77, .08), (.135, .855, .115)], 9)]
    WS = [.034, .050, .062, .066, .060, .045, .018]; HS = [.026, .024, .022, .02, .018, .015, .009]; FACE = [(-.3, .1, 1), (.3, .0, 1)]
    ear = [leaf(p, WS, HS, f) for p, f in zip(paths, FACE)]
    groove = [leaf([q+unit(f)*.022 for q in p[1:-1]], [w*.62 for w in WS[1:-1]], [.017]*4, f) for p, f in zip(paths, FACE)]
    ears = [cut(e, g, .012) for e, g in zip(ear, groove)]
    sockets = [ell(EYE[i]+gz(s)*.026, (.040,)*3) for i, s in enumerate((-1, 1))]
    ruff = tufts([((0, .335, .19), (0, .205, .248), (0, 0, .02), .055), ((-.055, .33, .17), (-.062, .225, .225), (-.004, 0, .016), .042), ((.055, .33, .17), (.062, .225, .225), (.004, 0, .016), .042)])
    cowlick = tufts([((.004, .575, .215), (.012, .566, .332), (0, .020, .006), .030), ((-.03, .572, .21), (-.052, .566, .296), (-.004, .014, .004), .026), ((.034, .572, .21), (.060, .568, .292), (.004, .014, .004), .026)], .03)
    def main(p):
        d = smin(smin(rump(p), chest(p), .10), smin(smin(head(p), snout(p), .03), chin(p), .02), .05)
        for h in haunch: d = smin(d, h(p), .016)
        for f in foot+paw: d = smin(d, f(p), .022)
        for a in arm: d = smin(d, a(p), .04)
        for s in sockets: d = cut(lambda q, d=d: d, s, .022)(p)
        for e in ears: d = smin(d, e(p), .02)
        return smin(smin(d, ruff(p), .03), cowlick(p), .018)
    low = lambda f, y: part(f, 1, y, y+.05); high = lambda f, y: (lambda p: f(p)+sstep(y+.03, y-.03, p[:, 1])*.12)
    tip = lambda f, a, b, s: (lambda p: f(p)+(sstep(a, b, f.at(p)[1]) if s else sstep(b, a, f.at(p)[1]))*.12)
    skin = follow(m, [('body', rump), ('chest', lambda p: np.minimum(chest(p), ruff(p))), ('head', lambda p: np.minimum(head(p), cowlick(p))), ('head', chin), ('nose', lambda p: snout(p)-.004),
        *[('leg'+k, high(f, .07)) for k, f in zip(('BL', 'BR'), haunch)], *[('shin'+k, f) for k, f in zip(('BL', 'BR'), foot)],
        *[('leg'+k, high(f, .07)) for k, f in zip(('FL', 'FR'), arm)], *[('shin'+k, f) for k, f in zip(('FL', 'FR'), paw)],
        *[('ear'+k, tip(f, .42, .68, 1)) for k, f in zip('LR', ear)], *[('tip'+k, tip(f, .42, .68, 0)) for k, f in zip('LR', ear)]])
    def coat(c, p, n):
        ax = np.abs(p[:, 0]); col = np.tile(hexc(c['base']), (len(p), 1)); pale = c['pale']; e = np.minimum(ear[0](p), ear[1](p)) < .006; e &= p[:, 1] > .56
        col = mixc(col, c['back'], sstep(.1, .9, n[:, 1])*(p[:, 1] < .62)*.8)
        col = mixc(col, pale, sstep(-.2, -.75, n[:, 1])*(p[:, 1] < .45))
        col = mixc(col, pale, sstep(.02, -.004, ruff(p))*.95)
        feet = np.minimum.reduce([f(p) for f in foot+paw]); col = mixc(col, pale, sstep(.012, .0, feet)*(1 if c['lay'] == 'dutch' else .75))
        col = mixc(col, pale, sstep(.016, .002, np.minimum(snout(p), chin(p))))
        if c['lay'] == 'dutch':
            col = mixc(col, pale, sstep(-.045, -.005, p[:, 2]+wob(p, 20)*.02)*(p[:, 1] < .365)*sstep(.365, .335, p[:, 1])); col = mixc(col, pale, sstep(.052, .034, ax-.35*np.clip(.50-p[:, 1], 0, .2))*sstep(.22, .26, p[:, 2])*(p[:, 1] > .36)*~e)
        else: 
            for q in EYE0: col = mixc(col, pale, sstep(1.45, .95, np.linalg.norm((p-q)/V(.062, .060, .066), axis=1))*.8)
        col[e] = hexc(c['ear'])
        for f, g in zip(ear, groove):
            u, al, th = f.at(p); col = mixc(col, PINK, sstep(.013, .0, g(p))*sstep(.04, .16, al)*e)
        for s in (-1, 1): col = glow(col, p, (s*.11, .395, .30), (.045, .032, .05), amount=.6)
        return col
    m.sdf(main, (-.27, -.005, -.37), (.27, .93, .42), .0062, 3700, per(C, coat), skin)
    puff = un([ell((0, .245, -.345), (.062, .06, .055)), *[ell((.045*cos(a), .248+.043*sin(a), -.365+.01*sin(a*2)), (.032,)*3) for a in np.linspace(0, 2*pi, 7)[:-1]], ell((0, .25, -.40), (.036,)*3)], .012)
    m.sdf(puff, (-.11, .14, -.46), (.11, .36, -.26), .006, 420, flat(C, lambda c: c['pale']), 'tail')
    nose = un([ell((0, .421, .376), (.021, .013, .012)), ell((0, .411, .379), (.010, .012, .009))], .010); m.sdf(nose, (-.04, .38, .34), (.04, .45, .41), .003, 110, flat(C, lambda c: '#d98880'), 'nose', 0)
    for i, s in enumerate((-1, 1)): eye(m, s, EYE[i], ER, gz(s), iris=flat(C, lambda c: c['eye']), lid=flat(C, lambda c: sh(c['base'], .95)), lid_skin=('lidL', 'lidR')[i], pupil=(.62, .62, 1), iris_size=.84, **WIDE_EYED)
    face = lambda p: smin(snout(p), chin(p), .015)
    for s in (-1, 1): stroke(m, [onto(face, s*x, .394-.011*sin(min(1, x/.036)*pi)+.010*(x/.036)**2) for x in np.linspace(0, .040, 9)], .0030, skin='nose')
    stroke(m, [onto(face, 0, y) for y in np.linspace(.408, .394, 3)], .0030, skin='nose')
    bake(m); grow(m, 'head', 1.10, ['head', 'nose', 'earL', 'earR', 'tipL', 'tipR', 'lidL', 'lidR'])

# ------------------------------------------------------------- chicken -------
CHICKEN_COATS = [
    dict(name='white', base='#f7f1e4', neck='#fffaf0', wing='#ece1cd', tip='#d9c9ad', tail='#efe5d3', eye='#c4762a', lay='plain'),
    dict(name='ginger', base='#c9763a', neck='#e6a253', wing='#b0602c', tip='#8a4824', tail='#7a4630', eye='#b5651f', lay='plain'),
    dict(name='speckled', base='#efe7d8', neck='#f8f2e6', wing='#e2d7c5', tip='#5f544e', tail='#6d615a', eye='#c4762a', lay='speckle'),
    dict(name='goldneck', base='#54443f', neck='#dda244', wing='#443733', tip='#2f3f40', tail='#33474a', eye='#c4762a', lay='gold')]
ORANGE, ORANGE_DARK, COMB = '#eb9a3c', '#cf7a28', P.chickenComb

def speckles(p, f, n, r, seed, lo, hi):
    """A scatter of small soft spots lying on the volume f, the same on every build."""
    at = np.random.default_rng(seed).uniform(lo, hi, (n, 3)); d = np.full(len(p), 9.)
    for _ in range(12): at = at-grad(f, at)*f(at)[:, None]*.8
    keep = []
    for q in at:
        if all(np.linalg.norm(q-k) > r*2.1 for k in keep): keep.append(q)
    for i, q in enumerate(keep): d = np.minimum(d, np.linalg.norm((p-q)/V(1, .8, 1), axis=1)/(.75+.5*((i*37) % 10)/10))
    return sstep(r, r*.5, d)

def bird_leg(m, side, hip, ankle, r, coats=None, col=ORANGE, web=False):
    """Shank and foot, in two parts so the toes can trail. side is 'L' or 'R'."""
    x, y, z = ankle; s = 1 if x > 0 else -1
    m.sdf(un([cone(hip, ankle, r*1.15, r), ell(ankle, (r*1.3,)*3)], .012), (x-.06, y-.04, min(z, hip[2])-.05), (x+.06, hip[1]+.04, max(z, hip[2])+.05), .005, 90, col, 'shin'+side, .7)
    if web:
        tips = [(x+s*a, .012, z+b) for a, b in ((-.052, .098), (.004, .118), (.060, .095))]
        pad = inter(un([*[cone((x, .022, z-.004), t, .020, .012) for t in tips], *[cone(V(*tips[0])*q+V(*tips[1])*(1-q)+V(0, -.002, -.012), (x, .014, z+.02), .010, .012) for q in (.25, .5, .75)], *[cone(V(*tips[2])*q+V(*tips[1])*(1-q)+V(0, -.002, -.012), (x, .014, z+.02), .010, .012) for q in (.25, .5, .75)], cone((x, .02, z), (x, .014, z-.035), .013, .008)], .012), above(.001))
        m.sdf(pad, (x-.10, -.005, z-.06), (x+.10, .06, z+.15), .0052, 230, lambda p, n: mixc(np.tile(hexc(col), (len(p), 1)), sh(col, 1.18), sstep(.020, .008, np.min([np.abs((p[:, 0]-x)-(t[0]-x)*(p[:, 2]-z)/(t[2]-z)) for t in tips], axis=0))*.6), 'foot'+side, .6)
    else:
        toes = un([cone((x, .018, z), (x+s*a, .012, z+b), r*.95, r*.62) for a, b in ((-.042, .070), (.004, .088), (.048, .066), (.0, -.055))], .014)
        m.sdf(inter(toes, above(.001)), (x-.08, -.005, z-.08), (x+.08, .05, z+.11), .0048, 150, col, 'foot'+side, .6)

def chicken(m):
    C = CHICKEN_COATS; m.coats = [c['name'] for c in C]
    EYE = [V(s*.074, .583, .182) for s in (-1, 1)]; ER = .0335; gz = lambda s: unit((s*.68, .17, .70))
    m.bones([('body', None, (0, .28, -.01)), ('neck', 'body', (0, .40, .06)), ('head', 'neck', (0, .535, .12)), ('jaw', 'head', (0, .553, .205)), ('wattle', 'head', (0, .540, .198)),
             ('lidL', 'head', EYE[0]), ('lidR', 'head', EYE[1]), ('wingL', 'body', (-.145, .405, .045)), ('wingR', 'body', (.145, .405, .045)), ('tail', 'body', (0, .385, -.155)),
             ('legL', 'body', (-.072, .235, .0)), ('legR', 'body', (.072, .235, .0)), ('shinL', 'legL', (-.074, .150, -.005)), ('shinR', 'legR', (.074, .150, -.005)), ('footL', 'shinL', (-.076, .03, .0)), ('footR', 'shinR', (.076, .03, .0))])
    body = un([ell((0, .315, -.02), (.160, .150, .185)), ell((0, .315, .075), (.148, .150, .125)), ell((0, .36, -.11), (.105, .10, .105))], .07)
    rump = cone((0, .37, -.13), (0, .435, -.205), .085, .040)
    neck = cone((0, .39, .07), (0, .53, .125), .118, .088); head = un([ell((0, .575, .135), (.098, .094, .098)), *both(lambda s: ell((s*.045, .548, .175), (.045, .042, .045)))], .04)
    puffs = [ell((s*.076, .200, .0), (.060, .066, .070)) for s in (-1, 1)]
    # the proud front: three rows of soft feathers, each lapping the one below
    front = []
    for y, z, n, w in ((.232, .172, 4, .058), (.288, .192, 5, .056), (.346, .183, 4, .054), (.398, .158, 3, .050)):
        for i in range(n): x = (i-(n-1)/2)*w; front.append(ell((x, y, z-1.9*x*x), (.035, .043, .026), (.30, x*2.2, 0)))
    front = un(front, .007)
    sockets = [ell(EYE[i]+gz(s)*.021, (.032,)*3) for i, s in enumerate((-1, 1))]
    def main(p):
        d = smin(smin(body(p), rump(p), .07), smin(neck(p), head(p), .05), .09)
        for q in puffs: d = smin(d, q(p), .03)
        d = smin(d, front(p), .012)
        for s in sockets: d = cut(lambda q, d=d: d, s, .018)(p)
        return d
    skin = follow(m, [('body', lambda p: np.minimum(body(p), rump(p))), ('neck', lambda p: neck(p)+.006), ('head', head), ('body', lambda p: front(p)+sstep(.33, .40, p[:, 1])*.02), *[('leg'+k, lambda p, f=f: f(p)-.004+sstep(.20, .26, p[:, 1])*.08) for k, f in zip('LR', puffs)]], .06)
    def coat(c, p, n):
        col = np.tile(hexc(c['base']), (len(p), 1)); up = sstep(.40, .455, p[:, 1]+wob(p, 34)*.018+.12*np.clip(-p[:, 2]-.02, -.1, .05))*(p[:, 2] > -.06)
        if c['lay'] == 'speckle': col = mixc(col, c['tip'], speckles(p, main, 260, .0165, 3, (-.20, .16, -.24), (.20, .50, .24))*.9*(p[:, 1] < .50))
        col = mixc(col, c['neck'], up)
        if c['lay'] == 'gold': col = mixc(col, mix(c['neck'], c['base'], .35), sstep(.004, -.006, front(p))*sstep(.30, .40, p[:, 1])*(1-up))
        elif c['lay'] == 'plain': col = mixc(col, c['neck'], sstep(.012, -.004, front(p))*.75)
        if c['lay'] == 'gold': col = mixc(col, '#c08a3e', .25*sstep(.5, 1, n[:, 1])*(p[:, 1] < .42))
        for s in (-1, 1): col = glow(col, p, (s*.078, .548, .195), (.032, .026, .036), '#e58a72', .75)
        return col
    m.sdf(main, (-.22, .12, -.27), (.22, .70, .27), .0058, 2110, per(C, coat), skin)
    # comb: one soft wave of red over the head
    comb = un([ell((0, .668, .165), (.017, .034, .030)), ell((0, .695, .122), (.018, .043, .032)), ell((0, .675, .078), (.017, .036, .030)), ell((0, .640, .118), (.016, .030, .075))], .012)
    m.sdf(comb, (-.04, .59, .02), (.04, .76, .22), .0052, 220, COMB, 'head', .6)
    m.sdf(un([ell((s*.017, .512, .213), (.0155, .030, .015), (.12, 0, s*.12)) for s in (-1, 1)], .006), (-.05, .46, .17), (.05, .56, .25), .0045, 150, COMB, 'wattle', .5)
    beak = lambda y0, y1, z1, r: cone((0, y0, .205), (0, y1, z1), r, .007)
    up_ = un([beak(.570, .556, .283, .030), ell((0, .575, .222), (.028, .020, .026))], .015); m.sdf(inter(up_, above(.553)), (-.05, .53, .18), (.05, .62, .31), .0045, 130, lambda p, n: mixc(ORANGE, '#f4b860', sstep(.565, .59, p[:, 1])), 'head', .4)
    m.sdf(inter(beak(.553, .550, .262, .022), below(.5535)), (-.05, .51, .18), (.05, .58, .30), .0045, 80, ORANGE_DARK, 'jaw', .4)
    for s in (-1, 1): m.ball((s*.011, .577, .243), (.0035, .0028, .004), '#8a4f1c', 6, 4, skin='head', ao=0)
    for i, s in enumerate((-1, 1)): eye(m, s, EYE[i], ER, gz(s), iris=flat(C, lambda c: c['eye']), lid=flat(C, lambda c: sh(c['neck'], .94)), lid_skin=('lidL', 'lidR')[i], pupil=(.62, .62, 1), **WIDE_EYED)
    # wings: a round shoulder and three feathers folded one over another
    for k, s in zip('LR', (-1, 1)):
        fs = []
        for j, (y0, y1, z1, w) in enumerate(((.375, .395, -.225, .034), (.345, .345, -.205, .036), (.315, .300, -.170, .036))):
            o = .006*(2-j); fs.append(leaf(bez([(s*(.150+o), y0, .03), (s*(.185+o), (y0+y1)/2-.012, -.07), (s*(.125+o), y1, z1)], 6), [w*.9, w*1.1, w*1.05, w*.35], [.017, .017, .014, .008], (s, .12, -.1)))
        sh_ = ell((s*.152, .357, .030), (.026, .070, .075), (0, s*-.12, 0)); wing = un([sh_, un(fs, .003)], .016)
        def paint(c, p, n, fs=fs):
            a = np.stack([f(p) for f in fs]); i = a.argmin(0); al = np.choose(i, [f.at(p)[1] for f in fs]); near = a.min(0) < .006
            col = mixc(np.tile(hexc(c['wing']), (len(p), 1)), c['tip'], sstep(.50, .86, al)*near*(.85 if c['lay'] != 'plain' else .7)); col = mixc(col, sh(c['base'], 1.04 if c['lay'] != 'gold' else 1.12), sstep(.05, .02, np.abs(p[:, 2]-.055))*.6)
            return mixc(col, c['tip'], speckles(p, sh_, 30, .0135, 5, (s*.15, .29, -.05), (s*.2, .43, .1))*.85) if c['lay'] == 'speckle' else col
        m.sdf(wing, (min(s*.08, s*.24), .22, -.27), (max(s*.08, s*.24), .46, .13), .0052, 380, per(C, paint), 'wing'+k, .8)
    # tail: a tall spray, the long feathers behind and three short ones in front
    feathers = []
    for x, y, z, w in ((0, .665, -.335, .040), (-.060, .640, -.335, .038), (.060, .640, -.335, .038), (-.112, .585, -.320, .036), (.112, .585, -.320, .036)):
        feathers.append(leaf(bez([(x*.25, .385, -.165), (x*.7, .47, -.285), (x*.95, y-.07, z-.004), (x, y, z+.045)], 7), [w*.6, w, w*1.12, w*.95, w*.30], [.015, .015, .012, .007], (x*9, .35, -1)))
    short = [leaf(bez([(x*.2, .40, -.145), (x*.8, .475, -.225), (x, y, z)], 6), [w*.7, w, w*.9, w*.3], [.015, .014, .012, .007], (x*8, .5, -1)) for x, y, z, w in ((0, .560, -.232, .034), (-.062, .535, -.235, .032), (.062, .535, -.235, .032))]
    def plume(c, p, n, fs):
        a = np.stack([f(p) for f in fs]); i = a.argmin(0); U = [f.at(p) for f in fs]; al = np.choose(i, [u[1] for u in U]); ac = np.abs(np.choose(i, [u[0] for u in U]))
        return mixc(mixc(np.tile(hexc(c['tail']), (len(p), 1)), c['tip'], sstep(.55, .95, al)*.8), sh(c['tail'], 1.10), sstep(.22, .06, ac)*.6)
    for fs, lo, n in ((feathers, .34, 660), (short, .37, 280)): m.sdf(un(fs, .009), (-.19, lo, -.42), (.19, .74, -.11), .0056, n, per(C, lambda c, p, n, fs=fs: plume(c, p, n, fs)), 'tail', .8)
    for k, s in zip('LR', (-1, 1)): bird_leg(m, k, (s*.074, .185, -.003), (s*.076, .026, .0), .0135)
    bake(m); grow(m, 'head', 1.12, ['head', 'jaw', 'wattle', 'lidL', 'lidR'])

# ------------------------------------------------------------ cockerel -------
# One per farm, and he must never be taken for a hen: taller and upright on
# long yellow legs with spurs, a big jagged comb and long wattles, a golden
# cape over a deep red back, a black breast, and a tail of long dark green
# sickles that arch up and over. Same bones as the hen, so he moves like one.
COCKEREL = dict(cape='#e8a23a', cape_dk='#c9772a', back='#9e3a1f', back_dk='#7a2a17', breast='#2b2622', sickle='#1d3b33', sheen='#3f7a62', band='#244a3e', eye='#d88a2a', leg='#e7b54a')

def cockerel(m):
    C = COCKEREL; m.coats = ['red']
    EYE = [V(s*.078, .758, .186) for s in (-1, 1)]; ER = .0345; gz = lambda s: unit((s*.68, .17, .70))
    m.bones([('body', None, (0, .40, -.01)), ('neck', 'body', (0, .55, .07)), ('head', 'neck', (0, .71, .125)), ('jaw', 'head', (0, .728, .212)), ('wattle', 'head', (0, .712, .205)),
             ('lidL', 'head', EYE[0]), ('lidR', 'head', EYE[1]), ('wingL', 'body', (-.152, .52, .05)), ('wingR', 'body', (.152, .52, .05)), ('tail', 'body', (0, .50, -.17)),
             ('legL', 'body', (-.078, .335, .0)), ('legR', 'body', (.078, .335, .0)), ('shinL', 'legL', (-.080, .19, -.005)), ('shinR', 'legR', (.080, .19, -.005)), ('footL', 'shinL', (-.082, .03, .0)), ('footR', 'shinR', (.082, .03, .0))])
    # Upright: the breast stands proud and high, the back slopes down to the tail.
    body = un([ell((0, .435, .0), (.150, .150, .175), (-.35, 0, 0)), ell((0, .47, .085), (.140, .150, .120)), ell((0, .45, -.11), (.10, .095, .10))], .07)
    neck = cone((0, .50, .07), (0, .70, .13), .128, .090); head = un([ell((0, .75, .14), (.098, .094, .100)), *both(lambda s: ell((s*.046, .722, .18), (.045, .042, .045)))], .04)
    puffs = [ell((s*.080, .305, .0), (.062, .075, .072)) for s in (-1, 1)]
    # the cape: long pointed hackles falling from the head over the shoulders
    cape = un([cone((s*.06*math.sin(a), .70, .10+.03*math.cos(a)), (s*.13*math.sin(a), .47, .02+.09*math.cos(a)), .030, .012) for s in (-1, 1) for a in np.linspace(.15, 2.6, 6)], .02)
    sockets = [ell(EYE[i]+gz(s)*.021, (.033,)*3) for i, s in enumerate((-1, 1))]
    def main(p):
        d = smin(smin(body(p), smin(neck(p), head(p), .05), .09), cape(p), .03)
        for q in puffs: d = smin(d, q(p), .03)
        for s in sockets: d = cut(lambda q, d=d: d, s, .018)(p)
        return d
    skin = follow(m, [('body', body), ('neck', lambda p: np.minimum(neck(p), cape(p)+sstep(.62, .50, p[:, 1])*.05)+.006), ('head', head), *[('leg'+k, lambda p, f=f: f(p)-.004+sstep(.30, .37, p[:, 1])*.08) for k, f in zip('LR', puffs)]], .06)
    def coat(p, n):
        col = np.tile(hexc(C['back']), (len(p), 1)); front = sstep(.02, .10, p[:, 2]-.25*(p[:, 1]-.42))
        col = mixc(col, C['breast'], front*(p[:, 1] < .60)); col = mixc(col, C['back_dk'], sstep(.40, .30, p[:, 1])*(1-front)*.6)
        cap = sstep(.57, .65, p[:, 1]+wob(p, 30)*.02); col = mixc(col, C['cape'], np.maximum(cap, within(cape, p, .006)*.95))
        col = mixc(col, C['cape_dk'], within(cape, p, .006)*sstep(.62, .50, p[:, 1])*.5)
        col = mixc(col, C['breast'], sstep(.36, .32, p[:, 1]))  # dark thighs
        for s in (-1, 1): col = glow(col, p, (s*.080, .722, .2), (.034, .028, .036), '#e0503a', .85)
        return col
    m.sdf(main, (-.23, .22, -.27), (.23, .88, .29), .0058, 2100, coat, skin)
    # comb: big, upright and jagged, five points
    comb = un([ell((0, .845, .185), (.017, .050, .032), (-.35, 0, 0)), ell((0, .895, .145), (.018, .075, .030), (-.15, 0, 0)), ell((0, .905, .098), (.018, .080, .030)), ell((0, .885, .050), (.017, .068, .028), (.2, 0, 0)),
               ell((0, .845, .010), (.016, .050, .030), (.4, 0, 0)), ell((0, .805, .10), (.020, .050, .125))], .012)
    m.sdf(comb, (-.045, .74, -.05), (.045, .99, .24), .005, 360, lambda p, n: mixc(COMB, '#e8584a', sstep(.85, .92, p[:, 1])*.5), 'head', .6)
    m.sdf(un([ell((s*.020, .650, .222), (.019, .065, .018), (.10, 0, s*.12)) for s in (-1, 1)], .006), (-.05, .56, .18), (.05, .73, .26), .0045, 200, COMB, 'wattle', .5)
    beak = lambda y0, y1, z1, r: cone((0, y0, .212), (0, y1, z1), r, .007)
    up_ = un([beak(.745, .728, .292, .031), ell((0, .75, .228), (.029, .021, .027))], .015); m.sdf(inter(up_, above(.726)), (-.05, .70, .19), (.05, .80, .32), .0045, 130, lambda p, n: mixc('#e0a43a', '#f4c870', sstep(.74, .765, p[:, 1])), 'head', .4)
    m.sdf(inter(beak(.726, .723, .27, .022), below(.7265)), (-.05, .68, .19), (.05, .75, .31), .0045, 80, '#c98a2c', 'jaw', .4)
    for i, s in enumerate((-1, 1)): eye(m, s, EYE[i], ER, gz(s), iris=C['eye'], lid=sh(C['cape'], .94), lid_skin=('lidL', 'lidR')[i], pupil=(.62, .62, 1), **WIDE_EYED)
    # wings: red shoulder, a dark green band, chestnut flight feathers
    for k, s in zip('LR', (-1, 1)):
        fs = []
        for j, (y0, y1, z1, w) in enumerate(((.495, .51, -.235, .036), (.465, .46, -.215, .038), (.435, .415, -.18, .038))):
            o = .006*(2-j); fs.append(leaf(bez([(s*(.155+o), y0, .035), (s*(.19+o), (y0+y1)/2-.012, -.07), (s*(.13+o), y1, z1)], 6), [w*.9, w*1.1, w*1.05, w*.35], [.017, .017, .014, .008], (s, .12, -.1)))
        sh_ = ell((s*.158, .475, .035), (.027, .072, .078), (0, s*-.12, 0)); wing = un([sh_, un(fs, .003)], .016)
        def paint(p, n, fs=fs):
            a = np.stack([f(p) for f in fs]); i = a.argmin(0); al = np.choose(i, [f.at(p)[1] for f in fs])
            col = mixc(np.tile(hexc(C['back']), (len(p), 1)), C['band'], sstep(.25, .35, al)*sstep(.60, .50, al)*(a.min(0) < .006))
            return mixc(col, '#b8642c', sstep(.55, .8, al)*(a.min(0) < .006)*.8)
        m.sdf(wing, (min(s*.08, s*.25), .34, -.28), (max(s*.08, s*.25), .58, .14), .0052, 400, paint, 'wing'+k, .8)
    # tail: long dark sickles arching up and over, with short coverts under them
    sickles = []
    # Each sickle rises from the rump, arches over and falls away behind him.
    for x, h, z, w in ((0, .93, -.50, .040), (-.055, .89, -.52, .038), (.055, .89, -.52, .038), (-.10, .82, -.48, .034), (.10, .82, -.48, .034)):
        sickles.append(leaf(bez([(x*.2, .50, -.17), (x*.5, h, -.22), (x*.9, h+.05, z), (x, h-.30, z-.16)], 10), [w*.55, w, w*1.05, w*.9, w*.35], [.014, .014, .011, .006], (x*9, .4, -1)))
    coverts = [leaf(bez([(x*.2, .50, -.16), (x*.8, .60, -.24), (x, .58, -.31)], 6), [w*.7, w, w*.9, w*.3], [.015, .014, .012, .007], (x*8, .5, -1)) for x, w in ((0, .036), (-.06, .034), (.06, .034))]
    def plume(p, n, fs):
        a = np.stack([f(p) for f in fs]); i = a.argmin(0); U = [f.at(p) for f in fs]; ac = np.abs(np.choose(i, [u[0] for u in U])); al = np.choose(i, [u[1] for u in U])
        return mixc(mixc(np.tile(hexc(C['sickle']), (len(p), 1)), C['sheen'], sstep(.5, .05, ac)*sstep(.3, .8, n[:, 1]*.5+.5)*.7), '#141c1a', sstep(.7, 1, al)*.4)
    m.sdf(un(sickles, .008), (-.18, .44, -.76), (.18, 1.02, -.12), .0058, 700, lambda p, n: plume(p, n, sickles), 'tail', .8)
    m.sdf(un(coverts, .008), (-.14, .44, -.38), (.14, .70, -.11), .0056, 260, lambda p, n: plume(p, n, coverts), 'tail', .8)
    for k, s in zip('LR', (-1, 1)):
        bird_leg(m, k, (s*.080, .27, -.003), (s*.082, .026, .0), .0155, col=C['leg'])
        m.sdf(cone((s*.082, .085, -.012), (s*.082, .072, -.05), .011, .003), (s*.082-.03, .04, -.08), (s*.082+.03, .12, .01), .003, 40, C['leg'], 'shin'+k, .5)  # spur
    bake(m); grow(m, 'head', 1.10, ['head', 'jaw', 'wattle', 'lidL', 'lidR'])

# ---------------------------------------------------------------- chick ------
# Ten in the brooder, drawn many times over in one call: a still model, no
# bones. Small, round and fluffy, all the same shape so counting is fair; the
# game varies only the tone of yellow from chick to chick.
def chick(m):
    m.coats = ['yellow']; m.ao_reach = .08
    body = un([ell((0, .068, -.01), (.060, .056, .066)), ell((0, .060, .03), (.052, .05, .05))], .03)
    head = ell((0, .122, .040), (.046, .045, .046))
    fluff = un([ell((0, .163, .035), (.020, .014, .022)), ell((0, .172, .028), (.010, .012, .010)), ell((-.010, .168, .046), (.008, .009, .008)), ell((.010, .168, .046), (.008, .009, .008))], .008)
    tail = cone((0, .075, -.06), (0, .09, -.088), .025, .010)
    wings = [ell((s*.054, .074, -.012), (.012, .026, .036), (.2, s*.15, s*.3)) for s in (-1, 1)]
    sockets = [ell((s*.023, .131, .076), (.011,)*3) for s in (-1, 1)]
    def main(p):
        d = smin(smin(body(p), head(p), .03), tail(p), .02)
        for w in wings: d = smin(d, w(p), .008)
        d = smin(d, fluff(p), .008)
        for s in sockets: d = cut(lambda q, d=d: d, s, .008)(p)
        return d
    def coat(p, n):
        col = np.tile(hexc(P.chickYellow), (len(p), 1))
        col = mixc(col, P.chickDown, sstep(.2, .9, n[:, 1])*.7)
        col = mixc(col, '#fff0b3', sstep(.05, .02, p[:, 1])*(p[:, 2] > 0)*.6)
        for w in wings: col = mixc(col, '#e9b83c', within(w, p, .004)*.6)
        for s in (-1, 1): col = glow(col, p, (s*.030, .112, .074), (.015, .012, .015), '#f0a070', .45)
        return col
    m.sdf(main, (-.085, .0, -.10), (.085, .20, .11), .0032, 640, coat, None, .6)
    m.sdf(un([cone((0, .124, .080), (0, .118, .102), .011, .003), ell((0, .123, .082), (.010, .008, .008))], .005), (-.02, .10, .06), (.02, .14, .11), .002, 40, '#ef9a35', None, .3)
    # Small, so simpler eyes than faces.py's: a dark bead with one light in it.
    for s in (-1, 1):
        m.ball((s*.023, .131, .076), (.0105,)*3, '#2a1d16', 10, 7, ao=0)
        m.ball((s*.026, .136, .085), (.0032,)*3, '#ffffff', 6, 4, ao=0)
    for s in (-1, 1): m.cyl((s*.018, .02, -.005), (s*.019, .0, .0), .005, .005, '#ef9a35', seg=6)

# ---------------------------------------------------------------- duck -------
DUCK_COATS = [
    dict(name='white', base='#f8f4ea', head='#fffcf4', chest='#fffcf4', wing='#ebe4d6', tip='#d8d0c0', band='#f6f1e6', tail='#f1ebde', bill='#f09c34', eye='#5d7f9a'),
    dict(name='mallard', base='#cfc6b8', head='#2f8262', chest='#8f5c3f', wing='#a8998a', tip='#6d5f55', band='#4d7fb5', tail='#4b4442', bill='#ecc244', eye='#8a5a2c'),
    dict(name='buttercup', base='#f5d36c', head='#f9dd80', chest='#fae39a', wing='#eac255', tip='#d6a53c', band='#fbeebd', tail='#eec65a', bill='#ef9136', eye='#8a5a2c'),
    dict(name='blue', base='#a3b4c1', head='#8399aa', chest='#e9ecea', wing='#8ba0b0', tip='#6a8093', band='#f1f3f0', tail='#7d92a3', bill='#e9a04a', eye='#b5701f')]

def duck(m):
    C = DUCK_COATS; m.coats = [c['name'] for c in C]
    EYE = [V(s*.088, .535, .262) for s in (-1, 1)]; ER = .0345; gz = lambda s: unit((s*.68, .17, .70))
    m.bones([('body', None, (0, .22, -.02)), ('neck', 'body', (0, .33, .14)), ('head', 'neck', (0, .465, .19)), ('jaw', 'head', (0, .476, .285)),
             ('lidL', 'head', EYE[0]), ('lidR', 'head', EYE[1]), ('wingL', 'body', (-.150, .345, .075)), ('wingR', 'body', (.150, .345, .075)), ('tail', 'body', (0, .30, -.25)),
             ('legL', 'body', (-.082, .175, .015)), ('legR', 'body', (.082, .175, .015)), ('shinL', 'legL', (-.085, .105, .010)), ('shinR', 'legR', (.085, .105, .010)), ('footL', 'shinL', (-.088, .024, .015)), ('footR', 'shinR', (.088, .024, .015))])
    body = un([ell((0, .245, -.075), (.178, .150, .235)), ell((0, .255, .115), (.162, .155, .140)), ell((0, .28, -.19), (.125, .105, .13))], .09)
    tail = un([cone((0, .295, -.25), (0, .392, -.385), .078, .022), *both(lambda s: cone((s*.045, .295, -.255), (s*.052, .368, -.365), .05, .016))], .025)
    neck = cone((0, .33, .145), (0, .47, .195), .112, .084); head = un([ell((0, .520, .212), (.110, .104, .108)), *both(lambda s: ell((s*.058, .492, .248), (.052, .050, .054)))], .05)
    puffs = [ell((s*.084, .150, .012), (.052, .050, .058)) for s in (-1, 1)]; sockets = [ell(EYE[i]+gz(s)*.021, (.033,)*3) for i, s in enumerate((-1, 1))]
    quiff = tufts([((0, .615, .20), (0, .665, .135), (0, .016, -.004), .020), ((.004, .61, .225), (.012, .668, .185), (0, .012, -.004), .017)], .012)
    def main(p):
        d = smin(smin(smin(body(p), tail(p), .07), smin(neck(p), head(p), .045), .085), quiff(p), .014)
        for q in puffs: d = smin(d, q(p), .03)
        for s in sockets: d = cut(lambda q, d=d: d, s, .018)(p)
        return d
    skin = follow(m, [('body', body), ('neck', lambda p: neck(p)+.006), ('head', lambda p: np.minimum(head(p), quiff(p))), ('tail', lambda p: tail(p)+sstep(-.235, -.28, p[:, 2])*-.02+sstep(-.28, -.22, p[:, 2])*.05), *[('leg'+k, lambda p, f=f: f(p)-.004+sstep(.14, .19, p[:, 1])*.08) for k, f in zip('LR', puffs)]], .06)
    def coat(c, p, n):
        col = np.tile(hexc(c['base']), (len(p), 1)); q = p[:, 1]-.36-.45*(p[:, 2]-.15); ring = c['name'] == 'mallard'
        col = mixc(col, c['chest'], sstep(.075, .135, p[:, 2]+wob(p, 26)*.02-.25*np.clip(p[:, 1]-.28, 0, 1))*sstep(.13, .17, p[:, 1]))
        col = mixc(col, sh(c['chest'] if not ring else '#e9e2d4', 1.02), sstep(-.45, -.85, n[:, 1])*.6*(p[:, 1] < .3))
        col = mixc(col, c['tail'], sstep(-.265, -.315, p[:, 2])); up = p[:, 1]*.94+p[:, 2]*.34+wob(p, 30)*.005; hd = sstep(.432, .446, up)*(p[:, 2] > .0)
        if ring: col = mixc(col, '#fbf7ec', sstep(.388, .400, up)*(p[:, 2] > .0))
        col = mixc(col, c['head'], hd)
        if ring: col = mixc(col, '#4ba27c', hd*sstep(.2, .9, n[:, 1])*.7)
        for s in (-1, 1): col = glow(col, p, (s*.092, .490, .282), (.036, .028, .042), '#e58a72', .35 if ring else .6)
        return col
    m.sdf(main, (-.21, .08, -.43), (.21, .70, .35), .006, 2560, per(C, coat), skin)
    # the bill: wide, flat and bent up at the corners, so it always smiles
    bend = lambda f: lambda p: f(p-np.stack([np.zeros(len(p)), 4.2*np.clip(p[:, 0]**2, 0, .006), np.zeros(len(p))], -1))
    top = bend(un([ell((0, .506, .312), (.052, .036, .046)), ell((0, .489, .372), (.066, .019, .052))], .035)); low = bend(ell((0, .470, .350), (.056, .014, .056)))
    m.sdf(top, (-.09, .45, .25), (.09, .57, .44), .0048, 330, per(C, lambda c, p, n: mixc(np.tile(hexc(c['bill']), (len(p), 1)), sh(c['bill'], 1.25), sstep(.4, 1, n[:, 1])*.7)), 'head', .5)
    m.sdf(low, (-.09, .43, .25), (.09, .53, .43), .0048, 170, flat(C, lambda c: sh(c['bill'], .80)), 'jaw', .5)
    for s in (-1, 1): m.ball((s*.018, .519, .344), (.005, .0035, .007), '#8a4f1c', 8, 5, skin='head', ao=0)
    for i, s in enumerate((-1, 1)): eye(m, s, EYE[i], ER, gz(s), iris=flat(C, lambda c: c['eye']), lid=flat(C, lambda c: sh(c['head'], .93)), lid_skin=('lidL', 'lidR')[i], pupil=(.62, .62, 1), **WIDE_EYED)
    for k, s in zip('LR', (-1, 1)):
        fs = [leaf(bez([(s*(.152+o), y0, .05), (s*(.205+o), (y0+y1)/2-.006, -.10), (s*(.105+o), y1, z1)], 7), [w*.9, w*1.15, w*1.05, w*.35], [.017, .017, .014, .008], (s, .25, -.1)) for y0, y1, z1, w, o in ((.315, .365, -.300, .036, .010), (.285, .315, -.275, .038, .005), (.255, .268, -.225, .038, .0))]
        sh_ = ell((s*.160, .300, .055), (.028, .072, .080), (0, s*-.12, 0)); wing = un([sh_, un(fs, .003)], .016)
        def paint(c, p, n, fs=fs):
            a = np.stack([f(p) for f in fs]); i = a.argmin(0); al = np.choose(i, [f.at(p)[1] for f in fs]); near = a.min(0) < .006
            col = mixc(np.tile(hexc(c['wing']), (len(p), 1)), c['tip'], sstep(.62, .92, al)*near*.85); col = mixc(col, c['band'], sstep(.15, .11, np.abs(al-.60))*near)
            return mixc(col, sh(c['wing'], 1.14), sstep(-.01, .03, p[:, 2])*.7)
        m.sdf(wing, (min(s*.07, s*.26), .18, -.34), (max(s*.07, s*.26), .41, .15), .0055, 400, per(C, paint), 'wing'+k, .8)
    # the thing to love: two curly feathers on top of the tail
    for x, r, tilt in ((.0, .034, .0), (.022, .025, .35)):
        a = np.linspace(-.35, 4.6, 15); c0 = V(x, .418, -.350); m.tube([(x*.5, .345, -.325), *[c0+V(tilt*.02*i/15, r*sin(q)*(1-.045*i)+.012, -r*cos(q)*(1-.045*i)) for i, q in enumerate(a)]], [.015]*5+[.014, .013, .012, .011, .010, .009, .008, .007, .006, .005, .004], flat(C, lambda c: sh(c['tail'], .92)), 7, taper=False, skin='tail', ao=.4)
    for k, s in zip('LR', (-1, 1)): bird_leg(m, k, (s*.084, .135, .010), (s*.088, .022, .015), .0145, col='#ee9636', web=True)
    bake(m); grow(m, 'head', 1.10, ['head', 'jaw', 'lidL', 'lidR'])

# --------------------------------------------------------------- sheep -------
SHEEP_COATS = [
    dict(name='white', base='#f8f3e8', shade='#ddd2c0', face='#5a463c', pale='#7a6256', ear='#4d3b32', sock='#54413a', hoof='#2f2622', mouth='#2a1e19', nose='#3a2b26', eye='#d08a3a'),
    dict(name='cream', base='#f0dfbd', shade='#d6bd92', face='#fbf1df', pale='#fffaf0', ear='#f0dcc0', sock='#f3e4cb', hoof='#5d4a3c', mouth='#7a5547', nose='#c98878', eye='#8a5a2c'),
    dict(name='grey', base='#b9b3ad', shade='#948d87', face='#4a4341', pale='#6d6461', ear='#3f3937', sock='#453e3c', hoof='#2a2523', mouth='#211b1a', nose='#322b29', eye='#d99a45')]

def sheep(m):
    C = SHEEP_COATS; m.coats = [c['name'] for c in C]; L4 = ('FL', 'FR', 'BL', 'BR'); legs = [(-1, .19), (1, .19), (-1, -.27), (1, -.27)]; LX = .150
    EYE = [V(s*.100, .716, .540) for s in (-1, 1)]; ER = .046; gz = lambda s: unit((s*.64, .16, .75))
    m.bones([('body', None, (0, .50, -.04)), ('neck', 'body', (0, .60, .24)), ('head', 'neck', (0, .68, .40)), ('jaw', 'head', (0, .625, .53)),
             ('earL', 'head', (-.105, .755, .43)), ('earR', 'head', (.105, .755, .43)), ('lidL', 'head', EYE[0]), ('lidR', 'head', EYE[1]), ('tail', 'body', (0, .62, -.47))]
            + [('leg'+L4[i], 'body', (s*LX, .34, z)) for i, (s, z) in enumerate(legs)] + [('shin'+L4[i], 'leg'+L4[i], (s*LX, .185, z)) for i, (s, z) in enumerate(legs)])
    # the fleece: round locks packed over a barrel, each one big enough to see from across the farm
    rr = random.Random(11); core = un([ell((0, .515, -.06), (.270, .255, .375)), ell((0, .60, .22), (.18, .19, .16))], .12); locks = []; N = 42
    for i in range(N):
        y = 1-2*(i+.5)/N; a = i*2.39996; r = math.sqrt(1-y*y); q = V(r*cos(a)*.285, y*.258, r*sin(a)*.365)*(1+rr.uniform(-.03, .03)); locks.append((V(0, .520, -.07)+q, rr.uniform(.082, .122)))
    locks += [(V(s*(LX+.012), .325, z), .100) for s, z in legs]   # woolly trousers, so the legs stay short
    ruff = [(V(.150*cos(a), .665+.148*sin(a), .345-.05*sin(a)), .074) for a in np.linspace(0, 2*pi, 10)[:-1]]
    cloud = [ell(c, (r, r, r)) for c, r in locks]; collar = [ell(c, (r, r, r)) for c, r in ruff]
    def fleece(p):
        d = smin(core(p), collar[0](p), .02)
        for f in cloud+collar[1:]: d = smin(d, f(p), .048)
        return d
    at = np.array([c for c, _ in locks+ruff]); rad = np.array([r for _, r in locks+ruff])
    def wool(c, p, n):
        D = np.sort(np.linalg.norm(p[:, None]-at[None], axis=2)-rad, 1); gap = sstep(.030, .002, D[:, 1]-D[:, 0]); k = (np.argmin(np.linalg.norm(p[:, None]-at[None], axis=2)-rad, 1)*7 % 5)/5
        col = mixc(hexc(c['base'])*np.ones((len(p), 1)), c['shade'], gap*.75); return mixc(mixc(col, sh(c['base'], 1.35), sstep(.3, .95, n[:, 1])*(1-gap)*.6), c['shade'], k*.16)
    def fskin(p): w = sstep(.16, .36, p[:, 2]+.35*(p[:, 1]-.6)); W = np.zeros((len(p), len(m.bone))); W[:, 0] = 1-w; W[:, 1] = w; return W
    m.sdf(fleece, (-.44, .10, -.62), (.44, .98, .52), .0125, 2350, per(C, wool), fskin)
    # the face: small, smooth and dark, peeping out of all that
    skull = un([ell((0, .700, .455), (.124, .128, .135)), *both(lambda s: ell((s*.070, .655, .520), (.064, .062, .070)))], .05); muzzle = un([cone((0, .680, .49), (0, .637, .600), .104, .082), ell((0, .630, .622), (.088, .064, .062))], .05)
    jaw = ell((0, .588, .585), (.060, .036, .066))
    ears = [leaf(bez([(s*.085, .768, .43), (s*.185, .800, .425), (s*.262, .745, .440), (s*.285, .665, .465)], 8), [.030, .046, .054, .046, .020], [.024, .020, .017, .012], (s*.15, .25, 1)) for s in (-1, 1)]
    inner = [leaf([V(*q)+V(0, .006, .017) for q in bez([(s*.135, .785, .43), (s*.205, .785, .428), (s*.258, .735, .442), (s*.275, .692, .460)], 6)], [.018, .030, .034, .016], [.012, .012, .010], (s*.15, .25, 1)) for s in (-1, 1)]
    sockets = [ell(EYE[i]+gz(s)*.028, (.044,)*3) for i, s in enumerate((-1, 1))]
    def face(p):
        d = smin(smin(skull(p), muzzle(p), .06), jaw(p), .035)
        for s in sockets: d = cut(lambda q, d=d: d, s, .022)(p)
        for e, g in zip(ears, inner): d = smin(d, cut(e, g, .010)(p), .018)
        return d
    skin = follow(m, [('head', lambda p: np.minimum(skull(p), muzzle(p))), ('jaw', lambda p: jaw(p)+np.maximum(p[:, 1]-.605, 0)*2), ('earL', ears[0]), ('earR', ears[1])], .05)
    def coat(c, p, n):
        col = np.tile(hexc(c['face']), (len(p), 1)); e = np.minimum(ears[0](p), ears[1](p)) < .004; e &= np.abs(p[:, 0]) > .125
        col = mixc(col, c['pale'], sstep(.585, .625, p[:, 2]-.3*(p[:, 1]-.64))*.9)
        for q in EYE: col = mixc(col, c['pale'], sstep(1.5, .95, np.linalg.norm((p-q)/V(.062, .062, .07), axis=1))*.85)
        col[e] = hexc(c['ear']); col = mixc(col, PINK if c['name'] == 'cream' else '#a8776a', sstep(.012, .0, np.minimum(inner[0](p), inner[1](p)))*e*.9)
        for s in (-1, 1): col = glow(col, p, (s*.098, .655, .565), (.045, .036, .05), '#d98878', .5 if c['name'] == 'cream' else .28)
        return col
    m.sdf(face, (-.34, .52, .30), (.34, .88, .74), .0078, 1050, per(C, coat), skin)
    crown = [((-.058, .835, .455), .054), ((.058, .835, .455), .054), ((0, .868, .435), .060), ((-.026, .822, .515), .046), ((.034, .826, .510), .044), ((0, .84, .37), .062), ((-.085, .815, .385), .05), ((.085, .815, .385), .05)]
    m.sdf(un([ell(c, (r, r*.92, r)) for c, r in crown], .016), (-.17, .72, .27), (.17, .96, .60), .0085, 290, per(C, lambda c, p, n: mixc(hexc(c['base'])*np.ones((len(p), 1)), c['shade'], sstep(.2, -.6, n[:, 1])*.6)), 'head')
    m.sdf(un([ell((0, .600, -.515), (.062, .075, .058)), ell((.016, .535, -.540), (.052, .056, .048)), ell((-.006, .482, -.545), (.038, .042, .036))], .014), (-.1, .42, -.62), (.1, .70, -.43), .0085, 150, per(C, lambda c, p, n: mixc(hexc(c['base'])*np.ones((len(p), 1)), c['shade'], sstep(.1, -.7, n[:, 1])*.6)), 'tail')
    for k, (s, z) in enumerate(legs):
        x = s*LX; up = un([cone((x, .37, z), (x, .19, z), .078, .060), cone((x, .19, z), (x, .085, z+.002), .059, .052), ell((x, .078, z+.004), (.060, .036, .062))], .03)
        def lskin(p, k=k): W = np.zeros((len(p), len(m.bone))); w = sstep(.235, .145, p[:, 1]); W[:, m.bone.index('leg'+L4[k])] = 1-w; W[:, m.bone.index('shin'+L4[k])] = w; return W
        m.sdf(up, (x-.1, .035, z-.1), (x+.1, .40, z+.1), .0085, 150, flat(C, lambda c: c['sock']), lskin)
        hoof = cut(inter(cone((x, .058, z), (x, .034, z+.010), .050, .060), above(.002)), ell((x, .02, z+.075), (.009, .07, .045)), .008); m.sdf(hoof, (x-.09, -.01, z-.08), (x+.09, .13, z+.1), .0065, 90, flat(C, lambda c: c['hoof']), 'shin'+L4[k], .6)
    m.sdf(un([ell((0, .658, .680), (.035, .021, .018)), ell((0, .642, .685), (.014, .016, .012))], .014), (-.05, .61, .67), (.05, .69, .73), .0045, 100, flat(C, lambda c: c['nose']), 'head', 0)
    for i, s in enumerate((-1, 1)): eye(m, s, EYE[i], ER, gz(s), iris=flat(C, lambda c: c['eye']), lid=flat(C, lambda c: sh(c['face'], .95)), lid_skin=('lidL', 'lidR')[i], pupil=(.62, .60, .9), **WIDE_EYED)
    snout = lambda p: smin(muzzle(p), jaw(p), .035)
    for s in (-1, 1): stroke(m, [onto(snout, s*x, .612-.010*sin(min(1, x/.045)*pi)+.016*(x/.05)**2) for x in np.linspace(0, .052, 9)], .0040, flat(C, lambda c: c['mouth']))
    stroke(m, [onto(snout, 0, y) for y in np.linspace(.632, .612, 4)], .0036, flat(C, lambda c: c['mouth']))
    bake(m); grow(m, 'head', 1.13, ['head', 'jaw', 'earL', 'earR', 'lidL', 'lidR'])

# -------------------------------------------------------------- donkey -------
DONKEY_COATS = [
    dict(name='grey', base='#a59d98', patch='#867e7a', pale='#f3ebdf', mane='#4f4643', sock='#e4dbd0', hoof='#473d38', eye='#7a4b2c'),
    dict(name='brown', base='#94694a', patch='#775139', pale='#f3e2c8', mane='#46332a', sock='#e6cfb0', hoof='#3a2c24', eye='#8a5426')]

def donkey(m):
    C = DONKEY_COATS; m.coats = [c['name'] for c in C]; L4 = ('FL', 'FR', 'BL', 'BR'); legs = [(-1, .205), (1, .205), (-1, -.29), (1, -.29)]; LX = .150
    EYE = [V(s*.128, 1.005, .475) for s in (-1, 1)]; ER = .052; gz = lambda s: unit((s*.72, .12, .68))
    m.bones([('body', None, (0, .58, -.03)), ('neck', 'body', (0, .68, .22)), ('head', 'neck', (0, .93, .36)), ('jaw', 'head', (0, .865, .52)),
             ('earL', 'head', (-.080, 1.105, .35)), ('earR', 'head', (.080, 1.105, .35)), ('lidL', 'head', EYE[0]), ('lidR', 'head', EYE[1]), ('tail', 'body', (0, .73, -.425))]
            + [('leg'+L4[i], 'body', (s*LX, .46, z)) for i, (s, z) in enumerate(legs)] + [('shin'+L4[i], 'leg'+L4[i], (s*LX, .25, z-(.02 if z < 0 else 0))) for i, (s, z) in enumerate(legs)])
    torso = un([ell((0, .600, -.04), (.290, .232, .34)), ell((0, .630, -.27), (.235, .215, .19)), ell((0, .615, .19), (.215, .225, .18))], .10); neck = cone((0, .67, .21), (0, .92, .365), .168, .128)
    head = un([ell((0, .990, .380), (.160, .155, .160)), cone((0, .965, .43), (0, .895, .615), .135, .096), *both(lambda s: ell((s*.082, .935, .44), (.080, .085, .095)))], .07)
    muzzle = ell((0, .880, .645), (.112, .084, .090)); jaw = ell((0, .822, .605), (.078, .046, .086))
    def leg(s, z):
        x = s*LX
        if z < 0: return un([ell((x, .47, z+.01), (.100, .15, .125)), cone((x, .38, z), (x, .25, z-.022), .078, .056), cone((x, .25, z-.022), (x, .10, z-.002), .055, .050), ell((x, .095, z), (.064, .036, .066))], .05)
        return un([ell((x, .48, z), (.092, .13, .098)), cone((x, .42, z), (x, .25, z+.004), .076, .058), cone((x, .25, z+.004), (x, .10, z), .056, .050), ell((x, .095, z), (.064, .036, .066))], .045)
    lf = [leg(s, z) for s, z in legs]
    path = [bez([(s*.072, 1.085, .36), (s*.110, 1.22, .325), (s*.225, 1.31, .285), (s*.285, 1.385, .325)], 10) for s in (-1, 1)]; WS, HS = [.042, .058, .070, .072, .062, .042, .014], [.032, .028, .025, .022, .018, .010]; FACE = [(s*.12, .0, 1) for s in (-1, 1)]
    ears = [leaf(q, WS, HS, f) for q, f in zip(path, FACE)]; groove = [leaf([a+unit(f)*.025 for a in q[1:-1]], [w*.62 for w in WS[1:-1]], [.019]*4, f) for q, f in zip(path, FACE)]
    sockets = [ell(EYE[i]+gz(s)*.031, (.050,)*3) for i, s in enumerate((-1, 1))]; trunk = un([torso, neck], .14)
    def main(p):
        d = smin(smin(smin(trunk(p), head(p), .08), muzzle(p), .05), jaw(p), .045)
        for l in lf: d = smin(d, l(p), .06)
        for s in sockets: d = cut(lambda q, d=d: d, s, .026)(p)
        for e, g in zip(ears, groove): d = smin(d, cut(e, g, .014)(p), .022)
        return d
    up = lambda f: lambda p: f(p)+sstep(.285, .215, p[:, 1])*.12; low = lambda f: lambda p: f(p)+sstep(.215, .285, p[:, 1])*.12
    skin = follow(m, [('body', torso), ('neck', lambda p: neck(p)+.012), ('head', lambda p: np.minimum(head(p), muzzle(p))), ('jaw', lambda p: jaw(p)+.004+np.maximum(p[:, 1]-.840, 0)*2), ('earL', ears[0]), ('earR', ears[1]), *[('leg'+k, up(f)) for k, f in zip(L4, lf)], *[('shin'+k, low(f)) for k, f in zip(L4, lf)]], .085)
    def coat(c, p, n):
        ax = np.abs(p[:, 0]); col = np.tile(hexc(c['base']), (len(p), 1)); pale = c['pale']; hd = p[:, 1]+.55*p[:, 2] > 1.06; e = (np.minimum(ears[0](p), ears[1](p)) < .006) & (p[:, 1] > 1.10)
        col = mixc(col, c['patch'], sstep(.35, .95, n[:, 1])*(~hd)*.55); col = mixc(col, pale, sstep(-.45, -.85, n[:, 1])*(p[:, 1] > .30)*(p[:, 1] < .62)*.85)
        # the stripe down the back, with the little cross over the shoulders that every donkey wears
        line = np.maximum(sstep(.058, .036, ax)*sstep(.68, .74, p[:, 1]), sstep(.078, .030, np.abs(p[:, 2]-.145+.12*np.clip(.82-p[:, 1], 0, 1)))*sstep(.56, .64, p[:, 1])); col = mixc(col, c['mane'], line*(p[:, 2] < .24)*.8)
        col = mixc(col, pale, sstep(.585, .625, p[:, 2]-.22*(p[:, 1]-.90)+wob(p, 22)*.02)*hd)
        for q in EYE: col = mixc(col, pale, sstep(1.5, .98, np.linalg.norm((p-q)/V(.072, .070, .078), axis=1))*.92)
        col = mixc(col, c['sock'], sstep(.215, .175, p[:, 1]+wob(p, 30)*.015)); col[e] = mixc(np.tile(hexc(c['base']), (len(p), 1)), c['mane'], sstep(1.30, 1.38, p[:, 1])*.85)[e]
        col = mixc(col, mix(PINK, pale, .35), sstep(.013, .0, np.minimum(groove[0](p), groove[1](p)))*e*sstep(1.40, 1.32, p[:, 1]))
        for s in (-1, 1): col = glow(col, p, (s*.128, .915, .505), (.055, .04, .055), '#dd9483', .45)
        return col
    m.sdf(main, (-.36, .04, -.50), (.36, 1.46, .78), .0105, 3300, per(C, coat), skin)
    # the mane: a stiff brush from between the ears to the shoulders, and a fringe that has got away
    spine = bez([(0, 1.145, .300), (0, 1.11, .18), (0, .97, .115), (0, .86, .045)], 8); brush = []
    for i, q in enumerate(spine): d = unit(V(0, .9-.10*i, -.55-.02*i)); brush.append(cone(q-d*.06, q+d*(.052-.0035*i), .040, .020))
    m.sdf(un(brush, .010), (-.07, .74, -.07), (.07, 1.26, .38), .0085, 420, flat(C, lambda c: c['mane']), lambda p: np.stack([np.where(i == m.bone.index('neck'), sstep(1.06, 1.0, p[:, 1]), np.where(i == m.bone.index('head'), 1-sstep(1.06, 1.0, p[:, 1]), 0)) for i in range(len(m.bone))], 1))
    m.sdf(tufts([((0, 1.140, .33), (.016, 1.055, .545), (0, .050, .022), .046), ((-.042, 1.135, .34), (-.070, 1.075, .510), (-.010, .036, .02), .036), ((.042, 1.135, .34), (.085, 1.080, .500), (.012, .036, .02), .036)], .018), (-.15, .98, .24), (.15, 1.24, .60), .0075, 280, flat(C, lambda c: c['mane']), 'head')
    m.sdf(un([chain(bez([(0, .735, -.415), (0, .75, -.50), (0, .60, -.515), (0, .50, -.505)], 7), [.036, .030, .026, .024, .022, .022, .022]), ell((0, .440, -.505), (.044, .085, .044)), cone((0, .41, -.505), (.006, .325, -.50), .034, .006)], .014), (-.08, .30, -.60), (.08, .80, -.38), .0085, 230, per(C, lambda c, p, n: mixc(hexc(c['base'])*np.ones((len(p), 1)), c['mane'], sstep(.535, .505, p[:, 1]))), 'tail')
    for k, (s, z) in enumerate(legs):
        x = s*LX; hoof = cut(inter(cone((x, .066, z), (x, .036, z+.012), .054, .065), above(.002)), ell((x, .02, z+.082), (.009, .07, .045)), .008); m.sdf(hoof, (x-.1, -.01, z-.09), (x+.1, .14, z+.11), .007, 100, flat(C, lambda c: c['hoof']), 'shin'+L4[k], .6)
    face = lambda p: smin(smin(head(p), muzzle(p), .05), jaw(p), .045)
    for s in (-1, 1):
        a = onto(face, s*.042, .912); m.ball(a+V(0, 0, -.001), (.014, .010, .007), '#6d4a40', 10, 6, (0, s*.35, s*.35), 'head', 0)
    for i, s in enumerate((-1, 1)): eye(m, s, EYE[i], ER, gz(s), iris=flat(C, lambda c: c['eye']), lid=flat(C, lambda c: sh(c['base'], .95)), lid_skin=('lidL', 'lidR')[i], pupil=(.64, .62, .95), iris_size=.84, lift=math.radians(64), wide=1.15, tilt=.34)
    stroke(m, [onto(face, x, .846+4.2*x*x+30*x**4) for x in np.linspace(-.088, .088, 21)], .0052)
    bake(m); grow(m, 'head', 1.07, ['head', 'jaw', 'earL', 'earR', 'lidL', 'lidR'])

# ---------------------------------------------------------- guinea pig -------
GUINEA_COATS = [
    dict(name='brown', base='#93694a', patch='#f7f0e4', third='#93694a', pale='#f7f0e4', eye='#4a2f20', lay='saddle'),
    dict(name='straw', base='#e8bd70', patch='#9a6a43', third='#fdf4e0', pale='#fdf4e0', eye='#5d3a22', lay='tri'),
    dict(name='grey', base='#a8a19b', patch='#f7f2ea', third='#a8a19b', pale='#f7f2ea', eye='#4a3a34', lay='saddle'),
    dict(name='cream', base='#f2e2c2', patch='#b27a4a', third='#f2e2c2', pale='#fffaee', eye='#6b4226', lay='tri'),
    dict(name='dark', base='#5c4536', patch='#f3e6cf', third='#c48747', pale='#f3e6cf', eye='#3a2418', lay='saddle'),
    dict(name='white', base='#f9f5ed', patch='#8f6a4c', third='#dda65c', pale='#fffdf7', eye='#5d3a22', lay='tri')]

def guinea_pig(m):
    C = GUINEA_COATS; m.coats = [c['name'] for c in C]; L4 = ('FL', 'FR', 'BL', 'BR'); legs = [(-1, .135), (1, .135), (-1, -.165), (1, -.165)]
    EYE = [V(s*.098, .178, .212) for s in (-1, 1)]; ER = .0285; gz = lambda s: unit((s*.74, .17, .65))
    m.bones([('body', None, (0, .13, .0)), ('rump', 'body', (0, .14, -.09)), ('head', 'body', (0, .145, .115)), ('nose', 'head', (0, .135, .245)), ('earL', 'head', (-.078, .222, .155)), ('earR', 'head', (.078, .222, .155)),
             ('lidL', 'head', EYE[0]), ('lidR', 'head', EYE[1])] + [('leg'+L4[i], 'rump' if z < 0 else 'body', (s*.088, .065, z)) for i, (s, z) in enumerate(legs)])
    front = un([ell((0, .148, .03), (.150, .122, .155)), ell((0, .135, .09), (.130, .110, .11))], .06); back = un([ell((0, .150, -.12), (.168, .132, .165)), ell((0, .125, -.16), (.150, .105, .130))], .06)
    head = un([ell((0, .158, .175), (.118, .100, .105)), *both(lambda s: ell((s*.062, .122, .205), (.062, .056, .068)))], .05); snout = un([ell((0, .138, .262), (.060, .046, .042)), *both(lambda s: ell((s*.024, .116, .272), (.034, .028, .028)))], .03)
    ears = [leaf(bez([(s*.066, .224, .160), (s*.112, .262, .150), (s*.152, .240, .158), (s*.160, .205, .172)], 7), [.026, .038, .042, .034, .014], [.013, .011, .009, .007], (s*.25, .1, 1)) for s in (-1, 1)]
    inner = [leaf([V(*q)+V(s*.002, .001, .009) for q in bez([(s*.094, .240, .156), (s*.120, .246, .153), (s*.146, .232, .160), (s*.153, .214, .170)], 5)], [.016, .025, .026, .012], [.006, .006, .005], (s*.25, .1, 1)) for s in (-1, 1)]
    sockets = [ell(EYE[i]+gz(s)*.018, (.028,)*3) for i, s in enumerate((-1, 1))]; feet = [ell((s*.088, .022, z+.022), (.028, .022, .042)) for s, z in legs]
    # rosettes: hair whirling out from a crown, one each side of the rump and one on the back, plus a skirt and a quiff
    hull = un([front, back], .08); hair = []; hair_b = []; skirt = []
    def rosette(c, out, n, r, size, to, turn=.5):
        c = V(*c); g = unit(out)
        for _ in range(20): c = c-g*hull(c[None])[0]*.8
        rt = unit(np.cross(V(.1, .2, 1), g)); u = np.cross(g, rt)
        for i in range(n): a = 2*pi*i/n; d = rt*cos(a)+u*sin(a); e = rt*cos(a+turn)+u*sin(a+turn); to.append((c+d*r*.18-g*.004, c+e*r-g*r*.16, g*.014, size))
    rosette((.10, .25, -.15), (.62, .75, -.15), 8, .078, .026, hair_b); rosette((-.11, .24, -.17), (-.66, .70, -.2), 8, .074, .025, hair_b); rosette((.0, .27, .0), (-.12, 1, .05), 7, .066, .023, hair)
    for a in np.linspace(-1.25, 1.25, 6): skirt.append(((sin(a)*.126, .125, -.15-cos(a)*.092), (sin(a)*.144, .050, -.162-cos(a)*.130), (0, .006, -.012), .046))
    for s in (-1, 1):
        skirt.append(((s*.140, .125, -.09), (s*.152, .050, -.110), (s*.010, .0, 0), .042)); hair.append(((s*.130, .11, .0), (s*.148, .045, -.025), (s*.012, 0, 0), .032)); hair.append(((s*.088, .115, .135), (s*.135, .070, .085), (s*.012, 0, 0), .028))
    quiff = locks_of([((0, .245, .145), (.012, .250, .250), (0, .026, .008), .027), ((-.026, .242, .145), (-.046, .256, .240), (-.004, .018, .006), .020), ((.028, .242, .145), (.056, .258, .232), (.006, .018, .006), .020), ((0, .25, .13), (-.012, .292, .060), (0, .012, 0), .022)], .016)
    hf, hb = locks_of(hair, .010), un([locks_of(hair_b, .010), locks_of(skirt, .030)], .012)
    def main(p):
        d = smin(smin(smin(front(p), back(p), .09), head(p), .075), snout(p), .03)
        for f in feet: d = smin(d, f(p), .012)
        d = smin(smin(d, hf(p), .016), hb(p), .016)
        for s in sockets: d = cut(lambda q, d=d: d, s, .015)(p)
        for e, g in zip(ears, inner): d = smin(d, cut(e, g, .006)(p), .012)
        return smin(d, quiff(p), .014)
    skin = follow(m, [('body', lambda p: np.minimum(front(p), hf(p))), ('rump', lambda p: np.minimum(back(p), hb(p))), ('head', lambda p: np.minimum(head(p), quiff(p))), ('nose', lambda p: snout(p)-.003), ('earL', ears[0]), ('earR', ears[1]), *[('leg'+k, lambda p, f=f: f(p)-.004) for k, f in zip(L4, feet)]], .045)
    def coat(c, p, n):
        ax = np.abs(p[:, 0]); z = p[:, 2]+wob(p, 34)*.016; col = np.tile(hexc(c['base']), (len(p), 1)); e = (np.minimum(ears[0](p), ears[1](p)) < .003) & (ax > .096)
        if c['lay'] == 'saddle':   # a pale band round the middle and a blaze down the nose
            col = mixc(col, c['third'], sstep(-.075, -.105, z)); col = mixc(col, c['patch'], sstep(.070, .052, np.abs(z+.025)))
            col = mixc(col, c['pale'], sstep(.036, .020, ax-.45*np.clip(.18-p[:, 1], 0, .1))*sstep(.17, .20, p[:, 2]))
        else:                       # a patch over one eye, another over the rump
            col = mixc(col, c['patch'], sstep(-.10, -.135, z-.25*p[:, 0])); col = mixc(col, c['third'], sstep(.055, .035, np.abs(z+.045-.25*p[:, 0]))*(p[:, 0] > -.03)*sstep(-.03, .02, p[:, 0]))
            col = mixc(col, c['patch'], sstep(1.12, .92, np.linalg.norm((p-V(.112, .180, .185))/V(.092, .100, .092), axis=1)))
            col = mixc(col, c['pale'], sstep(.030, .016, ax-.45*np.clip(.18-p[:, 1], 0, .1))*sstep(.17, .20, p[:, 2])*.9)
        col = mixc(col, c['pale'], sstep(.012, .0, snout(p))); col = mixc(col, '#e9aa9b', sstep(.006, -.001, np.minimum.reduce([f(p) for f in feet]))*(p[:, 1] < .045))
        fur = np.minimum(hf(p), hb(p)); col = mixc(mixc(col, sh(c['base'], .80), sstep(.014, .004, fur)*sstep(.001, .006, fur)*.25), '#fffaf0', sstep(.001, -.005, fur)*sstep(.1, .8, n[:, 1])*.22)
        col[e] = hexc(sh(c['base'], .90) if c['lay'] == 'saddle' else c['patch']); col = mixc(col, PINK, sstep(.007, .0, np.minimum(inner[0](p), inner[1](p)))*e)
        for s in (-1, 1): col = glow(col, p, (s*.092, .128, .238), (.034, .026, .036), '#e58a78', .6)
        return col
    m.sdf(main, (-.24, -.004, -.36), (.24, .34, .33), .0058, 3800, per(C, coat), skin)
    m.sdf(un([ell((0, .151, .300), (.0165, .011, .010)), ell((0, .143, .303), (.008, .010, .008))], .008), (-.03, .12, .27), (.03, .17, .33), .0028, 100, '#e08f88', 'nose', 0)
    for i, s in enumerate((-1, 1)): eye(m, s, EYE[i], ER, gz(s), iris=flat(C, lambda c: c['eye']), lid=flat(C, lambda c: sh(c['patch'] if c['lay'] == 'tri' and i == 1 else c['base'], .94)), lid_skin=('lidL', 'lidR')[i], pupil=(.68, .68, 1), iris_size=.86, big=.26, **WIDE_EYED)
    for s in (-1, 1): stroke(m, [onto(snout, s*x, .125-.008*sin(min(1, x/.026)*pi)+.008*(x/.03)**2) for x in np.linspace(0, .030, 8)], .0024, skin='nose')
    stroke(m, [onto(snout, 0, y) for y in np.linspace(.138, .125, 3)], .0024, skin='nose')
    bake(m); grow(m, 'head', 1.08, ['head', 'nose', 'earL', 'earR', 'lidL', 'lidR'])

MODELS = {'goat': goat, 'rabbit': rabbit, 'chicken': chicken, 'cockerel': cockerel, 'chick': chick, 'duck': duck, 'sheep': sheep, 'donkey': donkey, 'guinea-pig': guinea_pig}
if __name__ == '__main__': build(MODELS)

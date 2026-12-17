"""
The brooder (progression slice 2): a small pen beside the hen house where ten
chicks are raised under a heat lamp. See ART.md for the look.

Its one thing to love is the lamp: a red shade on a wooden stand, hanging low
over a bed of straw, with a warm bulb the chicks huddle under. The feeder is a
real chick feeder, a galvanised trough with a lid of exactly ten feeding holes
in two rows of five, so it shows the bond to ten at a glance. The hen's hatch
is the gap in the hen-house fence that only the mother hen uses: raised off
the ground, with a cleated ramp each side.
"""
from kit import *
from buildings import slab, spar, decal, straw_wisps, pole, four, fslab, FOUR, HONEY, IRON, DARK, X, Y, Z

METAL, METAL_DK = P.scoopMetal, P.scoopMetalDark
RED_PLASTIC = mix(P.barnRed, P.heatLamp, .5)
JAR = mix(P.waterLight, P.enamel, .55)
# The feeder's ten holes, in the feeder's own frame: two rows of five along x.
HOLES = [(x, z) for z in (-.052, .052) for x in (-.24, -.12, 0, .12, .24)]
FEEDER_TOP = .105

def brooderPost(m):
    """A short square post for the brooder's low wall, with a rounded cap."""
    m.coats = FOUR; fslab(m, (0, .23, 0), (.085, .46, .085), four(P.woodDark, .12, dirt=.3), .018, taper=.95, caps=False)
    fslab(m, (0, .47, 0), (.11, .04, .11), four(P.woodDark, .12, top=.6), .016, axis=1)

def brooderBoard(m):
    """One metre of wall board along x, 0.2 tall: the game stretches it from post to post."""
    m.ground = False; m.coats = FOUR; fslab(m, (.5, 0, 0), (1, .19, .035), four(HONEY, .08, top=.3), .012, long=2, axis=0, wobble=.004, caps=False)

def heatLamp(m):
    """A red shade on a curved metal lamp stand, low over the straw. The bulb is where the warmth comes from.
    The stand curves over like a reading lamp's neck: a plain arm and a hanging chain read as a gibbet."""
    m.ao_reach = .2
    for a in (0, pi/2): spar(m, (-.2*cos(a), .025, -.2*sin(a)), (.2*cos(a), .025, .2*sin(a)), .06, .045, IRON, r=.012)
    # up, then a smooth bend over to the top of the shade
    neck = [(0, .02, 0), (0, .45, 0), (0, .78, 0)]
    neck += [(.29 - .29*cos(t), .78 + .2*sin(t), 0) for t in np.linspace(.15, pi/2, m.n(7, 4))]
    neck += [(.29 + .29*sin(t), .98 - .12*(1 - cos(t)), 0) for t in np.linspace(.15, pi/2, m.n(7, 4))]
    neck += [(.58, .84, 0)]
    m.tube(neck, .018, IRON, sides=m.n(8, 5), taper=False, caps=True)
    # the shade: a deep red dome, open underneath, with a rolled rim
    prof = [(.025, .84), (.05, .835), (.09, .80), (.13, .74), (.155, .68), (.165, .655)]
    m.lathe(prof, lambda p, n: mixc(P.heatLamp, sh(P.heatLamp, 1.18), sstep(.2, .9, n[:, 1])*.6), c=(.58, 0, 0), seg=m.n(20, 10), close=False)
    m.tube([(.58+.165*cos(t), .652, .165*sin(t)) for t in np.linspace(0, 2*pi, m.n(21, 11))], .012, sh(P.heatLamp, .85), sides=6, taper=False, caps=False)
    m.lathe([(.0, .83), (.05, .83), (.05, .77), (.0, .77)], DARK, c=(.58, 0, 0), seg=m.n(12, 6))   # the inside, shadowed
    m.ball((.58, .70, 0), (.075, .085, .075), lambda p, n: mixc(P.lampGlow, '#fff6dc', sstep(.0, -.8, n[:, 1])*.8), m.n(16, 8), m.n(10, 6), ao=0)
    m.extra['bulb'] = [.58, .66, 0]

def chickFeeder(m):
    """A galvanised chick feeder: a long trough with a lid of ten round feeding holes, two rows of five."""
    m.ao_reach = .12; L, W, H = .36, .095, FEEDER_TOP
    holes = [cone((x, H-.05, z), (x, H+.05, z), .030, .030) for x, z in HOLES]
    body = cut(rbox((0, H/2, 0), (L, H/2, W), .025), un(holes, .004), .006)
    rim = lambda p, n: mixc(mixc(np.tile(hexc(METAL), (len(p), 1)), sh(METAL, 1.12), sstep(.3, .9, n[:, 1])*.7), METAL_DK, sstep(.03, .0, p[:, 1])*.5)
    m.sdf(body, (-L-.03, -.01, -W-.03), (L+.03, H+.03, W+.03), .006, 1600, rim)
    for x, z in HOLES: decal(m, [(.028*cos(t), .028*sin(t)) for t in np.linspace(0, 2*pi, m.n(12, 6), endpoint=False)], (x, H-.035, z), Y, DARK, up=Z, ao=0)
    for sx in (-1, 1): slab(m, (sx*(L+.012), .06, 0), (.02, .12, 2*W+.03), METAL_DK, .008, var=0, pale=0)
    m.extra['holes'] = [[x, FEEDER_TOP, z] for x, z in HOLES]

def chickFeed(m):
    """Crumbs heaped in each of the ten holes: shown once the chicks are fed."""
    m.ground = False; m.ao_reach = .05
    for x, z in HOLES:
        m.sdf(lambda p, x=x, z=z: ell((x, FEEDER_TOP-.016, z), (.026, .022, .026))(p)+wob(p, 140)*.003, (x-.04, FEEDER_TOP-.05, z-.04), (x+.04, FEEDER_TOP+.02, z+.04), .004, 60,
              lambda p, n: mixc(P.grain, P.grainDark, sstep(.2, -.6, wob(p, 160, 2))), None, .3)

def chickDrinker(m):
    """A drinker: a pale jar upside down on a red dish, the water standing in the dish round it."""
    m.ao_reach = .12
    m.lathe([(0, 0), (.13, 0), (.135, .02), (.13, .045), (.11, .045), (.105, .012), (0, .012)], RED_PLASTIC, seg=m.n(22, 10))
    m.lathe([(.105, .03), (.07, .03)], P.water, seg=m.n(22, 10), close=False)
    m.lathe([(0, .02), (.07, .02), (.075, .05), (.078, .16), (.07, .20), (.05, .225), (.0, .232)], lambda p, n: mixc(JAR, '#ffffff', sstep(.4, .9, n[:, 0]*.6+n[:, 1]*.5)*.6), seg=m.n(18, 8))
    m.lathe([(0, .02), (.072, .02), (.074, .085), (0, .085)], mix(P.water, JAR, .3), seg=m.n(18, 8))

def henHatch(m):
    """The mother hen's way through: a little framed hatch in the fence, raised, with a cleated ramp each side."""
    m.ao_reach = .2; SILL, TOP, HW = .26, .66, .18
    for s in (-1, 1): slab(m, (s*(HW+.03), TOP/2+.04, 0), (.06, TOP+.08, .07), PAINTED_WOOD, .014, caps=False)
    slab(m, (0, TOP+.05, 0), (2*HW+.14, .06, .08), PAINTED_WOOD, .014, axis=0)
    slab(m, (0, SILL-.02, 0), (2*HW+.06, .04, .10), P.woodDark, .01, axis=0)
    slab(m, (0, TOP+.16, .045), (2*HW, .16, .02), P.woodLight, .008, axis=0)   # the slide-up door, held open
    for s in (-1, 1):
        a, b = V(0, SILL, s*.05), V(0, .02, s*.56); spar(m, a, b, 2*HW-.02, .03, P.woodLight, r=.008)
        for i in range(m.n(4, 2)):
            q = a+(b-a)*(i+.6)/m.n(4, 2)+V(0, .02, 0); slab(m, q, (2*HW-.06, .018, .025), P.woodDark, .006, axis=0)
def unit_(v): return v/np.linalg.norm(v)
PAINTED_WOOD = mix(P.chickenWhite, P.enamel, .5)

def brooderStraw(m):
    """The brooder floor: a deep bed of straw, heaped a little higher under the lamp."""
    m.ao_reach = .1; HX, HZ = 2.3, 2.1
    bed = lambda p: rbox((0, -.02, 0), (HX, .045, HZ), .04)(p)-.03*np.exp(-((p[:, 0]+.5)**2+(p[:, 2]+.4)**2)/.5)+wob(p, 13)*.012
    m.sdf(bed, (-HX-.06, -.08, -HZ-.06), (HX+.06, .09, HZ+.06), .035, m.n(1800, 600), lambda p, n: mixc(mixc(P.strawDark, P.straw, sstep(-.5, .6, wob(p, 37, 1)+p[:, 1]*6)), mix(P.straw, '#ffffff', .4), .35*sstep(.6, .95, n[:, 1])), None, .4)
    straw_wisps(m, [((0, .04, 0), (HX-.2, .01, HZ-.2))], 40, .14, .006, 3)

MODELS = {f.__name__: f for f in (brooderPost, brooderBoard, heatLamp, chickFeeder, chickFeed, chickDrinker, henHatch, brooderStraw)}
if __name__ == '__main__': build(MODELS)

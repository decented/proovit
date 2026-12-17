"""Eyes, lids and smiles: shared by the animals, so every face belongs to the same farm."""
from kit import *

LID = math.radians(50)
def oval(a, b, n=18, e=1.0): return [(a*math.copysign(abs(cos(t))**e, cos(t)), b*math.copysign(abs(sin(t))**e, sin(t))) for t in np.linspace(0, 2*pi, n, endpoint=False)]
def unit(v): v = V(*v); return v/np.linalg.norm(v)
def frame(g): rt = np.cross(V(0, 1, 0), g); rt /= np.linalg.norm(rt); return rt, np.cross(g, rt)

def _cap(m, c, g, r, outline, col, skin, du=0, dv=0):
    """A flat shape laid on the eyeball."""
    rt, up = frame(g); K = m.n(4, 2) if max(a for a, b in outline) > .3 else 1; k = len(outline)
    pts = [(du, dv)]+[(du+a*i/K, dv+b*i/K) for i in range(1, K+1) for a, b in outline]
    n = np.array([g*math.sqrt(max(0, 1-a*a-b*b))+rt*a+up*b for a, b in pts]); T = [(0, 1+i, 1+(i+1) % k) for i in range(k)]
    for q in range(K-1):
        for i in range(k): j = (i+1) % k; a, b = 1+q*k+i, 1+q*k+j; T += [(a, a+k, b), (b, a+k, b+k)]
    m.raw(c+n*r, n, T, col, skin, 0)

def eye(m, side, c, r, gaze, iris='#b9792f', pupil=(.60, .50, .8), skin='head', lid=None, lid_skin=None, iris_size=.80, ball='#2a1d16', lash='#3a261d', big=.22, lift=LID, wide=1.25, tilt=0):
    """
    One storybook eye: dark ball, coloured iris, big pupil, two lights, and a lid that blinks.
    side is -1 or 1; gaze the direction it looks; pupil (half width, half height, squareness: 1 = round).
    lid: the lid's paint (None for no lid). The lid needs its own bone at the eye's centre, listed in
    m.extra['lids'] as [bone, axis]; turning it by `blink * 1.5` about that axis shuts the eye (or by the third number, if given).
    lift: how far up the open lid rests (more = wider awake); wide: how far round the lash runs;
    tilt: raises the lid's inner end, which turns a stern brow into a sweet one.
    """
    c = V(*c); g = unit(gaze); rt, up = frame(g)
    m.ball(c, r*.985, ball, nu=18, nv=12, skin=skin, ao=0)
    if iris: _cap(m, c, g, r*1.012, oval(iris_size, iris_size, m.n(22, 10)), iris, skin)
    _cap(m, c, g, r*1.03, oval(pupil[0], pupil[1], m.n(22, 10), pupil[2]), '#1d1410', skin)
    _cap(m, c, g, r*1.05, oval(big, big*1.08, m.n(12, 6)), '#ffffff', skin, -.24, .34)
    if m.q == 1: _cap(m, c, g, r*1.05, oval(big*.42, big*.42, 8), '#fff3dd', skin, .27, -.30)
    if lid is not None:
        if tilt: rt, up = rt*cos(tilt)-up*sin(tilt)*side, up*cos(tilt)+rt*sin(tilt)*side
        k = -g*sin(lift)+up*cos(lift); s = r/.055
        m.sdf(lambda p: np.maximum(np.abs(np.linalg.norm(p-c, axis=-1)-(r+.0065*s))-.0038*s, -((p-c)@k)), c-r*1.4, c+r*1.4, .0035*s, 130, lid, lid_skin, 0)
        ed = g*cos(lift)+up*sin(lift); m.tube([c+(r+.009*s)*(ed*cos(f)+rt*sin(f)) for f in np.linspace(-wide, wide, 13)], .0062*s, lash, skin=lid_skin, ao=0)
        m.extra.setdefault('lids', []).append([lid_skin, [float(x) for x in rt]]+([1.5+lift-LID] if lift != LID else []))

def onto(f, x, y, z0=.9, axis=2, sign=1):
    """Slide a point along an axis until it rests on the volume f."""
    q = V(x, y, z0)[None]
    for _ in range(80):
        d = f(q); q = q-V(*(sign*(np.arange(3) == axis)))*d[:, None]*.8
        if abs(d[0]) < 1e-4: break
    return q[0]
def stroke(m, pts, r=.005, col='#5a3a2e', skin='head'):
    """A painted line: a smile, a nostril, a whisker dot."""
    m.tube(pts, r, col, skin=skin, ao=0, caps=False)

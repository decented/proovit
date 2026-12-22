"""Wildwood's inquisitive red fox, sculpted and painted with the farm's kit."""
from kit import *
from faces import *
from animals import leaf, follow, part

RUSSET = '#d68040'
CREAM = '#f9e9d0'
UMBER = '#ac5630'
SOCK = '#443534'
INNER = '#c98e7d'


def fox(m):
    m.ao_reach = .25
    eyes = [V(s*.145, .728, .518) for s in (-1, 1)]
    gaze = lambda s: unit((s*.68, .12, .73))
    legs = [('FL', -1, True), ('FR', 1, True), ('BL', -1, False), ('BR', 1, False)]
    joints = {}
    for name, s, front in legs:
        if front:
            joints[name] = [(s*.137, .398, .213), (s*.138, .193, .195), (s*.138, .068, .234)]
        else:
            joints[name] = [(s*.155, .398, -.274), (s*.155, .216, -.174), (s*.155, .068, -.259)]
    spec = [('body', None, (0, .405, -.035)), ('neck', 'body', (0, .492, .208)),
            ('head', 'neck', (0, .627, .344)), ('earL', 'head', (-.133, .785, .343)),
            ('earR', 'head', (.133, .785, .343)), ('lidL', 'head', eyes[0]), ('lidR', 'head', eyes[1]),
            ('tail', 'body', (0, .436, -.366)), ('tailTip', 'tail', (.035, .414, -.730))]
    for name, _, _ in legs:
        a, b, c = joints[name]
        spec += [('leg'+name, 'body', a), ('shin'+name, 'leg'+name, b), ('paw'+name, 'shin'+name, c)]
    m.bones(spec)

    torso = un([ell((0, .421, -.055), (.228, .231, .37)),
                ell((0, .421, -.267), (.223, .208, .208)),
                ell((0, .420, .17), (.207, .233, .182))], .090)
    neck = un([cone((0, .438, .172), (0, .650, .330), .179, .150),
               ell((0, .398, .225), (.153, .204, .139), (.24, 0, 0))], .070)
    # Large rounded head, sculpted cheeks and a recognisable narrow fox muzzle.
    skull = un([ell((0, .699, .375), (.227, .190, .208)),
                *both(lambda s: ell((s*.112, .615, .410), (.124, .103, .137), (.10, s*-.15, 0)))], .072)
    muzzle = un([cone((0, .645, .464), (0, .599, .666), .128, .057),
                 ell((0, .574, .571), (.107, .068, .137)),
                 ell((0, .602, .677), (.065, .042, .077))], .047)
    cheek = tufts([((s*.148, .656, .37), (s*.290, .586, .296), (s*.013, .012, -.015), .061)
                   for s in (-1, 1)] + [((s*.173, .601, .392), (s*.239, .535, .331), (s*.012, -.008, -.01), .049)
                                         for s in (-1, 1)], .027)
    ruff = tufts([((s*.068, .550, .28), (s*.081, .360, .345), (0, 0, .028), .065)
                  for s in (-1, 1)] + [((0, .490, .301), (0, .297, .311), (0, 0, .032), .064)], .04)
    head = un([skull, muzzle, cheek], .046)
    for i, s in enumerate((-1, 1)):
        head = cut(head, ell(eyes[i]+gaze(s)*.024, (.052,)*3), .022)
    ears = []
    for s in (-1, 1):
        path = bez([(s*.124, .776, .344), (s*.147, .876, .344), (s*.186, .952, .322), (s*.209, 1.035, .298)], 8)
        ears.append(leaf(path, [.063, .085, .072, .046, .011], [.032, .035, .027, .021, .010], (s*.13, .02, 1), .009))
    # Two connected volumes per leg and soft, flat-bottomed paws.
    limbs = []
    for name, s, front in legs:
        a, b, c = joints[name]
        upper = un([ell((a[0], a[1]-.024, a[2]), (.096 if front else .125, .126, .111 if front else .155)),
                    cone(a, b, .078 if front else .091, .047 if front else .056)], .044)
        lower = cone(b, c, .048 if front else .057, .039)
        paw = inter(un([ell((c[0], .042, c[2]+.028), (.062, .049, .085)),
                        ell((c[0], .065, c[2]), (.049, .058, .054))], .025), above(.004))
        limbs.append((name, upper, lower, paw))
    # Tapered brush tail, with sculpted fur tips on the silhouette. Skin it along two bones.
    tailPath = bez([(0, .434, -.344), (.006, .429, -.594), (.045, .371, -.857), (.139, .407, -1.090)], 13)
    radii = np.interp(np.linspace(0, 1, len(tailPath)), [0, .25, .53, .72, 1], [.085, .139, .169, .139, .012])
    tail = chain(tailPath, radii, .025)
    tips = tufts([((.014, .497, -.830), (.052, .554, -.921), (.015, .005, -.022), .044),
                  ((.130, .430, -.793), (.220, .433, -.912), (.007, 0, -.015), .038),
                  ((-.055, .386, -.790), (-.078, .345, -.905), (-.005, 0, -.018), .042)], .016)
    tail = un([tail, tips], .034)
    body = un([torso, neck, ruff, head, *ears, tail, *[un([u, l, p], .032) for _, u, l, p in limbs]], .027)
    body = inter(body, above(.004))
    volumes = [('body', torso), ('neck', un([neck, ruff], .05)), ('head', head), ('earL', ears[0]), ('earR', ears[1]),
               ('tail', part(tail, 2, -.66, -.83)), ('tailTip', part(tail, 2, -.72, -.54))]
    for name, upper, lower, paw in limbs:
        volumes += [('leg'+name, upper), ('shin'+name, lower), ('paw'+name, paw)]
    skin = follow(m, volumes, .069)

    def paint(p, n):
        x, y, z = p.T
        ax = np.abs(x)
        col = np.tile(hexc(RUSSET), (len(p), 1))
        # Richer rust along the spine, softer amber on the cheeks and flanks.
        col = mixc(col, UMBER, sstep(.52, .685, y)*sstep(.27, .10, ax)*sstep(.32, .16, z)*.78)
        col = mixc(col, '#ec9955', (sstep(.65, .40, y)*sstep(.07, .21, ax)*.54))
        edge = wob(p, 30)*.009
        # Cream muzzle, cheek ruffs, bib, abdomen, and the celebrated brush tip.
        muzzleMask = sstep(.665, .585, y+edge)*sstep(.435, .52, z)
        cheekMask = sstep(.65, .585, y + ax*.09 + edge)*sstep(.25, .34, z)*sstep(.32, .54, y)
        bibMask = sstep(.14, .24, z)*sstep(.56, .36, y+edge)*sstep(.19, .085, ax)*sstep(.145, .25, y)
        bellyMask = sstep(.35, .26, y)*sstep(-.28, -.1, z)*sstep(.14, .05, ax)*sstep(.12, .21, y)
        tipMask = sstep(-.805, -.897, z+edge)
        col = mixc(col, CREAM, np.maximum.reduce([muzzleMask, cheekMask*.95, bibMask, bellyMask, tipMask]))
        # Characteristic dark stockings and ear tips. The border is fur, not a hard band.
        socks = sstep(.195, .145, y+edge)
        col = mixc(col, SOCK, socks)
        for s, ear in zip((-1, 1), ears):
            u, length, through = ear.at(p)
            near = sstep(.028, -.005, ear(p))
            col = mixc(col, UMBER, near*sstep(.50, .96, length)*.83)
            inner = near*sstep(.13, .36, through)*sstep(.76, .41, np.abs(u))*sstep(.12, .34, length)*sstep(.94, .74, length)
            col = mixc(col, INNER, inner)
            col = mixc(col, SOCK, near*sstep(.88, .99, length)*.85)
        # Pale brows remain readable from the keeper's high camera.
        for s in (-1, 1):
            col = mixc(col, '#efb175', blob(p, (s*.143, .778, .492), (.057, .028, .040), .025)*.7)
        return col

    m.sdf(body, (-.38, -.045, -1.14), (.38, 1.09, .78), .0095, 3700, paint, skin)
    # Nose and mouth are sculpted on the muzzle rather than pasted on the face.
    nose = un([ell((0, .614, .734), (.059, .032, .030)), ell((0, .591, .737), (.028, .023, .026))], .013)
    m.sdf(nose, (-.08, .56, .69), (.08, .66, .79), .0048, 180, '#33272a', 'head', .15)
    for i, s in enumerate((-1, 1)):
        eye(m, s, eyes[i], .049, gaze(s), iris='#c08d50', pupil=(.63, .74, 1), lid=RUSSET,
            lid_skin=('lidL', 'lidR')[i], lift=math.radians(73), wide=.98, tilt=.24, big=.20)
        m.ball((s*.085, .588, .684), (.006, .008, .004), '#8e6350', 8, 6, skin='head', ao=0)
        m.ball((s*.105, .602, .662), (.005, .007, .004), '#8e6350', 8, 6, skin='head', ao=0)
    stroke(m, [onto(muzzle, x, .556+2.9*x*x, z0=.78) for x in np.linspace(-.078, .078, 17)], .0045, '#6b4b3c')
    stroke(m, [onto(muzzle, 0, y, z0=.78) for y in np.linspace(.560, .588, 4)], .0038, '#6b4b3c')


if __name__ == '__main__':
    build({'fox': fox})

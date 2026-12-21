"""Pip's workshop helpers, with separate wheel hubs and interchangeable tools."""
from kit import *

INK = '#183340'
MINT = '#aeffef'
IVORY = '#fff2cd'
GOLD = '#f9b13b'

def helper(m):
    # The shell is tinted by the keeper. A dark rim separates the two halves.
    m.box((0,.225,0),(.72,.21,.76),INK,r=.09)
    m.box((0,.434,0),(.82,.465,.81),'#ffffff',r=.155,zone='shell',seg=5)
    m.box((0,.47,.336),(.699,.345,.187),IVORY,r=.092,seg=4)
    m.box((0,.47,.357),(.666,.314,.184),INK,r=.09,seg=5)
    for side in (-1,1):
        m.ball((side*.158,.497,.447),(.04,.069,.014),MINT)
        m.ball((side*.22,.412,.444),(.039,.016,.009),'#f5a393')
        m.cyl((side*.392,.465,0),(side*.45,.465,0),.127,.119,IVORY)
        m.cyl((side*.45,.465,0),(side*.465,.465,0),.079,.072,INK)
        for z in (-.12,0,.12):
            m.box((side*.233,.658,z),(.09,.022,.036),INK,r=.009)
        m.ball((side*.19,.392,-.397),(.075,.042,.025),P.barnRed)
    m.tube([(x,.407+6*x*x,.451) for x in np.linspace(-.063,.063,9)],.011,MINT,taper=False)
    m.box((0,.384,-.396),(.141,.057,.035),IVORY,r=.016)

def tyre(m):
    # Axle parallel to x. Both sides show the offset peg as it turns.
    m.cyl((-.084,0,0),(.084,0,0),.18,.18,INK,r=.032,seg=24)
    for s in (-1,1):
        m.cyl((s*.075,0,0),(s*.097,0,0),.115,.108,IVORY,seg=18)
        m.cyl((s*.095,0,0),(s*.11,0,0),.066,.061,GOLD)
        m.cyl((s*.097,.086,0),(s*.105,.086,0),.015,.015,INK,seg=8)
    for a in np.linspace(0,2*pi,12,endpoint=False):
        m.box((0,.177*cos(a),.177*sin(a)),(.128,.016,.039),'#33515a',r=.006,rot=(a,0,0))

def sweeper(m):
    m.box((0,.116,.436),(.857,.115,.184),GOLD,r=.044)
    for i in range(-6,7):
        m.cyl((i*.062,.093,.477),(i*.066,.017,.544),.024,.031,P.woodDark if i%2 else P.woodLight,seg=8)
    m.cyl((-.21,.61,-.205),(-.21,.87,-.205),.028,.019,INK)
    m.ball((-.21,.903,-.205),.086,'#ed5543')
    m.ball((-.24,.94,-.15),.021,IVORY)

def tank(m):
    m.box((0,.777,-.162),(.68,.342,.398),'#2487b5',r=.117,seg=4)
    m.box((0,.81,-.162),(.69,.064,.402),P.water,r=.029)
    m.cyl((0,.936,-.162),(0,1,-.162),.117,.112,INK)
    for x in (-.22,.22):
        m.box((x,.943,-.162),(.041,.024,.229),IVORY,r=.012)

if __name__=='__main__':
    build({'robotBody':helper,'robotWheel':tyre,'robotBrush':sweeper,'robotTank':tank})

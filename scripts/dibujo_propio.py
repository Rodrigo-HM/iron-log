import math
def ik(a,b,l1,l2,s):
    dx,dy=b[0]-a[0],b[1]-a[1]; d=min(math.hypot(dx,dy),l1+l2-.1); t=math.atan2(dy,dx); c=math.acos((l1*l1+d*d-l2*l2)/(2*l1*d)); return (a[0]+l1*math.cos(t+s*c),a[1]+l1*math.sin(t+s*c))
def L(pts,c,w,extra=''): return f'<polyline points="{" ".join(f"{x:.1f},{y:.1f}" for x,y in pts)}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'
def O(p,r,c,st=''): return f'<circle cx="{p[0]:.1f}" cy="{p[1]:.1f}" r="{r}" fill="{c}" {st}/>'
SK,SK2='#e8a57c','#d18d64'; SH,PT,SO,HA='#2fa4d6','#22406b','#f7f7f7','#3b2a22'; ME,MD,PAD='#8f9ba8','#5f6b78','#2d3640'
def limb(a,b,c,w1,w2,col): return L([a,b],col,w1)+L([b,c],col,w2)
def pose(hand):
    hip,sh=(172,272),(136,176); knee,ank=(256,262),(262,344); piv=(112,62)
    o=['<rect width="400" height="400" fill="#dcf0fa"/><ellipse cx="195" cy="366" rx="150" ry="9" fill="#bcd9e8"/>']
    # estructura
    o+=[L([(70,360),(300,360)],MD,10),L([(92,360),(92,62),(112,62)],ME,12),L([(172,302),(172,360)],ME,12),L([(92,250),(140,285)],ME,9)]
    # respaldo y asiento
    u=(hip[0]-sh[0],hip[1]-sh[1]); n=math.hypot(*u); u=(u[0]/n,u[1]/n); p=(-u[1],u[0])
    off=lambda q,k:(q[0]+p[0]*k,q[1]+p[1]*k)
    o+=[L([off((sh[0]-u[0]*48,sh[1]-u[1]*48),30),off((hip[0]-u[0]*2,hip[1]-u[1]*2),30)],PAD,18),L([(158,304),(228,296)],PAD,18)]
    # brazo lejano, palanca lejana
    # pierna
    o+=[limb(hip,knee,ank,40,27,SK),L([hip,(hip[0]+(knee[0]-hip[0])*.72,hip[1]+(knee[1]-hip[1])*.72)],PT,44),L([(ank[0]-2,ank[1]+6),(ank[0]+30,ank[1]+8)],SO,17),L([(ank[0]-6,ank[1]+15),(ank[0]+36,ank[1]+15)],MD,3)]
    # torso
    o+=[L([(sh[0]+4,sh[1]+6),(hip[0]-3,hip[1]-14)],SH,54),L([(hip[0]-2,hip[1]-8),(hip[0]+4,hip[1])],PT,46)]
    # cabeza
    h=(sh[0]-14,sh[1]-58); o+=[L([(sh[0]-2,sh[1]-18),(h[0]+3,h[1]+18)],SK2,20),O(h,25,SK),f'<path d="M{h[0]-26},{h[1]+6} a26,26 0 0 1 46,-22 q-12,8 -26,6 q-2,12 -10,20 z" fill="{HA}"/>',O((h[0]+16,h[1]-2),2.4,'#222'),L([(h[0]+13,h[1]+12),(h[0]+20,h[1]+11)],'#a9603f',2.4)]
    # palanca con disco y agarre
    q=lambda k:(piv[0]+(hand[0]-piv[0])*k,piv[1]+(hand[1]-piv[1])*k)
    vx,vy=hand[0]-piv[0],hand[1]-piv[1]; r=math.hypot(vx,vy); nx,ny=-vy/r,vx/r
    bend=(piv[0]+vx*.62-nx*26,piv[1]+vy*.62-ny*26)
    o+=[L([piv,bend,hand],ME,11),O(bend,27,PAD),O(bend,18,'#46525f'),O(bend,6,ME),O(piv,10,MD)]
    e=ik(sh,hand,64,68,1)
    o+=[L([(hand[0]-ny*0-0,hand[1]-15),(hand[0],hand[1]+15)],MD,9),limb(sh,e,hand,27,21,SK),L([sh,(sh[0]+(e[0]-sh[0])*.45,sh[1]+(e[1]-sh[1])*.45)],SH,33),O(hand,12,SK2)]
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">'+''.join(o)+'</svg>'
piv=(112,62)
import sys
R=158
def at(deg): return (piv[0]+R*math.cos(math.radians(deg)),piv[1]+R*math.sin(math.radians(deg)))
A,B=pose(at(50)),pose(at(17))
d=sys.argv[1]; open(d+'/a.svg','w').write(A); open(d+'/b.svg','w').write(B)
open(d+'/i.html','w').write(f'<body style="margin:0;display:flex;gap:8px;background:#111">{A}{B}<div style="transform:scale(.38);transform-origin:0 0;display:flex;gap:4px;width:310px">{A}{B}</div></body>')

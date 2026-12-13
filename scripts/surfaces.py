"""Metric surface maps, in sRGB. Pixel rows run down from the top."""
import cv2 as c,numpy as np,random as r,os
from PIL import Image,ImageDraw,ImageFont
os.chdir(os.path.dirname(os.path.abspath(__file__)))
os.makedirs('maps',exist_ok=True)
r.seed(132);np.random.seed(132)
P=128
def noise(x,y=None):
 return c.resize(np.random.randn(max(2,int(H/(y or x))),max(2,int(W/x))).astype('f'),(W,H),interpolation=c.INTER_CUBIC)
def clip(a):return np.clip(a,0,1)
def paint(color,m):
 global im
 im+=(np.array(color,dtype='f')-im)*clip(m)[:,:,None]
def word(s,x,y,h,col,font='impact'):
 global im
 a=Image.new('L',(W,H));d=ImageDraw.Draw(a);f=ImageFont.truetype('C:/Windows/Fonts/'+font+'.ttf',int(P*h))
 d.text((int(P*x),int(P*y)),s,255,font=f,anchor='mm')
 paint(col,np.array(a)/255*clip(.86+n*.28))
def tag(x,y,size,col):
 a=np.zeros((H,W),np.uint8)
 lines=[]
 for i in range(6):
  def pt(u,v):return (int((x+(i+u+.35*v)*size)*P),int(H-(y+v*size)*P))
  line=[pt(-.35,r.uniform(.8,1.65)),pt(1,r.uniform(1,2)),pt(.1,.5),pt(1.15,r.uniform(-.3,.45)),pt(.25,-.12),pt(.6,1.4)]
  if i%3==0:line=[pt(.5,-.2),pt(0,.7),pt(.2,1.2),pt(.95,1.45),pt(.82,.24),pt(.5,-.2)]
  if i%3==1:line=[pt(-.14,.1),pt(.12,1.65),pt(.72,.39),pt(1.15,1.53),pt(1,-.17)]
  lines.append(np.array(line,np.int32))
 lines.append(np.array([pt(-5,-.5),pt(2,-.2),pt(.4,-.7)],np.int32))
 for w,color in [(.55,(215,188,135)),(.46,(19,24,27)),(.26,col),(.055,(245,215,155))]:
  a*=0
  c.polylines(a,lines,False,255,max(2,int(P*size*w)),c.LINE_AA)
  if w==.26:
   for line in lines:
    for u,v in line:c.line(a,(u,v),(u,v+r.randint(4,65)),180,1)
  paint(color,c.GaussianBlur(a,(7,7),1.3)/255*clip(.94+n*.17))
for name,w,h in [('deck',15,9),('lane',24,12),('side',24,2),('end',12,2),('north',30,8),('east',18,8),('west',18,8),('sill',30,1),('roof',15,9),('yard',12,12),('iron',4,4)]:
 W,H=w*P,h*P
 Y,X=np.mgrid[0:H,0:W].astype('f');Z=(H-Y)/P;U=X/P
 n=sum(noise(i)*i**.13 for i in [1,2,4,8,16,32,64,128,256])*.24
 fine=noise(1);wet=n*.57+noise(90)*.48+noise(6,110)*.24
 im=np.full((H,W,3),(181,169,140),dtype='f')
 height=n*4+fine*1.5;rough=185+n*18
 wall=name in ['north','east','west','sill']
 if wall:
  paint((32,110,110),(Z<4.1)*1.)
  paint((224,156,70),((Z>3.8)&(Z<3.94))*1.)
  if name=='east':
   # painted sunrise over waves
   D=np.hypot(U-9,Z-4.5)
   paint((187,72,36),(D<2.9)*clip(.9+n*.2))
   for i in range(4):paint((32,86+14*i,94+12*i),((Z<4-i*.32+.16*np.sin(U*3))&(D<3))*1.)
   word('03',9,4.9,4.3,(239,222,178))
   word('A S T R A    /    1 9 7 8',9,7.28,.48,(33,61,60))
  if name=='west':word('N A T A T O R I U M',9,5,1.35,(38,66,64))
  if name=='north':
   for i in range(6):word('0'+str(i+1),2.5+5*i,3,.72,(224,200,155))
 if name in ['lane','end','side','deck','sill'] or wall:
  tile=32 if name=='deck' else 16
  mask=Z<2.15 if wall else np.ones_like(n,dtype=bool)
  if name=='deck':
   paint((139,115,91),np.ones_like(n))
  elif not wall:
   paint((135,181,165),np.ones_like(n))
   if name=='lane':
    paint((17,50,61),(((abs(Z%2-1)<.13)&(U>1)&(U<23))|((abs(abs(U-12)-10.9)<.13)&(abs(Z%2-1)<.52)))*1.)
   else:
    paint((12,65,74),((Z>1.62)|(Z<.45))*1.)
    if name=='end':paint((20,47,55),((abs(U%2-1)<.13)|((abs(U%2-1)<.5)&(abs(Z-1)<.13)))*1.)
  else:
   paint((172,187,161),mask*1.)
   paint((19,83,83),((Z>1.65)&mask)*1.)
  a=np.random.randn(H//tile,W//tile).astype('f').repeat(tile,0).repeat(tile,1)
  im+=(a*11*mask)[:,:,None]
  grout=clip(1.55-np.minimum(abs((X+tile/2)%tile-tile/2),abs((Y+tile/2)%tile-tile/2))+fine*.17)
  missing=clip((a+n*.23-2.22)*12)
  paint((63,62,50),mask*np.maximum(grout*.78,missing))
  height+=mask*(a*2-grout*24-missing*55-n*3)
  rough-=mask*(88-grout*50-missing*78)
  if wall:
   for i in range(w//5):
    if (name=='east' and i!=0) or name=='sill' or (i%3==1):continue
    tag(i*5+.4,r.uniform(.7,1.4),r.uniform(.31,.59),r.choice([(151,38,26),(39,64,75),(105,119,63),(187,97,33)]))
   if name=='east':
    word('NO DIVING',13.8,6.8,.49,(27,38,35))
    word('2.0 M',13.8,6.32,.43,(154,48,19))
    tag(12,.83,.33,(28,38,43))
   wet+=np.exp(-Z*1.7)*2+clip(noise(9,240)+noise(24,330)-.7)*np.exp((Z-h)*.51)*1.8
  if name in ['side','end']:wet+=clip((.67-Z)*5)*1.25
  cracks=np.zeros_like(n)
  for _ in range(w*h//2):
   x,y=r.randrange(W),r.randrange(H);ang=r.random()*6.28
   for j in range(r.randrange(5,26)):
    u,v=x+int(np.cos(ang)*9),y+int(np.sin(ang)*9)
    c.line(cracks,(x,y),(u,v),.87,1 if j>4 else 2);x,y=u,v;ang+=r.uniform(-.95,.95)
  paint((28,29,24),cracks);height-=cracks*25
 elif name=='roof':
  paint((82,85,76),np.ones_like(n));height+=18*np.sin(Y*.38);im+=(16*np.sin(Y*.38))[:,:,None]
 elif name=='yard':
  paint((83,85,47),np.ones_like(n));height+=n*23
 else:
  paint((44,64,61),np.ones_like(n));paint((155,68,29),clip(n*2));height+=n*10
 paint((58,49,36),clip((wet-.32)*.65))
 moss=clip((wet+fine*.25-1.08)*3)
 paint((55,70,27),moss);height+=moss*15
 im+=(fine*8+n*16+noise(3)*4)[:,:,None]
 def save(s,a):c.imwrite('maps/'+name+s+'.jpg',np.clip(a,0,255).astype('uint8')[:,:,::-1],[1,93])
 save('',im)
 dx=c.Sobel(height,c.CV_32F,1,0);dy=c.Sobel(height,c.CV_32F,0,1)
 save('_n',np.stack([128-dx*.57,128+dy*.57,255+0*n],2))
 save('_r',np.stack([rough+moss*80]*3,2))
 print(name,flush=True)

for name,base in dict(concrete=(150,142,129),teal=(41,93,98),cream=(213,201,167),rust=(123,70,42),brick=(147,89,66),slate=(84,86,80),bark=(76,57,42)).items():
 W=H=512
 n=sum(noise(k) for k in [1,2,4,8,16,32,64,128])*.34
 im=np.full((H,W,3),base,dtype='f')
 paint((52,45,34),clip((n+noise(7,91)*.53-.56)*.83))
 paint((175,113,57) if name in ['rust','teal'] else (120,119,98),clip((n+noise(2)*.46-1.4)*3))
 im+=(n*12+noise(1)*10)[:,:,None]
 save('_wear',im)

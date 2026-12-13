import bpy as b, os,sys,math,random as r
from mathutils import Vector as V
from math import sin,cos,pi
from pathlib import Path
root=Path(__file__).resolve().parents[1];site=root/'site'
b.ops.wm.read_factory_settings(use_empty=True)
b.context.preferences.filepaths.save_version=0
s=b.context.scene;s.render.engine='CYCLES';s.cycles.samples=64;s.cycles.max_bounces=4
p=b.context.preferences.addons['cycles'].preferences
try:
 p.compute_device_type='OPTIX';p.refresh_devices()
 for d in p.devices:d.use=d.type=='OPTIX'
 if any(d.use for d in p.devices):s.cycles.device='GPU'
except:pass
s.world=b.data.worlds.new('Evening');s.world.use_nodes=True
bg=s.world.node_tree.nodes['Background'];bg.inputs[0].default_value=(.43,.63,.86,1);bg.inputs[1].default_value=.58
def obj(name,data):
 o=b.data.objects.new(name,data);s.collection.objects.link(o);return o
def light(name,typ,pos,power,col):
 l=b.data.lights.new(name,typ);o=obj(name,l);o.location=pos;l.energy=power;l.color=col;return o
sun=light('17h42','SUN',(9,-16,10),18,(1,.58,.23))
sun.rotation_euler=V((.43,1,-.47)).to_track_quat('-Z','Y').to_euler();sun.data.angle=.026
cam=obj('Deep end',b.data.cameras.new('24mm'));cam.data.lens=20;s.camera=cam
cam.location=(-13.5,4.9,1.62);cam.rotation_euler=(V((3,-1,1.65))-cam.location).to_track_quat('-Z','Y').to_euler()
s.render.resolution_x=1440;s.render.resolution_y=810;s.view_settings.exposure=1.1
for x in (-10,0,10):
 fill=light('Skylight','AREA',(x,-8.12,4.6),320,(.72,.84,1))
 fill.data.shape='RECTANGLE';fill.data.size=9;fill.data.size_y=5
 fill.rotation_euler=V((0,1,-.28)).to_track_quat('-Z','Y').to_euler()
 fill=light('Bounce','AREA',(x,3,5.88),130,(.85,.9,1));fill.data.size=9
r.seed(124);R=r.uniform;pick=r.choice
mats={}
def mat(key,color=None,rough=.77,metal=0):
 m=b.data.materials.new(key);mats[key]=m;m.use_nodes=True
 nt=m.node_tree;bs=nt.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
 if color:
  bs.inputs['Base Color'].default_value=(*color,1);m.diffuse_color=(*color,1)
 else:
  for i,(suffix,target) in enumerate([('','Base Color'),('_r','Roughness'),('_n','Normal')]):
   t=nt.nodes.new('ShaderNodeTexImage');t.location=(-740,350-i*320);t.image=b.data.images.load(str(root/'scripts'/'maps'/(key+suffix+'.jpg')))
   if i:t.image.colorspace_settings.name='Non-Color'
   out=t.outputs[0]
   if i==2:
    n=nt.nodes.new('ShaderNodeNormalMap');n.location=(-380,-220);nt.links.new(out,n.inputs[1]);out=n.outputs[0]
   nt.links.new(out,bs.inputs[target])
 return bs
for k in 'deck lane side end north east west sill roof yard iron'.split():mat(k)
for k,c in dict(concrete=(.24,.22,.17),teal=(.016,.097,.103),cream=(.61,.53,.37),ochre=(.63,.25,.034),rust=(.18,.057,.018),black=(.014,.022,.019),bark=(.073,.045,.023),algae=(.061,.095,.019),ivy=(.14,.21,.052),leaf=(.32,.37,.081),amber=(.49,.23,.023),slate=(.083,.091,.079),brick=(.31,.114,.051)).items():mat(k,c)
# Mottled enamel, aged structural concrete and oxidation on fittings.
for key in ['concrete','teal','cream','rust','brick','slate','bark']:
 m=mats[key];nt=m.node_tree;bs=nt.nodes['Principled BSDF']
 t=nt.nodes.new('ShaderNodeTexImage');t.location=(-580,0)
 t.image=b.data.images.load(str(root/'scripts'/'maps'/(key+'_wear.jpg')))
 nt.links.new(t.outputs[0],bs.inputs['Base Color'])
mat('rail',(.39,.37,.32),.28,.76)
glass=mat('glass',(.37,.6,.59),.17);glass.inputs['Alpha'].default_value=.23
mats['glass'].surface_render_method='BLENDED'
water=mat('water',(.032,.19,.145),.12);water.inputs['Transmission Weight'].default_value=.69;water.inputs['IOR'].default_value=1.333
nt=mats['water'].node_tree;tex=nt.nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=75;tex.noise_dimensions='4D'
tex.inputs['W'].driver_add('default_value').driver.expression='frame/65'
bump=nt.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.23;bump.inputs['Distance'].default_value=.033
nt.links.new(tex.outputs[0],bump.inputs['Height']);nt.links.new(bump.outputs[0],water.inputs['Normal'])
groups={};panels=[]
door=None
def face(k,vs,uv=None,g=None):
 if door:g=door
 g=g or ('detail' if k not in ['glass','water','iron','yard'] else k)
 verts,faces,keys,uvs=groups.setdefault(g,([],[],[],[]));i=len(verts)
 verts.extend(vs);faces.append(tuple(range(i,i+len(vs))));keys.append(k)
 if g=='detail' or door:
  norm=(V(vs[1])-V(vs[0])).cross(V(vs[2])-V(vs[0]))
  axis=max(range(3),key=lambda i:abs(norm[i]))
  uv=[((v[1] if axis==0 else v[0])*.35,(v[1] if axis==2 else v[2])*.35) for v in vs]
 if uv:uvs.extend(uv)
def panel(k,o,u,v,repeat=(1,1),main=True):
 o,u,v=map(V,(o,u,v));a,d=repeat
 face(k,[o,o+u,o+u+v,o+v],[(0,0),(a,0),(a,d),(0,d)],'hall' if main else k)
 if main:panels.append((u.length,v.length))
def box(k,center,size):
 x,y,z=center;a,d,h=[i*.5 for i in size]
 vs=[(x+i*a,y+j*d,z+l*h) for l in [-1,1] for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
 for ids in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
  q=[vs[i] for i in ids];uv=None
  if k=='iron':
   u=(V(q[1])-V(q[0])).length/2;v=(V(q[3])-V(q[0])).length/2
   uv=[(0,0),(u,0),(u,v),(0,v)]
  face(k,q,uv)
def rod(k,a,d,w,w2=None,N=8):
 a,d=V(a),V(d);axis=(d-a).normalized();u=axis.orthogonal().normalized();v=axis.cross(u)
 ring=[u*cos(i*2*pi/N)+v*sin(i*2*pi/N) for i in range(N)]
 A=[a+t*w for t in ring];B=[d+t*(w2 or w) for t in ring]
 for i in range(N):face(k,[A[i-1],A[i],B[i],B[i-1]])
 face(k,A[::-1]);face(k,B)
def pipe(k,points,w,N=10):
 for a,d in zip(points,points[1:]):rod(k,a,d,w,N=N)
# inward-facing finishes
for y in [-9,6]:panel('deck',(-15,y,0),(30,0,0),(0,3,0),(2,1/3))
for x in [-15,12]:panel('deck',(x,-6,0),(3,0,0),(0,12,0),(.2,4/3))
panel('lane',(-12,-6,-2),(24,0,0),(0,12,0))
for i in [-1,1]:
 panel('side',(-12*i,6*i,-2),(24*i,0,0),(0,0,2))
 panel('end',(12*i,6*i,-2),(0,-12*i,0),(0,0,2))
 panel('east' if i==1 else 'west',(15*i,9*i,0),(0,-18*i,0),(0,0,8))
panel('north',(-15,9,0),(30,0,0),(0,0,8))
panel('sill',(15,-9,0),(-30,0,0),(0,0,1))
panel('roof',(-15,9,8),(30,0,0),(0,-18,0),(2,2))
panel('water',(-12,-6,-1.57),(24,0,0),(0,12,0),main=False)
panel('yard',(-110,-125,-.36),(220,0,0),(0,116,0),(18,10),False)
# continuous ceramic coping, drains and overflow slots
for i in [-1,1]:
 for j in range(96):
  x=-11.875+j*.25
  box(pick(['cream']*7+['concrete']),(x,i*6.115,.024),(.246,.23,.048))
  box('teal',(x,i*6.025,-.055),(.247,.065,.11))
  for q in range(3):box('slate',(x+(q-1)*.082,i*6.36,.006),(.045,.155,.012))
 for j in range(48):
  y=-5.875+j*.25;box('cream',(i*12.115,y,.024),(.23,.246,.048))
 for y in range(-5,6,2):
  box('black',(i*11.99,y,-.45),(.021,.35,.12))
  for t in range(6):box('rail',(i*11.975,y-.15+t*.06,-.45),(.01,.012,.12))
# ladders
for x,i in [(-8,1),(9,1),(-9,-1),(7,-1)]:
 for a in [x-.29,x+.29]:
  rod('rail',(a,i*6.62,0),(a,i*6.62,.08),.087,N=16)
  pipe('rail',[(a,i*6.62,.05)]+[(a,i*(6.19+.43*cos(j*pi/18)),.47+.43*sin(j*pi/18)) for j in range(19)]+[(a,i*5.76,-1.69),(a,i*6,-1.69)],.032,14)
 for j in range(6):rod('rail',(x-.29,i*5.76,-.13-.27*j),(x+.29,i*5.76,-.13-.27*j),.026)
# competition starting plinths
for j in range(6):
 y=j*2-5
 box('concrete',(12.61,y,.09),(.72,.62,.18));box('teal',(12.61,y,.36),(.39,.48,.36))
 box('cream',(12.46,y,.58),(.88,.75,.09));box('teal',(12.46,y,.635),(.84,.71,.02))
 pipe('rail',[(12.35,y+.22,.55),(12.12,y+.22,.26),(12.12,y-.22,.26),(12.35,y-.22,.55)],.021)
# columns, steel trusses and pendant housings
for x in range(-15,16,5):
 x=max(-14.8,min(x,14.8))
 for i in [-1,1]:
  y=8.74*i
  box('concrete',(x,y,4),(.38,.5,8));box('teal',(x,y,1),(.43,.52,2))
  for z in [.12,1.94,6.16,7.78]:box('iron',(x,y,z),(.49,.52,.16))
  rod('rust',(x,y,5.15),(x,i*7.1,6.35),.085)
 for z in [6.35,7.81]:
  box('iron',(x,0,z),(.12,17.1,.18))
  for dz in [-.1,.1]:box('iron',(x,0,z+dz),(.25,17.1,.032))
 for j in range(12):
  y=-8.5+j*17/12
  rod('slate',(x,y,6.44),(x,y,7.72),.043)
  rod('rust',(x,y,6.44+1.28*(j%2)),(x,y+17/12,7.72-1.28*(j%2)),.061)
  box('iron',(x-.065,y,6.47),(.035,.25,.26))
 for y in [-5,0,5]:
  for a in [-.48,.48]:rod('black',(x,y+a,6.26),(x,y+a,5.78),.009)
  box('iron',(x,y,5.72),(.27,1.32,.14))
  for a in [-.06,.06]:rod('cream',(x+a,y-.6,5.64),(x+a,y+.6,5.64),.028)
for y in range(-8,9,2):box('iron',(0,y,7.94),(30,.11,.12))
for z in [4.6,4.87,5.04]:
 rod('rust',(-15,8.3,z),(15,8.3,z),.074,N=14)
 for x in range(-14,15,2):
  rod('slate',(x,8.3,z),(x+.072,8.3,z),.099)
  rod('slate',(x,8.3,z),(x,9,z),.032)
r.seed(124)
# cracked curtain wall
for j in range(31):box('iron',(j-15,-9,4.5),(.055,.14,7))
for j in range(8):box('iron',(0,-9,1+j),(30,.14,.053))
for x in range(-15,15):
 for z in range(1,8):
  if r.random()<.4:face('glass',[(x+.02,-9,z+.02),(x+.98,-9,z+.02),(x+.98,-9,z+.98),(x+.02,-9,z+.98)])
  elif r.random()<.8:
   for i in r.sample(range(4),r.randint(1,3)):
    def point(t,h):
     a=i*pi/2;return (x+.5+t*cos(a)-h*sin(a),-9,z+.5+t*sin(a)+h*cos(a))
    for j in range(4):
     a=-.477+j*.238
     face('glass',[point(a,-.48),point(a+.24,-.48),point(a+R(.02,.22),R(-.43,-.05))])
# lockers, doors and perimeter benches
for x in [-12.5,2.5,11.96]:
 for j in range(8):
  a=x+(j-3.5)*.42
  box('slate',(a,8.97,1),(.414,.04,2))
  for side in [-1,1]:box('iron',(a+side*.198,8.66,1),(.018,.58,2))
  for z in [.024,.37,1.62,1.976]:box('slate',(a,8.66,z),(.378,.58,.048))
  rod('rail',(a-.19,8.63,1.508),(a+.19,8.63,1.508),.014)
  if j%3==1:
   for i in range(3):box(['cream','teal','cream'][i],(a,8.644,.424+i*.061),(.32,.384,.06))
  if j%3==2:
   rod('teal',(a,8.54,1.644),(a,8.54,1.831),.051,N=14)
   rod('cream',(a,8.54,1.831),(a,8.54,1.866),.033)
  door='Locker_'+str(len([g for g in groups if g.startswith('Locker_')]))
  box(pick(['teal','teal','slate','rust']),(a,8.35,1),(.39,.04,1.91))
  for z in [1.69,1.75,1.81,.23,.29]:box('black',(a,8.325,z),(.23,.012,.022))
  box('rail',(a+.127,8.309,1.13),(.04,.045,.13))
  door=None
  for z in [.16,1.82]:rod('rail',(a-.195,8.35,z),(a-.195,8.35,z+.11),.016)
# Maintenance gallery with cantilever supports, tread plates and safety rails
for y in [6.62,8.12]:
 box('iron',(0,y,3.345),(29.8,.105,.19))
 box('rust',(0,y,3.25),(29.8,.16,.036))
for x in [-14.8,-10,-5,0,5,10,14.8]:
 box('iron',(x,7.73,3.16),(.145,2.46,.15))
 rod('rust',(x,8.55,2.26),(x,6.68,3.1),.066)
 box('iron',(x,8.61,2.3),(.2,.28,.23))
for j in range(60):
 x=-14.75+j*.5
 box('slate',(x,7.37,3.467),(.496,1.59,.066))
 for y in [6.69,8.05]:rod('rail',(x,y,3.5),(x,y,3.507),.021)
def fence(a,b,n):
 a,b=V(a),V(b)
 for j in range(n+1):
  v=a.lerp(b,j/n);rod('rust',v,v+V((0,0,1.04)),.029)
 for h in [.5,1.04]:
  v=V((0,0,h));rod('ochre' if h>1 else 'ironrail',a+v,b+v,.034)
mat('ironrail',(.12,.13,.11))
fence((-14.9,6.62,3.5),(13.74,6.62,3.5),24)
fence((-14.9,8.12,3.5),(14.9,8.12,3.5),25)
for x in [13.74,14.92]:
 rod('slate',(x,.66,.04),(x,6.62,3.38),.081)
 fence((x,.62,.175),(x,6.62,3.5),10)
for j in range(20):
 y=.77+j*.3;z=(j+1)*.175
 box('iron',(14.33,y,z-.035),(1.22,.298,.07))
 box('ochre',(14.33,y-.124,z+.002),(1.22,.045,.004))
 for x in [13.76,14.90]:box('slate',(x,y,z-.118),(.08,.125,.17))
for x in [-7.5,-2.5,7.5]:
 for j in [-1,1]:
  box('iron',(x+j*.51,8.93,1.28),(1,.14,2.56))
  box('black',(x+j*.51,8.849,1.76),(.68,.03,.93))
  rod('rail',(x+j*.11,8.825,.8),(x+j*.11,8.825,1.25),.028)
 for a in [x-1.64,x+1.64]:
  for y in [7.78,8.12]:rod('rust',(a,y,0),(a,y,.45),.034)
  box('iron',(a,7.95,.435),(.09,.52,.05))
 for j in range(4):box('brick',(x,7.77+.12*j,.49),(3.85,.102,.06))
# fractured ceramic and litter
for j in range(1750):
 x,y=R(-14.88,14.88),R(-8.86,8.86)
 if x>13.6 and .52<y<6.73:continue
 if abs(x)<12.31 and abs(y)<6.55:continue
 if (x>11.9 and x<13.1 and abs(y)<6) or y>7.55 or (abs(y)>8.37 and abs((x+2.5)%5-2.5)<.35):continue
 if any(abs(x-u)<.49 and abs(y-v)<.48 for u,v in [(-8,6.4),(9,6.4),(-9,-6.4),(7,-6.4)]):continue
 if y>-7 and y<7 and abs(x)<14 and r.random()<.63:continue
 a=R(.012,.094);k=pick(['slate','concrete','cream','teal','brick','amber'])
 vs=[(x+a*R(.48,1)*cos(i*1.257),y+a*R(.4,1)*sin(i*1.257),0) for i in range(5)]
 tip=(x,y,a*R(.1,.43))
 for i in range(5):face(k,[vs[i-1],vs[i],tip])
# weathered brick annex, retaining wall
for x,y,w,h in [(-25,-39,23,10),(7,-48,32,12),(31,-26,14,7)]:
 box('brick',(x,y,h/2-.36),(w,8,h))
 for z in range(1,h-1,3):
  box('concrete',(x,y+4,z+2),(w,.36,.21))
  for a in range(1,w-1,2):
   box('black',(x-w/2+a,y+4.025,z+.8),(1.32,.08,1.84))
   box('slate',(x-w/2+a,y+4.09,z+.8),(.065,.07,1.84))
 box('slate',(x,y,h-.24),(w+.35,8.35,.24))
box('concrete',(0,-22,.45),(80,.4,1.62))
# trees and ground cover
def tuft(p,w,k,count):
 for j in range(count):
  a=R(0,6.28);d=V((cos(a),sin(a),R(-.55,.92)))*w;u=V((-sin(a),cos(a),0))*w*.236
  q=p
  if w<.22 or count==14:
   bend=V((0,0,w*.13))
   face(k,[q,q+d*.28-u*.88+bend,q+d*.61-u+bend,q+d,q+d*.63+u+bend,q+d*.3+u*.92+bend])
  else:face(k,[q,q+d*.5-u,q+d,q+d*.52+u])
def branch(p,d,w,n):
 q=p+d;rod('bark',p,q,w,w*.59,6)
 if n:
  for j in range(3):
   a=j*2.094+R(-1,1)
   branch(q,d*.49+V((cos(a),sin(a),R(.25,1)))*d.length*.48,w*.57,n-1)
 else:
  k=pick(['ivy','leaf','algae','ivy','amber'])
  for t in range(5):
   a=t*1.256;v=q+V((cos(a)*.71,sin(a)*.71,R(-.4,.69)))
   rod('bark',q,v,.017,.005,4)
   tuft(v,R(.22,.45),k,11)
for j in range(33):
 x,y=R(-39,39),R(-33,-16);h=R(2.15,5.6)
 if abs(y+22)<1 or (x>18 and y<-20):continue
 branch(V((x,y,-.36)),V((R(-.5,.5),R(-.45,.45),h)),h*.055,3)
for j in range(4500):
 x,y=R(-24,24),R(-21.46,-9.51);h=R(.17,.91);k=pick(['algae','ivy','leaf'])
 for i in range(6):
  a=R(0,6.28);p=V((x,y,-.36));u=V((cos(a),sin(a),0))
  face(k,[p,p+V((-u.y,u.x,0))*.053,p+u*h*.48+V((0,0,h*R(.48,1)))])
for x in range(-15,16,5):
 for j in range(11):
  p=V((x+R(-.15,.15),-9.17,-.36))
  for i in range(r.randint(8,47)):
   q=p+V((R(-.13,.13),0,.145));rod('algae',p,q,.01,N=4);tuft(q,.096,pick(['ivy','algae']),5);p=q
for j in range(190):
 x=R(-28,28);y=R(-20.94,-10.3);h=R(.45,2.5)
 for i in range(5):
  a=i*1.257;p=V((x,y,-.36));q=p+V((cos(a)*.48,sin(a)*.48,h*R(.52,1)))
  rod('bark',p,q,.021,.009,4);tuft(q,.285,pick(['ivy','leaf','algae']),14)
# rolling ridges close the horizon
for layer in range(3):
 for j in range(120):
  def ridge(t):
   a=t*pi/60;D=60+layer*16
   return (D*cos(a),D*sin(a),5+layer*3+sin(7*a+layer)*3+cos(a*23)*.6)
  p,q=ridge(j),ridge(j+1)
  face('slate',[(p[0],p[1],-.36),(q[0],q[1],-.36),q,p])
objects={}
for g,(vs,fs,ks,uv) in groups.items():
 mesh=b.data.meshes.new(g);mesh.from_pydata(vs,[],fs);mesh.update();o=obj(g,mesh);objects[g]=o
 if g.startswith('Locker_'):
  pivot=V((min(v[0] for v in vs),8.35,0))
  mesh.transform(__import__('mathutils').Matrix.Translation(-pivot));o.location=pivot
 keys=list(dict.fromkeys(ks))
 for k in keys:mesh.materials.append(mats[k])
 mesh.polygons.foreach_set('material_index',[keys.index(k) for k in ks])
 if uv:
  layer=mesh.uv_layers.new(name='UVMap')
  layer.data.foreach_set('uv',[i for t in uv for i in t])
 print(g,len(fs),flush=True)
hall=objects['hall'];mesh=hall.data
lm=mesh.uv_layers.new(name='Irradiance')
S=2048;x=y=5;row=0
for idx,(w,h) in sorted(enumerate(panels),key=lambda t:-t[1][1]):
 w=int(w*35);h=int(h*35)
 if x+w>S-5:x=5;y+=row+10;row=0
 assert y+h<S-5,(y,h)
 for i,(u,v) in enumerate([(x,y),(x+w,y),(x+w,y+h),(x,y+h)]):lm.data[idx*4+i].uv=(u/S,v/S)
 row=max(row,h);x+=w+10
mesh.uv_layers[0].active_render=True
mesh.uv_layers.active_index=0
b.ops.mesh.primitive_cube_add(size=2,location=(0,0,3))
fog=b.context.object;fog.name='Suspended dust';fog.scale=(14.99,8.99,4.99)
fogmat=b.data.materials.new('Haze');fogmat.use_nodes=True
nt=fogmat.node_tree;nt.nodes.remove(nt.nodes['Principled BSDF'])
vol=nt.nodes.new('ShaderNodeVolumeScatter');vol.inputs['Density'].default_value=.006;vol.inputs['Anisotropy'].default_value=.44
nt.links.new(vol.outputs[0],nt.nodes['Material Output'].inputs['Volume']);fog.data.materials.append(fogmat)
b.ops.object.select_all(action='DESELECT')
b.ops.file.pack_all()
b.ops.wm.save_as_mainfile(filepath=str(root/'Astra.blend'),compress=True)
b.data.objects.remove(fog,do_unlink=True)
b.ops.export_scene.gltf(filepath=str(site/'astra.glb'),export_lights=False,export_cameras=False,export_image_format='AUTO',export_yup=True)
objects['water'].hide_render=True
hall.select_set(True);b.context.view_layer.objects.active=hall
img=b.data.images.new('Cycles',S,S,float_buffer=True)
for m in mesh.materials:
 n=m.node_tree.nodes.new('ShaderNodeTexImage');n.image=img;m.node_tree.nodes.active=n
 for t in m.node_tree.nodes:
  if t.type=='TEX_IMAGE' and t!=n:
   u=m.node_tree.nodes.new('ShaderNodeUVMap');u.uv_map='UVMap';m.node_tree.links.new(u.outputs[0],t.inputs[0])
mesh.uv_layers.active_index=1
s.cycles.samples=64
b.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=4,uv_layer='Irradiance')
import numpy as np
a=np.empty(S*S*4,dtype='f');img.pixels.foreach_get(a);a=a.reshape(S,S,4)
print('Bake',np.percentile(a[:,:,:3],[25,50,95,99,100]),flush=True)
(root/'work').mkdir(exist_ok=True)
np.save(str(root/'work'/'bake.npy'),a[::-1,:,:3])






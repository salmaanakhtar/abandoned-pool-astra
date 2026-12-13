import {unlock,soundPlay,step,toggleSound} from './audio.js'
import * as T from 'three'
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js'
import { Water } from './vendor/objects/Water.js'

const canvas=document.querySelector('canvas'),enter=document.querySelector('#enter')
const scene=new T.Scene(), camera=new T.PerspectiveCamera(68,1,.045,185)
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=1.23
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.shadowMap.autoUpdate=false
renderer.shadowMap.needsUpdate=true
const sunDir=new T.Vector3(-.43,.47,1).normalize()
const sun=new T.DirectionalLight(0xffc17b,3.7)
sun.position.copy(sunDir).multiplyScalar(42)
sun.castShadow=true
sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-19,right:19,top:15,bottom:-15,near:1,far:85})
sun.shadow.normalBias=.024
sun.shadow.bias=-.00017
// Soft reflected skylight under the gallery illuminates the open compartments.
for(const x of [-12.5,2.5,11.96]){
 const bounce=new T.PointLight(0xffe2ba,2.8,3.2)
 bounce.position.set(x,1.9,-6.83)
 scene.add(bounce)
}
scene.add(sun,new T.HemisphereLight(0xc6e1ff,0xc4ad91,1.08))
scene.background=new T.Color(0xffe3b7)
scene.fog=new T.FogExp2(0xc7b59b,.015)
const sky=new T.Mesh(new T.SphereGeometry(124,48,24),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,uniforms:{sun:{value:sunDir}},
 vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 v;uniform vec3 sun;
 void main(){vec3 d=normalize(v);float a=max(dot(sun,d),0.);
 vec3 c=mix(vec3(1.7,1.05,.53),vec3(.18,.45,.78),smoothstep(.02,.67,d.y));
 gl_FragColor=vec4(c+vec3(1.,.64,.23)*(pow(a,14.)*.76+pow(a,250.)*4.+smoothstep(.99986,.99991,a)*12.),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`}))
scene.add(sky)
const coarse=matchMedia('(pointer:coarse)').matches
let scale=1
function resize(){
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
 renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(1900000/innerWidth/innerHeight))*scale)
 renderer.setSize(innerWidth,innerHeight,false)
}
resize();addEventListener('resize',resize)
camera.rotation.order='YXZ'
camera.position.set(-13.47,1.64,-5.04)
camera.lookAt(3,1.36,1)
// Integrate in-scattered light along the eye ray. Each sample projects onto
// the physical curtain wall along the same solar vector as the Cycles sun.
let panes
function glazing(mesh){
 const mask=document.createElement('canvas')
 mask.width=1920;mask.height=448
 const ctx=mask.getContext('2d'),pos=mesh.geometry.attributes.position,ids=mesh.geometry.index
 ctx.fillStyle='white';ctx.fillRect(0,0,mask.width,mask.height)
 ctx.fillStyle='#111111'
 for(let i=0;i<(ids?.count??pos.count);i+=3){
  ctx.beginPath()
  for(let j=i;j<i+3;j++){
   const k=ids?ids.getX(j):j
   ctx.lineTo((pos.getX(k)+15)*64,(8-pos.getY(k))*64)
  }
  ctx.closePath();ctx.fill()
 }
 panes=new T.CanvasTexture(mask)
}
const haze=`
vec3 segment=astraPos-cameraPosition;
float reach=min(length(segment),32.);
vec3 dir=normalize(segment);
float beamLight=0.;
float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
// Denser sampling on desktop, preserving the shaft edges on long rays.
const int taps=${coarse?44:88};
for(int i=0;i<taps;i++){
 vec3 p=cameraPosition+dir*(reach*(float(i)+jitter)/float(taps));
 vec2 w=p.xy+vec2(-.43,.47)*(9.-p.z);
 if(p.z<9. && abs(w.x)<14.88 && w.y>1. && w.y<7.91){
  
  float pane=textureLod(panes,(w+vec2(15.,-1.))/vec2(30.,7.),2.05).r;
  vec2 edge=abs(fract(w)-.5);
  float mask=(1.-smoothstep(.414,.5,max(edge.x,edge.y)))*smoothstep(.14,.32,abs(mod(w.x+2.5,5.)-2.5));
  // Broad gaps between canopy shadows outside the south windows.
  float gaps=smoothstep(.15,.92,.5+.28*sin(w.x*1.57+w.y*.55)+.31*cos(w.y*1.85-w.x*.47));
  float shafts=.075+gaps*2.6;
  beamLight+=mask*pane*shafts*(1.-smoothstep(8.65,9.,p.z));
 }
}
outgoingLight+=vec3(1.,.61,.27)*beamLight*reach*(.024/float(taps))*(.63+3.55*pow(max(dot(dir,normalize(vec3(-.43,.47,1.))),0.),5.));
`
function surface(shader){
 shader.uniforms.panes={value:panes}
 shader.vertexShader='varying vec3 astraPos;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n astraPos=(modelMatrix*vec4(transformed,1.)).xyz;')
 shader.fragmentShader='uniform sampler2D panes; varying vec3 astraPos;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',haze+'\n#include <opaque_fragment>')
 if(shader.uniforms.lightMap){
  shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_maps>',T.ShaderChunk.lights_fragment_maps.replace('lightMapTexel.rgb * lightMapIntensity','lightMapTexel.rgb * lightMapTexel.rgb * lightMapIntensity'))
 }
}
const down=new Set(),stick={x:0,y:0}
let playing=false,water,started=false
function play(v){
 playing=v;soundPlay(v);prompt.hidden=true;down.clear();stick.x=stick.y=0
 document.body.classList.toggle('play',playing)
 if(!v&&started)enter.innerHTML='Resume walk <span>→</span>'
}
enter.onclick=async()=>{
 started=true;unlock()
 if(coarse){play(true);return}
 try{await canvas.requestPointerLock()}catch{soundPlay(false);document.querySelector('#keys').textContent='Allow pointer lock, then click again.'}
}
document.addEventListener('pointerlockchange',()=>play(document.pointerLockElement===canvas))
document.querySelector('#pause').onclick=()=>play(false)
addEventListener('keydown',e=>{
 down.add(e.code)
 if(e.repeat)return
 if(e.code==='KeyE'&&playing)action()
 if(e.code==='KeyM')toggleSound()
})
addEventListener('keyup',e=>down.delete(e.code))
addEventListener('blur',()=>{down.clear();stick.x=stick.y=0})
function look(dx,dy){
 camera.rotation.y-=dx*.0021
 camera.rotation.x=T.MathUtils.clamp(camera.rotation.x-dy*.0021,-1.52,1.52)
}
addEventListener('mousemove',e=>{if(playing&&!coarse)look(e.movementX,e.movementY)})
if(coarse){
 document.querySelector('#keys').textContent='Drag left to walk  ·  Drag right to look'
 const touches=new Map()
 canvas.onpointerdown=e=>{
  if(!playing)return
  canvas.setPointerCapture(e.pointerId)
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY,left:e.clientX<innerWidth/2})
 }
 canvas.onpointermove=e=>{
  const t=touches.get(e.pointerId);if(!t||!playing)return
  if(t.left){stick.x=(e.clientX-t.x)/48;stick.y=(e.clientY-t.y)/48}
  else{look((e.clientX-t.x)*2,(e.clientY-t.y)*2);t.x=e.clientX;t.y=e.clientY}
 }
 canvas.onpointerup=canvas.onpointercancel=e=>{if(touches.get(e.pointerId)?.left)stick.x=stick.y=0;touches.delete(e.pointerId)}
}
const ladders=[[-8,-1],[9,-1],[-9,1],[7,1]]
const solids=[[0,0,12.08,6.08]]
for(let x=-15;x<=15;x+=5)for(let z of [-8.74,8.74])solids.push([x,z,.26,.26])
for(let x of [-12.5,2.5,11.96])solids.push([x,-8.65,1.72,.36])
for(let x of [-7.5,-2.5,7.5])solids.push([x,-7.95,1.95,.27],[x,-8.91,1.04,.1])
for(let z=-5;z<=5;z+=2)solids.push([12.47,z,.5,.4])
for(let [x,s] of ladders)solids.push([x,s*6.32,.34,.38])
let level='deck',climb=null,walk=0,stride=0
const doors=[],prompt=document.querySelector('#action')
const aim=new T.Raycaster(),center=new T.Vector2()
function target(){
 if(!playing||climb||level==='gallery')return
 const p=camera.position
 if(level==='deck'&&p.z < -5.96&&doors.length){
  camera.updateMatrixWorld()
  aim.setFromCamera(center,camera);aim.far=2.44
  const hit=aim.intersectObjects(doors,true)[0]
  if(hit){
   let door=hit.object
   while(!doors.includes(door))door=door.parent
   return {door,text:door.userData.open?'Close locker':'Open locker'}
  }
  // An open door is edge-on from the front. Aim into its compartment to close it.
  const ray=aim.ray
  if(ray.direction.z<-.1){
   const t=(-8.36-p.z)/ray.direction.z
   const door=doors.find(d=>d.userData.open&&Math.abs(p.x+t*ray.direction.x-d.position.x-.195)<.2)
   if(door&&t<2.44&&Math.abs(p.y+t*ray.direction.y-1)<1)return {door,text:'Close locker'}
  }
 }
 for(const [x,s] of ladders){
  const basin=level==='basin'
  if(Math.hypot(p.x-x,p.z-s*(basin?5.62:6.65))<1.38)
   return {x,s,text:basin?'Climb up':'Climb down'}
 }
}
function action(){
 const a=target()
 if(!a)return
 if(a.door){
  const d=a.door
  if(!d.userData.open&&blockedByDoor(d,camera.position.x,camera.position.z,true))return
  d.userData.open=!d.userData.open
  step('locker')
  return
 }
 climb={...a,from:camera.position.clone(),time:0,rung:-1,up:level==='basin'}
 down.clear();stick.x=stick.y=0
}
function blockedByDoor(d,x,z,sweep=false){
 const dx=x-d.position.x,dz=z-d.position.z
 if(sweep)return dx>-.21&&dz>-.21&&Math.hypot(dx,dz)<.62
 const u=Math.cos(d.rotation.y),v=-Math.sin(d.rotation.y)
 const t=T.MathUtils.clamp(dx*u+dz*v,0,.39)
 return Math.hypot(dx-t*u,dz-t*v)<.215
}
function animate(dt){
 let dirty=false
 for(const d of doors){
  const goal=d.userData.open?-1.49:0
  if(goal===d.rotation.y)continue
  d.rotation.y+=T.MathUtils.clamp(goal-d.rotation.y,-dt*3,dt*3)
  if(Math.abs(goal-d.rotation.y)<.001){d.rotation.y=goal;step('latch')}
  dirty=true
 }
 if(dirty)renderer.shadowMap.needsUpdate=true
 const a=target()
 prompt.hidden=!a
 if(a){
  const blocked=a.door&&!a.door.userData.open&&blockedByDoor(a.door,camera.position.x,camera.position.z,true)
  const label=blocked?'Step back to open':(coarse?'Tap':'[ E ]')+'  '+a.text
  if(prompt.textContent!==label)prompt.textContent=label
 }
}
prompt.onclick=action
function climbMove(dt){
 const c=climb,p=camera.position
 c.time+=dt
 const smooth=T.MathUtils.smoothstep
 const t=smooth(c.time,.68,2.29),across=smooth(c.time,.05,.81),exit=smooth(c.time,2.31,2.92)
 const y=c.up?t:1-t
 p.x=T.MathUtils.lerp(c.from.x,c.x,across)
 p.z=T.MathUtils.lerp(c.from.z,c.s*5.34,across)
 if(c.up)p.z=T.MathUtils.lerp(p.z,c.s*7.09,smooth(c.time,2.18,2.92))
 else p.z=T.MathUtils.lerp(p.z,c.s*4.97,exit)
 p.y=1.64-2*(1-y)+.023*Math.sin(t*12*Math.PI)
 if(Math.floor(t*6)>c.rung){c.rung++;step('rung')}
 if(c.time>=2.92){
  level=c.up?'deck':'basin';climb=null;stride=0
  step(c.up?'tile':'water')
 }
}
function open(x,z){
 if(level==='basin')return Math.abs(x)<11.72&&Math.abs(z)<5.71&&!ladders.some(([a,s])=>Math.abs(x-a)<.56&&z*s>5.47)
 if(level==='gallery'){
  return (x>=-14.56&&x<=14.64&&z>=-7.82&&z<=-6.91)||
   (x>=14.016&&x<=14.64&&z>=-7.82&&z<=-.28)
 }
 if(Math.abs(x)>14.69||Math.abs(z)>8.66)return false
 // Keep the lower landing accessible while preventing side entry through the handrail.
 if(x>13.46&&z<-.3&&z>-6.88&&!(x>=14.016&&x<=14.69&&z>-.91&&camera.position.z>=-.62))return false
 for(const [a,b,w,h] of solids)if(Math.abs(x-a)<w+.24&&Math.abs(z-b)<h+.24)return false
 return !doors.some(d=>(d.userData.open||d.rotation.y!==0)&&blockedByDoor(d,x,z,d.rotation.y!==-1.49))
}
function move(dt){
 animate(dt)
 if(climb){climbMove(dt);return}
 const x=+down.has('KeyD')-down.has('KeyA')+stick.x,z=+down.has('KeyS')-down.has('KeyW')+stick.y
 const speed=level==='basin'?1.38:level==='gallery'?1.88:2.55
 const pace=dt*speed/Math.max(1,Math.hypot(x,z)),a=camera.rotation.y,p=camera.position
 const dx=(Math.cos(a)*x+Math.sin(a)*z)*pace,dz=(-Math.sin(a)*x+Math.cos(a)*z)*pace
 const ox=p.x,oz=p.z
 if(open(p.x+dx,p.z))p.x+=dx
 if(open(p.x,p.z+dz))p.z+=dz
 if(level==='deck'&&p.x>=14.016&&p.z<=-.62&&oz>-.62){level='gallery';p.x=Math.min(p.x,14.64)}
 if(level==='gallery'&&p.z>-.62)level='deck'
 const height=level==='basin'?-2:level==='gallery'?3.5*T.MathUtils.clamp((-p.z-.62)/6,0,1):0
 const distance=Math.hypot(p.x-ox,p.z-oz)
 walk+=distance;stride+=distance
 if(stride>(level==='gallery'&&height<3.5 ? .33 : level==='basin' ? .62 : .8)){
  step(level==='basin'?'water':level==='gallery'?'steel':'tile');stride=0
 }
 p.y=height+1.64+.012*Math.sin(4*walk)
}

function pool(){
 const w=new Water(new T.PlaneGeometry(24,12,144,72),{
  textureWidth:768,textureHeight:512,sunDirection:sunDir,sunColor:0xffd09b,
  waterColor:0x106458,distortionScale:1.2,alpha:.77,fog:true})
 w.rotation.x=-Math.PI/2;w.position.y=-1.57
 const m=w.material;m.transparent=true;m.depthWrite=false
 // Linear gravity waves for 43 cm of water, with the analytic slope used for reflections.
 const waves=`
 vec3 ripple(vec2 p,vec2 d,float k,float a,float t){
 float phi=dot(p,d)*k-sqrt(9.81*k*tanh(.43*k))*t;
 return vec3(-d*a*k*cos(phi),a*sin(phi));}
 vec3 swell(vec2 p,float t){
 return ripple(p,vec2(.8,.6),8.,.0027,t)+ripple(p,vec2(-.6,.8),13.,.0015,t)+ripple(p,vec2(.28,-.96),24.,.0009,t)+ripple(p,vec2(.96,.28),37.,.00043,t);}
 `
 m.vertexShader=waves+m.vertexShader.replaceAll('vec4( position, 1.0 )','vec4(position.xy,position.z+swell(position.xy*vec2(1.,-1.),time).z,1.)')
 m.fragmentShader=waves+m.fragmentShader.replace(/vec4 noise = getNoise[^;]+;/,'vec4 noise=vec4(swell(worldPosition.xz,time).xy*.48,1.,1.);').replace('vec3( 0.1 )','vec3( 0.022 )')
 m.uniforms.panes={value:panes}
 m.fragmentShader='uniform sampler2D panes;\n'+m.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, alpha );','vec3 astraPos=worldPosition.xyz;\n'+haze+'\ngl_FragColor = vec4( outgoingLight, alpha );')
 w.renderOrder=2;scene.add(w);return w
}
async function start(){
 const [asset,lm]=await Promise.all([
  new GLTFLoader().loadAsync('astra.glb?v=2',e=>{if(e.total)enter.textContent='Loading  '+Math.round(e.loaded/e.total*100)+'%'}),
  new T.TextureLoader().loadAsync('light.png?v=2')])
 lm.flipY=false;lm.channel=1
 asset.scene.traverse(o=>{
  if(/^Locker_[0-9]+$/.test(o.name))doors.push(o)
  if(!o.isMesh)return
  const m=o.material
  if(m.name==='water'){o.visible=false;return}
  o.castShadow=m.name!=='glass';o.receiveShadow=true
  if(m.name==='glass'){glazing(o);m.transparent=true;m.opacity=.17;m.depthWrite=false;m.forceSinglePass=true;return}
  if(o.geometry.attributes.uv1){m.lightMap=lm;m.lightMapIntensity=13.5}
  if(m.map)m.map.anisotropy=8
  m.onBeforeCompile=surface
 })
 scene.add(asset.scene);water=pool()
 await renderer.compileAsync(scene,camera)
 renderer.render(scene,camera)
 document.querySelector('#still').hidden=true
 enter.disabled=false;enter.innerHTML='Enter pool <span>→</span>'
 let last=performance.now(),sum=0,count=0
 function tick(now){
  const dt=Math.min(.05,(now-last)/1000);last=now
  if(playing)move(dt)
  water.material.uniforms.time.value=now*.00068
  renderer.render(scene,camera)
  if(playing){
   sum+=dt;count++
   if(count===90){
    if(sum>1.85&&scale>.62){scale*=.86;resize()}
    sum=count=0
   }
  }
  requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
}
start().catch(err=>{console.error(err);enter.textContent='Load failed — reload'})

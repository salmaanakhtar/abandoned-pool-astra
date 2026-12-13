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
 ctx.fillStyle='#393939'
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
float scatter=0.;
float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
for(int i=0;i<32;i++){
 vec3 p=cameraPosition+dir*(reach*(float(i)+jitter)/32.);
 vec2 w=p.xy+vec2(-.43,.47)*(9.-p.z);
 if(p.z<9. && abs(w.x)<14.88 && w.y>1. && w.y<7.91){
  
  float pane=textureLod(panes,(w+vec2(15.,-1.))/vec2(30.,7.),1.6).r;
  vec2 edge=abs(fract(w)-.5);
  float mask=(1.-smoothstep(.414,.5,max(edge.x,edge.y)))*smoothstep(.14,.32,abs(mod(w.x+2.5,5.)-2.5));
  scatter+=mask*pane;
 }
}
outgoingLight+=vec3(1.,.59,.22)*scatter*reach*.00036*(.48+5.*pow(max(dot(dir,normalize(vec3(-.43,.47,1.))),0.),5.));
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
 playing=v;down.clear();stick.x=stick.y=0
 document.body.classList.toggle('play',playing)
 if(!v&&started)enter.innerHTML='Resume walk <span>→</span>'
}
enter.onclick=async()=>{
 started=true
 if(coarse){play(true);return}
 try{await canvas.requestPointerLock()}catch{document.querySelector('#keys').textContent='Allow pointer lock, then click again.'}
}
document.addEventListener('pointerlockchange',()=>play(document.pointerLockElement===canvas))
document.querySelector('#pause').onclick=()=>play(false)
addEventListener('keydown',e=>down.add(e.code))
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
// Deck walk, with the unguarded drop treated as a collision boundary.
const solids=[[0,0,12.08,6.08]]
for(let x=-15;x<=15;x+=5)for(let z of [-8.74,8.74])solids.push([x,z,.26,.26])
for(let x of [-12.5,2.5,12.5])solids.push([x,-8.65,1.72,.36])
for(let x of [-7.5,-2.5,7.5])solids.push([x,-7.95,1.95,.27],[x,-8.91,1.04,.1])
for(let z=-5;z<=5;z+=2)solids.push([12.47,z,.5,.4])
for(let [x,z] of [[-8,-6.32],[9,-6.32],[-9,6.32],[7,6.32]])solids.push([x,z,.34,.38])
function open(x,z){
 if(Math.abs(x)>14.69||Math.abs(z)>8.66)return false
 for(const [a,b,w,h] of solids)if(Math.abs(x-a)<w+.24&&Math.abs(z-b)<h+.24)return false
 return true
}
let walk=0
function move(dt){
 let x=+down.has('KeyD')-down.has('KeyA')+stick.x,z=+down.has('KeyS')-down.has('KeyW')+stick.y
 const pace=dt*2.55/Math.max(1,Math.hypot(x,z)),a=camera.rotation.y,p=camera.position
 const dx=(Math.cos(a)*x+Math.sin(a)*z)*pace,dz=(-Math.sin(a)*x+Math.cos(a)*z)*pace
 if(open(p.x+dx,p.z))p.x+=dx
 if(open(p.x,p.z+dz))p.z+=dz
 walk+=Math.hypot(dx,dz)
 p.y=1.64+.012*Math.sin(4*walk)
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
 w.renderOrder=2;scene.add(w);return w
}
async function start(){
 const [asset,lm]=await Promise.all([
  new GLTFLoader().loadAsync('astra.glb',e=>{if(e.total)enter.textContent='Loading  '+Math.round(e.loaded/e.total*100)+'%'}),
  new T.TextureLoader().loadAsync('light.png')])
 lm.flipY=false;lm.channel=1
 asset.scene.traverse(o=>{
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




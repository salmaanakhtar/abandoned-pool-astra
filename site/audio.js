// Web Audio foley. A stereo decay and early reflections model the tiled hall.
let ctx,bus,noise,active=false,muted=false
const button=document.querySelector('#sound')
function buffer(seconds,channels,sample){
 const b=ctx.createBuffer(channels,Math.floor(ctx.sampleRate*seconds),ctx.sampleRate)
 for(let ch=0;ch<channels;ch++){
  const data=b.getChannelData(ch)
  for(let i=0;i<data.length;i++)data[i]=sample(i/ctx.sampleRate)
 }
 return b
}
const random=()=>Math.random()*2-1
export function unlock(){
 if(!window.AudioContext)return
 if(!ctx){
  ctx=new AudioContext()
  bus=ctx.createGain();bus.gain.value=.55
  const limiter=ctx.createDynamicsCompressor()
  bus.connect(limiter);limiter.connect(ctx.destination)
  const room=ctx.createConvolver(),wet=ctx.createGain()
  room.buffer=buffer(3.2,2,t=>t<.026?0:random()*Math.exp(-2.15*t))
  wet.gain.value=.67;bus.connect(room).connect(wet).connect(limiter)
  noise=buffer(5,1,random)
  const air=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
  air.buffer=noise;air.loop=true;filter.type='bandpass';filter.frequency.value=345;filter.Q.value=.65
  gain.gain.value=.048;air.connect(filter).connect(gain).connect(bus);air.start()
  const wind=ctx.createOscillator(),depth=ctx.createGain()
  wind.frequency.value=.114;depth.gain.value=140;wind.connect(depth).connect(filter.frequency);wind.start()
  function drip(){
   if(active&&!muted){
    const pitch=650+Math.random()*640
    tone(pitch,pitch*1.75,.042,.093,0,random()*.85)
    hiss(3900,.028,.1)
   }
   setTimeout(drip,1850+Math.random()*4500)
  }
  setTimeout(drip,1400)
 }
 if(!muted)ctx.resume()
}
function sync(){
 button.textContent=muted?'Sound off':'Sound on'
 button.setAttribute('aria-pressed',String(!muted))
 if(ctx)active&&!muted?ctx.resume():ctx.suspend()
}
export function soundPlay(v){active=v;sync()}
export function toggleSound(){muted=!muted;sync()}
button.onclick=toggleSound
function play(source,output,volume,duration,delay,pan){
 const env=ctx.createGain(),position=ctx.createStereoPanner(),t=ctx.currentTime+delay
 position.pan.value=pan
 env.gain.setValueAtTime(0,t)
 env.gain.linearRampToValueAtTime(volume,t+.005)
 env.gain.exponentialRampToValueAtTime(.00005,t+duration)
 output.connect(env).connect(position).connect(bus)
 source.start(t,source.buffer?Math.random()*3:0);source.stop(t+duration+.01)
}
function tone(from,to,vol,len,delay=0,pan=0){
 const osc=ctx.createOscillator(),t=ctx.currentTime+delay
 osc.frequency.setValueAtTime(from,t);osc.frequency.exponentialRampToValueAtTime(to,t+len*.56)
 play(osc,osc,vol,len,delay,pan)
}
function hiss(freq,vol,len,delay=0,pan=0){
 const s=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
 s.buffer=noise;filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=.8
 s.connect(filter);play(s,filter,vol,len,delay,pan)
}
let foot=1
export function step(kind){
 if(!ctx||!active||muted)return
 foot*=-1
 const pan=foot*.15,k=1+random()*.07
 if(kind==='locker'){
  hiss(1100,.21,.19);tone(437,255,.024,.48);tone(876,510,.014,.42)
 }else if(kind==='latch'){
  hiss(850,.27,.15);tone(158,104,.094,.32);hiss(2900,.11,.12,.036)
 }else if(kind==='steel'){
  hiss(620,.23,.21,0,pan);tone(171*k,163*k,.085,.35,0,pan);tone(534*k,526*k,.029,.29,0,pan)
 }else if(kind==='rung'){
  hiss(910,.21,.13,0,pan)
  for(const [f,v] of [[297,.086],[823,.049],[1590,.021]])tone(f*k,f*k*.996,v,.5,0,pan)
 }else if(kind==='water'){
  hiss(470*k,.29,.42,0,pan);hiss(2300*k,.12,.48,.058,pan)
  for(let i=0;i<8;i++){
   const f=350+Math.random()*840
   tone(f,f*1.66,.016,.083,Math.random()*.24,random()*.3)
  }
 }else{
  tone(132*k,54,.128,.16,0,pan)
  hiss(350*k,.26,.15,0,pan);hiss(2200*k,.081,.18,.048,pan)
 }
}

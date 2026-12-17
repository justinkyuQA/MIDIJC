export const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
export const noteName=n=>names[n%12]+(Math.floor(n/12)-1);
export const pitchToMidi=f=>Math.round(69+12*Math.log2(f/440));
export function measure(x, rate) {
  let sq=0,peak=0;
  for(const v of x){sq+=v*v;peak=Math.max(peak,Math.abs(v));}
  const rms=Math.sqrt(sq/x.length);
  if(rms<.007)return {n:null,rms,peak};
  const max=Math.min(Math.floor(rate/65), x.length>>1), min=Math.floor(rate/1350), len=x.length-max;
  const curve=new Float32Array(max+1); curve[0]=1;
  let sum=0, chosen=0;
  for(let lag=1;lag<=max;lag++){
    let d=0;
    for(let i=0;i<len;i++){const delta=x[i]-x[i+lag];d+=delta*delta;}
    sum+=d;curve[lag]=sum?d*lag/sum:1;
    if(lag>min+1&&curve[lag-1]<.19&&curve[lag]>=curve[lag-1]&&curve[lag-2]>curve[lag-1]){chosen=lag-1;break;}
  }
  if(!chosen)return {n:null,rms,peak};
  const a=curve[chosen-1], b=curve[chosen], c=curve[chosen+1], denom=a+c-2*b;
  const lag=chosen+(denom?Math.max(-.5,Math.min(.5,(a-c)/(2*denom))):0);
  const n=pitchToMidi(rate/lag);
  return {n:n>=24&&n<=98?n:null,rms,peak};
}
export class Tracker{
  constructor(start,end){this.start=start;this.end=end;this.active=null;this.candidate=null;this.seen=0;this.gap=0;this.last=0;this.previous=0}
  step({n,rms}, t) {
    if(n===null){
      this.candidate=null;this.seen=0;
      if(++this.gap>=3)this.finish(t-.02);
      this.previous=rms;return;
    }
    this.gap=0;
    if(n!==this.candidate){this.candidate=n;this.seen=1;this.since=t;}else this.seen++;
    const accent=this.active?.n===n&&t-this.last>.11&&this.previous<.13*rms&&rms>.025;
    if((this.seen===2&&this.active?.n!==n)||accent){
      const at=accent?t:this.since;
      this.finish(at);
      this.active={n,t:at,v:Math.max(35,Math.min(127,Math.round(50+rms*260)))};
      this.last=at;this.start(this.active);
    }
    this.previous=rms;
  }
  finish(t){if(this.active){this.end({...this.active,d:Math.max(.04,t-this.active.t)});this.active=null;}}
}
export function scanAudio(buffer, channel=0) {
  const x=buffer.getChannelData(Math.min(channel,buffer.numberOfChannels-1));
  const stride=Math.max(1, Math.floor(buffer.sampleRate/11000)), rate=buffer.sampleRate/stride;
  const size=Math.round(rate*.037), hop=Math.round(rate*.012);
  const frame=new Float32Array(size), out=[];
  const tracker=new Tracker(()=>{},n=>out.push(n));
  for(let at=0;at+size*stride<=x.length;at+=hop*stride){
    for(let j=0;j<size;j++){let v=0;for(let k=0;k<stride;k++)v+=x[at+j*stride+k];frame[j]=v/stride;}
    tracker.step(measure(frame,rate),at/buffer.sampleRate);
  }
  tracker.finish(buffer.duration);
  return out;
}
const vlq=x=>{const b=[x&127];while((x>>=7)>0)b.unshift((x&127)|128);return b};
const be=(x,n)=>Array.from({length:n},(_,i)=>(x>>>((n-1-i)*8))&255);
export function midiFile(notes,map,bass=false){
  const stream=[];
  const tick=t=>Math.round(Math.max(t,0)*960);
  for(const {n,t,d,v} of notes){
    const pad=map.find(p=>p.pc===n%12);
    stream.push([tick(t),0x90,n,v],[Math.max(tick(t)+1,tick(t+d)),0x80,n,0]);
    if(pad)stream.push([tick(t),0x99,pad.drum,v],[tick(t+.07),0x89,pad.drum,0]);
    if(bass){const lo=Math.max(24,n-12);stream.push([tick(t),0x91,lo,v],[tick(t+d),0x81,lo,0]);}
  }
  stream.sort((a,b)=>a[0]-b[0]||(a[1]&0xf0)-(b[1]&0xf0));
  let last=0;const track=[0,255,81,3,7,161,32];
  for(const [t,...event] of stream){track.push(...vlq(t-last),...event);last=t;}
  track.push(0,255,47,0);
  return Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,...be(track.length,4),...track]);
}

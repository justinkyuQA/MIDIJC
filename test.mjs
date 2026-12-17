import {test} from 'node:test';
import assert from 'node:assert/strict';
import {measure,scanAudio,midiFile,Tracker} from './engine.mjs';
const R=48000;
function synth(freqs){
 const length=Math.round(R*.3), x=new Float32Array(length*freqs.length);
 freqs.forEach((f,k)=>{if(f)for(let i=0;i<length;i++){const t=i/R;if(t<.23)x[k*length+i]=.26*Math.sin(t*2*Math.PI*f)+.075*Math.sin(t*4*Math.PI*f);}});
 return {sampleRate:R,numberOfChannels:1,duration:x.length/R,getChannelData:()=>x};
}
test('single notes across range',()=>{
 const events=scanAudio(synth([82.4069,164.8138,196,220,440]));
 assert.deepEqual(events.map(x=>x.n),[40,52,55,57,69]);
 events.forEach((x,i)=>{assert.ok(Math.abs(x.t-i*.3)<.04);assert.ok(x.d>.16);});
});
test('silence and repeated pick after gap',()=>{
 assert.deepEqual(scanAudio(synth([0,0])),[]);
 assert.deepEqual(scanAudio(synth([220,220,0,220])).map(n=>n.n),[57,57,57]);
 assert.equal(measure(new Float32Array(432),12000).n,null);
});
test('held note does not duplicate, new stable pitch closes old note',()=>{
 const a=[];const tr=new Tracker(()=>{},n=>a.push(n));
 for(let i=0;i<30;i++)tr.step({n:i<15?52:55,rms:.15},i*.012);
 tr.finish(.36);assert.deepEqual(a.map(n=>n.n),[52,55]);
});
test('MIDI header, track bytes, note-on channels and end marker',()=>{
 const events=scanAudio(synth([164.81]));
 const b=Buffer.from(midiFile(events,[{pc:4,drum:36}],true));
 assert.equal(b.toString('ascii',0,4),'MThd');assert.equal(b.readUInt16BE(12),480);
 assert.equal(b.toString('ascii',14,18),'MTrk');assert.equal(b.readUInt32BE(18),b.length-22);
 for(const [status,n] of [[0x90,52],[0x99,36],[0x91,40]])assert.notEqual(b.indexOf(Buffer.from([status,n])), -1);
 assert.deepEqual([...b.subarray(-4)],[0,255,47,0]);
});

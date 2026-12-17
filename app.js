import {names,noteName,Tracker,scanAudio,midiFile} from './engine.mjs';
const $=id=>document.getElementById(id);
const presets=[{label:'Kick',pc:4,drum:36},{label:'Snare',pc:7,drum:38},{label:'Hat',pc:9,drum:42}];
try{const saved=JSON.parse(localStorage.getItem('midijc-map'));if(Array.isArray(saved)&&saved.length===3&&saved.every(n=>Number.isInteger(n)&&n>=0&&n<12))presets.forEach((p,i)=>p.pc=saved[i]);}catch{}
const msg=s=>$('state').textContent=s;
let ctx,stream,node,source,mute,tracker,sounds,notes=[],t=0,starting=false,busy=false,lastMode='quiet',playing=false;
async function audio(){ctx??=new AudioContext();await ctx.resume();return ctx;}
function tone(f,end,when,d,amp,type='sine'){
  const o=ctx.createOscillator(),g=ctx.createGain();o.type=type; o.frequency.setValueAtTime(f,when);
  o.frequency.exponentialRampToValueAtTime(end,when+d*.7);
  g.gain.setValueAtTime(amp,when);g.gain.exponentialRampToValueAtTime(.001,when+d);
  o.connect(g).connect(ctx.destination);o.start(when);o.stop(when+d+.01);
}
function drum(i,when){
  if(i===0){tone(130,45,when,.18,.42);return;}
  const d=i===1?.15:.064;
  sounds??=ctx.createBuffer(1,Math.round(ctx.sampleRate*.2),ctx.sampleRate);
  if(!sounds.ready){const v=sounds.getChannelData(0);for(let j=0;j<v.length;j++)v[j]=2*Math.random()-1;sounds.ready=true;}
  const src=ctx.createBufferSource(),g=ctx.createGain(),f=ctx.createBiquadFilter();
  src.buffer=sounds;f.type='highpass';f.frequency.value=i===1?950:6500;
  g.gain.setValueAtTime(i===1?.3:.23,when);g.gain.exponentialRampToValueAtTime(.001,when+d);
  src.connect(f).connect(g).connect(ctx.destination);src.start(when);src.stop(when+d);
  if(i===1)tone(175,110,when,.065,.13);
}
const hit=n=>presets.findIndex(p=>p.pc===n%12);
const freq=n=>440*2**((n-69)/12);
function monitor(v,at=ctx.currentTime+.009,mode=$('mode').value){
  if(mode==='quiet')return;
  const i=hit(v.n);
  if(i>=0){drum(i,at);if(at-ctx.currentTime<.05){const e=$('pad'+i);e.classList.add('hit');setTimeout(()=>e.classList.remove('hit'),125);}}
  if(mode==='both'){const f=freq(Math.max(24,v.n-12));tone(f,f,at,Math.min(v.d??.2,.8),.13,'triangle');}
}
function render(){
  $('count').textContent=notes.length+' notes';
  for(const id of ['play','export','clear'])$(id).disabled=!notes.length||starting||busy||!!stream||playing;
  for(const id of ['scan','source','channel','record','demo','import'])$(id).disabled=starting||busy||!!stream||playing;
  $('stop').disabled=!stream;
  const list=$('notes');list.replaceChildren();
  notes.slice(0,160).forEach((n,i)=>{
    const li=document.createElement('li'),button=document.createElement('button');
    li.textContent=noteName(n.n)+' · '+n.t.toFixed(2)+' s · '+Math.round(n.d*1000)+' ms';
    button.textContent='Delete';button.disabled=!!stream||busy||playing;button.setAttribute('aria-label','Delete note '+(i+1));
    button.onclick=()=>{notes.splice(i,1);render()};li.append(button);list.append(li);
  });
  if(notes.length>160){const li=document.createElement('li');li.textContent='Showing 160 notes; export includes the entire take.';list.append(li);}
}
for(const [i,p] of presets.entries()){
  const div=document.createElement('div');div.className='pad';
  const key=document.createElement('button');key.textContent=p.label;key.id='pad'+i;key.onclick=async()=>{await audio();drum(i,ctx.currentTime+.01);};
  const select=document.createElement('select');select.setAttribute('aria-label',p.label+' pitch class');
  names.forEach((n,j)=>select.add(new Option(n,String(j))));select.value=p.pc;
  select.onchange=()=>{p.pc=Number(select.value);try{localStorage.setItem('midijc-map',JSON.stringify(presets.map(p=>p.pc)));}catch{}};
  div.append(key,select);$('pads').append(div);
}
async function devices(){const id=$('source').value;
  const all=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'&&d.deviceId&&d.deviceId!=='default');
  $('source').replaceChildren(new Option('Default mic or interface','default'));
  all.forEach((d,i)=>$('source').add(new Option(d.label||'Input '+(i+1),d.deviceId)));
  if(all.some(d=>d.deviceId===id))$('source').value=id;
}
function getInput(id){
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Microphone access needs HTTPS or localhost and a supported browser.');
  return navigator.mediaDevices.getUserMedia({audio:{...(id!=='default'?{deviceId:{exact:id}}:{}),echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
}
const error=e=>e.name==='NotAllowedError'?'Input permission was denied. Allow mic access in site settings and retry.':e.name==='NotFoundError'?'No audio input found. Connect the interface or select the built-in mic.':e.message;
$('scan').onclick=async()=>{if(starting||stream||busy)return;busy=true;render();let probe;try{probe=await getInput('default');await devices();msg('Choose your input, then tap Record.');}catch(e){msg(error(e));}finally{probe?.getTracks().forEach(x=>x.stop());busy=false;render();}};
function disconnect(){
  if(node)node.port.onmessage=null;
  node?.disconnect();source?.disconnect();mute?.disconnect();
  stream?.getTracks().forEach(x=>x.stop());
  stream=node=source=mute=null;
  $('pitch').textContent='···';$('level').value=0;
}
$('record').onclick=async()=>{
  if(starting||stream||playing)return;
  if(notes.length&&!confirm('Replace the current take?'))return;
  starting=true;render();msg('Waiting for audio input…');
  try{
    await audio();await ctx.audioWorklet.addModule('./worklet.js');
    stream=await getInput($('source').value);
    source=ctx.createMediaStreamSource(stream);
    node=new AudioWorkletNode(ctx,'midijc-analysis',{processorOptions:{channel:Number($('channel').value)}});
    mute=ctx.createGain();mute.gain.value=0;
    notes=[];t=0;lastMode=$('mode').value;
    tracker=new Tracker(n=>{monitor(n);$('pitch').textContent=noteName(n.n);},n=>notes.push(n));
    let nextMeter=0;
    node.port.onmessage=({data:v})=>{if(!stream)return;t=v.t;tracker.step(v,t);
      if(t>=nextMeter){$('level').value=v.peak;nextMeter=t+.05;}
      if(t>180)stopTake();
    };
    stream.getAudioTracks()[0]?.addEventListener('ended',()=>{if(stream)stopTake();},{once:true});
    source.connect(node).connect(mute).connect(ctx.destination);
    devices().catch(()=>{});msg('Recording notes locally. Tap Stop when done.');
  }catch(e){disconnect();msg(error(e));}
  finally{starting=false;render();}
};
function stopTake(){
  if(!stream)return;
  tracker.finish(t+.025);disconnect();render();
  msg(notes.length?'Take ready. Play, trim stray notes, or save MIDI.':'No stable pitches found. Check the meter and play one clean note at a time.');
}
$('stop').onclick=stopTake;
$('demo').onclick=()=>{
  if(notes.length&&!confirm('Replace the current take?'))return;
  notes=[52,55,57,52,55,57,55,52].map((n,i)=>({n,t:i*.25,v:96,d:.17}));lastMode='both';msg('Demo loaded. Try Play or Save MIDI.');render();
};
$('import').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  if(notes.length&&!confirm('Replace the current take?'))return;
  if(file.size>28*1024*1024){msg('Pick a clip under 28 MB.');return;}
  busy=true;render();msg('Reading the clip locally…');
  try{
    await audio();
    const data=await ctx.decodeAudioData(await file.arrayBuffer());
    if(data.duration>45)throw Error('Trim the file to 45 seconds or less for this prototype.');
    await new Promise(requestAnimationFrame);notes=scanAudio(data,Number($('channel').value));
    lastMode=$('mode').value;
    msg(notes.length?'Clip converted. Play or save MIDI.':'No stable notes found.');
  }catch(e){msg(error(e));}finally{busy=false;render();}
};
$('play').onclick=async()=>{
  if(playing||stream||!notes.length)return;
  playing=true;render();
  try{
    await audio();
    const base=ctx.currentTime+.04;let end=0;
    for(const n of notes){const at=base+n.t,f=freq(n.n),d=Math.min(n.d,.95);
      if(lastMode==='quiet'||(lastMode==='pads'&&hit(n.n)<0))tone(f,f,at,d,.14,'triangle');
      else monitor(n,at,lastMode);
      end=Math.max(end,n.t+d);
    }
    msg('Playing take…');setTimeout(()=>{playing=false;msg('Take ready.');render();},(end+.1)*1000);
  }catch(e){playing=false;msg(error(e));render();}
};
$('export').onclick=()=>{
  const b=midiFile(notes,presets,lastMode==='both'), url=URL.createObjectURL(new Blob([b],{type:'audio/midi'}));
  const a=document.createElement('a');a.href=url;a.download='MIDIJC-take.mid';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);msg('MIDI download started.');
};
$('clear').onclick=()=>{notes=[];render();msg('Take cleared.');};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
devices().catch(()=>{});render();

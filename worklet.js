import {measure} from './engine.mjs';
class InputAnalysis extends AudioWorkletProcessor{
  constructor(options){super();this.channel=options.processorOptions.channel;this.stride=Math.max(1,Math.floor(sampleRate/11000));this.rate=sampleRate/this.stride;this.window=Math.round(this.rate*.037);this.hop=Math.round(this.rate*.012);this.buf=new Float32Array(this.window);this.view=new Float32Array(this.window);this.at=0;this.total=0;this.acc=0;this.phase=0;this.clock=currentFrame;}
  process(inputs){const x=inputs[0]?.[this.channel]??inputs[0]?.[0];if(!x)return true;
    for(let i=0;i<x.length;i++){
      this.acc+=x[i];
      if(++this.phase!==this.stride)continue;
      this.buf[this.at]=this.acc/this.stride;this.phase=0;this.acc=0;
      this.at=(this.at+1)%this.window;
      const total=++this.total;
      if(total>=this.window&&total%this.hop===0){
        for(let k=0;k<this.window;k++)this.view[k]=this.buf[(this.at+k)%this.window];
        this.port.postMessage({...measure(this.view,this.rate),t:Math.max(0,(currentFrame+i-this.clock-this.window*this.stride)/sampleRate)});
      }
    }return true;
  }
}
registerProcessor('midijc-analysis',InputAnalysis);

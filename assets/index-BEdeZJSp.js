(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))t(e);new MutationObserver(e=>{for(let n of e)if(n.type===`childList`)for(let e of n.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&t(e)}).observe(document,{childList:!0,subtree:!0});function t(e){var t;if(e.ep)return;e.ep=!0;let n=(t={},e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t);fetch(e.href,n).catch(()=>{})}})();var ee=e=>e.replace(/[\\/:*?"<>|\u0000-\u001f]/g,` `).replace(/\s+/g,` `).trim().replace(/^\.+/,``).slice(0,80).trim()||`Untitled`,at=Uint32Array.from({length:256},(e,t)=>{for(let e=0;e<8;e++)t=t&1?0xedb88320^t>>>1:t>>>1;return t>>>0});function rn(e,t=0){let n=~t;for(let t=0;t<e.length;t++)n=at[(n^e[t])&255]^n>>>8;return~n>>>0}async function an(e){let t=0;for(let n=0;n<e.size;n+=4e6)t=rn(new Uint8Array(await e.slice(n,n+4e6).arrayBuffer()),t);return t}function i(e,t=new Date){let n=t.getHours()<<11|t.getMinutes()<<5|t.getSeconds()>>1,r=Math.max(0,t.getFullYear()-1980)<<9|t.getMonth()+1<<5|t.getDate(),i=[],a=[],o=0,s=0;for(let t of e){let e=new TextEncoder().encode(t.name),c=i=>{let a=new DataView(new ArrayBuffer((i?46:30)+e.length)),s=0,c=e=>{a.setUint16(s,e,!0),s+=2},l=e=>{a.setUint32(s,e,!0),s+=4};return l(i?33639248:67324752),i&&c(20),c(20),c(2048),c(0),c(n),c(r),l(t.crc),l(t.data.size),l(t.data.size),c(e.length),c(0),i&&(c(0),c(0),c(0),l(0),l(o)),new Uint8Array(a.buffer).set(e,s),a.buffer},l=c(!1),u=c(!0);i.push(l,t.data),a.push(u),o+=l.byteLength+t.data.size,s+=u.byteLength}if(o+s>0xffffffff)throw Error(`more than 4 GB does not fit into one ZIP file`);let c=new DataView(new ArrayBuffer(22));return c.setUint32(0,0x6054b50,!0),c.setUint16(8,e.length,!0),c.setUint16(10,e.length,!0),c.setUint32(12,s,!0),c.setUint32(16,o,!0),new Blob([...i,...a,c.buffer],{type:`application/zip`})}async function a(e){let t=()=>Error(`this is not a complete ZIP file`),n=Math.max(0,e.size-65557),r=new DataView(await e.slice(n).arrayBuffer()),i=r.byteLength-22;for(;i>=0&&r.getUint32(i,!0)!==0x6054b50;)i--;if(i<0)throw t();let a=r.getUint16(i+10,!0),o=r.getUint32(i+12,!0),s=r.getUint32(i+16,!0),c=new DataView(await e.slice(s,s+o).arrayBuffer()),l=new Map;for(let n=0,r=0;n<a;n++){if(r+46>c.byteLength||c.getUint32(r,!0)!==33639248)throw t();let n=c.getUint16(r+10,!0),i=c.getUint32(r+16,!0),a=c.getUint32(r+20,!0),o=c.getUint16(r+28,!0),s=c.getUint16(r+30,!0)+c.getUint16(r+32,!0),u=c.getUint32(r+42,!0),d=new TextDecoder().decode(new Uint8Array(c.buffer,r+46,o));r+=46+o+s,l.set(d,async()=>{let t=new DataView(await e.slice(u,u+30).arrayBuffer()),r=u+30+t.getUint16(26,!0)+t.getUint16(28,!0),o=e.slice(r,r+a);if(n===8)o=await new Response(o.stream().pipeThrough(new DecompressionStream(`deflate-raw`))).blob();else if(n!==0)throw Error(`"${d}" is packed in an unknown way`);let s=await o.arrayBuffer();if(rn(new Uint8Array(s))!==i)throw Error(`"${d}" is damaged`);return s})}return l}async function o(e,t,n){let r=[],a=[];for(let[e,i]of t.entries()){if(i.demo){a.push(i);continue}let t=await n(i.id);if(!t)throw Error(`the audio of "${i.name}" is missing from storage`);let o=`loops/${String(e+1).padStart(2,`0`)} ${ee(i.file??i.name)}`,s=new Blob([t]);r.push({name:o,data:s,crc:await an(s)}),a.push({...i,path:o})}let o=new Blob([JSON.stringify({app:`loopsketch`,format:1,project:e,samples:a})]);return i([{name:`project.json`,data:o,crc:await an(o)},...r])}async function s(e,t,n,r){let i=await a(e),o=i.get(`project.json`),s=o&&JSON.parse(new TextDecoder().decode(await o()));if(s?.app!==`loopsketch`||!s.project?.tracks)throw Error(`this is not a Sketcher 27 backup`);if(s.format!==1)throw Error(`this backup was made by a newer version of Sketcher 27`);let c=new Map,l=[],u=e=>JSON.stringify([e.frames,e.bytes,e.auto,e.manual]);for(let{path:e,...n}of s.samples){let a=t.find(e=>u(e)===u(n)&&(e.id===n.id||(e.file??e.name)===(n.file??n.name)));if(a){c.set(n.id,a.id);continue}let o=e?i.get(e):void 0;if(!n.demo&&!o)throw Error(`the audio of "${n.name}" is missing from the backup`);o&&await o();let s=t.some(e=>e.id===n.id)?r():n.id;c.set(n.id,s),l.push({s:{...n,id:s},read:o})}for(let e of l)await n(e.s,await e.read?.());let d=s.project;return{added:l.map(e=>e.s),project:{...d,id:r(),updated:Date.now(),keyFrom:d.keyFrom?c.get(d.keyFrom)??null:d.keyFrom,tracks:d.tracks.map(e=>e&&c.has(e.sample)?{...e,sample:c.get(e.sample)}:null)}}}var c=new URL(`player.worklet-iQHkeUkh.js`,import.meta.url).href,l=(e,t)=>t+4<=e.byteLength?String.fromCharCode(e.getUint8(t),e.getUint8(t+1),e.getUint8(t+2),e.getUint8(t+3)):``;function u(e){let t=new DataView(e),n=l(t,0);return(n===`RIFF`||n===`RF64`)&&l(t,8)===`WAVE`?`wav`:n===`FORM`&&/^AIF[FC]$/.test(l(t,8))?`aiff`:n.startsWith(`ID3`)||t.byteLength>2&&t.getUint8(0)===255&&(t.getUint8(1)&230)==226?`mp3`:`other`}function d(e){let t=new DataView(e),n=0,r=0,i=0,a=0,o=`NONE`,s=-1,c=0;for(let e=12;e+8<=t.byteLength;){let u=l(t,e),d=t.getUint32(e+4),f=e+8;u===`COMM`&&f+18<=t.byteLength?(n=t.getUint16(f),r=t.getUint32(f+2),i=t.getUint16(f+6),a=Math.round((t.getUint32(f+10)*2**32+t.getUint32(f+14))*2**((t.getUint16(f+8)&32767)-16446)),l(t,8)===`AIFC`&&(o=l(t,f+18))):u===`SSND`&&f+8<=t.byteLength&&(s=f+8+t.getUint32(f),c=Math.min(t.byteLength,f+d)),e=f+d+(d&1)}let u=/^fl(32|64)$/i.test(o);if(!n||!a||s<0||!(u||[`NONE`,`twos`,`sowt`].includes(o)))return null;let d=o===`sowt`,f=u?o.endsWith(`64`)?8:4:Math.ceil(i/8);if(f<1||!u&&f>4||(r=Math.min(r,Math.floor((c-s)/(f*n))))<1)return null;let p=u?e=>f===8?t.getFloat64(e):t.getFloat32(e):f===1?e=>t.getInt8(e)/128:f===2?e=>t.getInt16(e,d)/32768:f===4?e=>t.getInt32(e,d)/0x80000000:e=>(d?t.getInt8(e+2)<<16|t.getUint8(e+1)<<8|t.getUint8(e):t.getInt8(e)<<16|t.getUint8(e+1)<<8|t.getUint8(e+2))/8388608;return{channels:Array.from({length:Math.min(2,n)},(e,t)=>{let i=new Float32Array(r);for(let e=0;e<r;e++)i[e]=p(s+(e*n+t)*f);return i}),sampleRate:a}}var f=48e3,p=e=>new Promise(t=>setTimeout(t,e)),m=class{tracks;onState=()=>{};onContext=()=>{};ctx=null;node=null;constructor(e){this.tracks=e}get alive(){return!!this.node}get contextState(){return this.ctx?.state??`none`}async ensure(){let e=navigator.audioSession;if(e)try{e.type=`playback`}catch{}if(this.ctx&&this.node){if(this.contextState===`running`||(await Promise.race([this.ctx.resume().catch(()=>{}),p(800)]),this.contextState===`running`))return!1;this.discard()}let t=new AudioContext({sampleRate:f,latencyHint:`interactive`});this.ctx=t;let n=t.resume().catch(()=>{});t.onstatechange=()=>{this.ctx===t&&this.onContext(t.state)};try{await t.audioWorklet.addModule(c);let e=new AudioWorkletNode(t,`loop-player`,{numberOfInputs:0,outputChannelCount:[2],processorOptions:{tracks:this.tracks}});e.port.onmessage=e=>this.onState(e.data),e.connect(t.destination),this.node=e,await Promise.race([n,p(1500)])}catch(e){throw this.discard(),e}return!0}loopRaw(e){if(!this.ctx)return null;let t=this.ctx.createBufferSource();t.buffer=this.ctx.createBuffer(e.length,e[0].length,f),e.forEach((e,n)=>t.buffer.copyToChannel(e,n)),t.loop=!0;let n=new GainNode(this.ctx,{gain:.5});return t.connect(n).connect(this.ctx.destination),t.start(),t}async resume(){await this.ctx?.resume().catch(()=>{})}send(e){let t=e.type===`update`?e.update.loops.flatMap(e=>e?.channels.map(e=>e.buffer)??[]):[];this.node?.port.postMessage(e,t)}discard(){this.node?.disconnect(),this.ctx&&(this.ctx.onstatechange=null,this.ctx.close().catch(()=>{})),this.ctx=null,this.node=null}},e=class{worker;next=0;waiting=new Map;constructor(e){this.worker=e,e.onmessage=e=>{let t=this.waiting.get(e.data.id);this.waiting.delete(e.data.id),e.data.error?t?.fail(Error(e.data.error)):t?.ok(e.data.result)},e.onerror=()=>{this.waiting.forEach(e=>e.fail(Error(`Audio worker failed`))),this.waiting.clear()}}run(e){let t=this.next++;return new Promise((n,r)=>{this.waiting.set(t,{ok:n,fail:r}),this.worker.postMessage({id:t,job:e})})}},te=new e(new function(e){return new Worker(new URL(`stretch.worker-BasEqAWB.js`,import.meta.url).href,{name:e?.name})}),ne=new e(new function(e){return new Worker(new URL(`analyze.worker-DSined71.js`,import.meta.url).href,{name:e?.name})}),re=(e,t)=>new OfflineAudioContext(e,t,f);async function ie(e){let t,n=u(e)===`mp3`?function(e){let t=new DataView(e),n=0;l(t,0).startsWith(`ID3`)&&t.byteLength>10&&(n=10+((t.getUint8(6)&127)<<21|(t.getUint8(7)&127)<<14|(t.getUint8(8)&127)<<7|t.getUint8(9)&127));for(let e=Math.min(t.byteLength-4,n+4096);n<e;n++){let e=t.getUint32(n);if(e>>>21!=2047)continue;let r=e>>>19&3,i=e>>>17&3,a=e>>>10&3;if(r===1||i!==1||a===3)continue;let o=r===3,s=(e>>>6&3)==3,c=[44100,48e3,32e3][a]/(o?1:r===2?2:4),u=n+4+(o?s?17:32:s?9:17);if(!/^(Xing|Info)$/.test(l(t,u)))return null;let d=t.getUint32(u+4);if(!(d&1))return null;let f=t.getUint32(u+8),p=u+8+4+(d&2?4:0)+(d&4?100:0)+(d&8?4:0);if(p+24>t.byteLength||!/^(LAME|Lavf|Lavc)/.test(l(t,p)))return null;let m=t.getUint8(p+21)<<16|t.getUint8(p+22)<<8|t.getUint8(p+23);return{total:f*(o?1152:576),delay:m>>12,padding:m&4095,sampleRate:c}}return null}(e):null;try{t=await re(2,1).decodeAudioData(e.slice(0))}catch(n){let r=u(e)===`aiff`?d(e):null;if(!r)throw n;let i=re(r.channels.length,Math.round(r.channels[0].length*f/r.sampleRate)),a=i.createBufferSource();a.buffer=i.createBuffer(r.channels.length,r.channels[0].length,r.sampleRate),r.channels.forEach((e,t)=>a.buffer.copyToChannel(e,t)),a.connect(i.destination),a.start(),t=await i.startRendering()}let r=Array.from({length:Math.min(2,t.numberOfChannels)},(e,n)=>t.getChannelData(n).slice());return n?function(e,t,n){let r=t/n.sampleRate,i=Math.round((n.total-n.delay-n.padding)*r),a=e[0].length;if(i<=0||a-i<300*r)return e;let o=Math.round((n.delay+529)*r);return o+i>a+1200*r?e:e.map(e=>e.slice(o,o+i))}(r,f,n):r}function ae(e){return new Worker(new URL(`export.worker-0crazkcQ.js`,import.meta.url).href,{name:e?.name})}var oe=e=>Math.min(200,Math.max(60,Math.round(e*100)/100)),se=(e,t)=>240*t/e,ce=(e,t,n)=>Math.round(e*se(t,n)),le=(e,t,n)=>240*n*t/e,ue=class{taps=[];tap(e){if(this.taps.length&&e-this.taps[this.taps.length-1]>2e3&&(this.taps=[]),this.taps.push(e),this.taps.length>8&&this.taps.shift(),this.taps.length<3)return null;let t=this.taps[this.taps.length-1]-this.taps[0];return oe(Math.round(6e4*(this.taps.length-1)/t))}},de={min:30,max:300},et=e=>Math.min(128,Math.max(1,Math.round(e)));function tt(e,t,n,r){let i=t.bpm??(e.bpmFrom===`name`?e.bpm:void 0);if(t.bars&&!i)return{bars:t.bars,bpm:le(n,t.bars,r),frames:n};let a=i??e.bpm,o=t.bars??function(e,t,n){let r=t/se(e,n),i=Math.round(r);return et(i-r<=.12&&i>=1?i:Math.floor(r))}(a,n,r),s=Math.round(o*se(a,r));return Math.abs(s-n)<r*.01?{bars:o,bpm:a,frames:n}:{bars:o,bpm:a,frames:s}}function nt(e,t,n){if(e[0].length===t)return e;let r=Math.min(t,e[0].length),i=Math.min(r,Math.round(n*.004));return e.map(e=>{let n=new Float32Array(t);n.set(e.subarray(0,r));for(let e=0;e<i;e++)n[r-1-e]*=e/i;return n})}var rt=5e8,it=(e,t)=>[e.sample,e.fit.bars,e.fit.frames,e.type,e.shift,t].join(`|`),t=class{tracks;bpm=120;click=!1;state={playing:!1,bar:0,beat:0,swapping:!1};rendering;onChange=()=>{};onState=()=>{};onMessage=()=>{};plan={bars:32,rows:[],loop:null};voices;fx=new Map;rawPreview=null;out;sent;ready;sentBpm=0;working=null;timer=0;starting=!1;constructor(e){this.tracks=e,this.voices=Array(e).fill(null),this.rendering=Array(e).fill(!1),this.sent=Array(e).fill(``),this.ready=Array(e).fill(null),this.out=new m(e),this.out.onState=e=>{let t=this.state;(e.playing!==t.playing||e.bar!==t.bar||e.beat!==t.beat)&&(this.state=e,this.onState())},this.out.onContext=e=>{this.state.playing&&(this.onMessage(e===`running`?``:`Audio was interrupted. Tap Continue.`),this.onState())},document.addEventListener(`visibilitychange`,()=>{!document.hidden&&this.interrupted&&this.out.resume()})}get interrupted(){return this.state.playing&&this.out.contextState!==`running`}setBpm(e){this.bpm=e,this.soon(250)}setClick(e){this.click=e,this.out.send({type:`click`,on:e})}setVoice(e,t,n=0){this.voices[e]=t,this.sendGain(e),this.soon(n)}setGain(e,t){let n=this.voices[e];n&&(n.gain=t,this.sendGain(e))}setPlan(e){this.plan=e,this.out.send({type:`plan`,plan:e})}setFx(e,t){this.fx.set(e,t),this.out.send({type:`fx`,track:e,fx:t})}halt(){this.state.playing&&this.out.send({type:`stop`})}jump(e){this.out.send({type:`jump`,bar:e})}playRaw(e){this.stopRaw(),this.rawPreview=this.out.loopRaw(e)}stopRaw(){this.rawPreview?.stop(),this.rawPreview=null}async prepare(){await this.out.ensure()&&(this.sent.fill(``),this.sentBpm=0,this.voices.forEach((e,t)=>this.sendGain(t)),this.out.send({type:`click`,on:this.click}),this.out.send({type:`plan`,plan:this.plan}),this.fx.forEach((e,t)=>this.out.send({type:`fx`,track:t,fx:e})))}async toggle(e){if(this.starting)return;if(this.state.playing&&!this.interrupted)return this.out.send({type:`stop`});let t=this.interrupted;this.starting=!0;try{let n=this.state.bar;if(await this.prepare(),t&&this.sentBpm)return;t&&(e=n),this.stopRaw(),this.onMessage(``),clearTimeout(this.timer),await this.render(),this.out.send({type:`play`,bar:e})}catch(e){this.onMessage(`Audio could not start: ${e instanceof Error?e.message:e}`)}finally{this.starting=!1}}sendGain(e){let t=this.voices[e];t&&this.out.send({type:`gain`,track:e,left:t.gain[0],right:t.gain[1]})}soon(e){clearTimeout(this.timer),this.timer=window.setTimeout(()=>void this.render(),e)}fresh(e){let t=this.voices[e];if(!t)return!0;let n=it(t,this.bpm);return this.sent[e]===n||this.ready[e]?.key===n}render(){return this.working??=this.work().finally(()=>{this.working=null,this.rendering.fill(!1),this.onChange()})}async work(){try{for(let e;(e=this.voices.findIndex((e,t)=>!this.fresh(t)))>=0;){if(this.voices.reduce((e,t)=>e+(t?ce(t.fit.bars,this.bpm,48e3)*4*t.source.length:0),0)>rt)return this.onMessage(`These loops are too long to play together on an iPhone. Shorten or remove one.`);let t=this.voices[e],n=this.bpm,r=it(t,n);this.ready[e]=null,this.rendering.fill(!1)[e]=!0,this.onChange();let i=await te.run({channels:nt(t.source,t.fit.frames,f),sourceFrames:t.fit.frames,outFrames:ce(t.fit.bars,n,f),character:t.type,shift:t.shift,sampleRate:f});this.ready[e]={key:r,loop:{channels:i,bars:t.fit.bars}}}this.handOver()}catch(e){this.onMessage(`Could not render the loop: ${e instanceof Error?e.message:e}`)}}handOver(){if(!this.out.alive)return;let e=this.voices.map((e,t)=>{if(!e){let e=this.sent[t]!==``;return this.sent[t]=``,e?null:void 0}let n=this.ready[t];if(n&&n.key===it(e,this.bpm))return this.sent[t]=n.key,this.ready[t]=null,n.loop});e.every(e=>e===void 0)&&this.sentBpm===this.bpm||(this.sentBpm=this.bpm,this.out.send({type:`update`,update:{bpm:this.bpm,loops:e}}))}},ot=(e,t,n)=>{let r=ce(e,t,n),i=new Float32Array(r),a=new Float32Array(r),o=60*n/t;return{add:(e,t,s,c=0)=>{let l=Math.round(e*o);for(let e=0;e<t*n;e++){let t=s(e/n);i[(l+e)%r]+=t*(1-Math.max(0,c)),a[(l+e)%r]+=t*(1+Math.min(0,c))}},finish:()=>{let e=0;for(let t=0;t<r;t++)e=Math.max(e,Math.abs(i[t]),Math.abs(a[t]));for(let t=0;t<r;t++)i[t]*=.85/e,a[t]*=.85/e;return[i,a]}}};function st(e){let{add:t,finish:n}=ot(2,124,e),r=1,i=()=>(r=r*16807%0x7fffffff)/1073741823.5-1,a=(e,n,r,a)=>{let o=0,s=0;t(e,n,e=>{let t=i(),a=t-2*o+s;return s=o,o=t,a*r*Math.exp(-7*e/n)},a)};for(let e=0;e<8;e++){t(e,.32,e=>Math.sin(2*Math.PI*(48*e+9*(1-Math.exp(-e*28))/2))*Math.exp(-e*9)*Math.min(1,e*2e3)),e%2&&t(e,.22,e=>(i()*.45+Math.sin(2*Math.PI*190*e)*.3)*Math.exp(-e*20)),a(e+.5,.16,.13,.2);for(let t of[0,.25,.75])a(e+t,.04,.07,-.25)}return n()}function ct(e){let{add:t,finish:n}=ot(4,100,e),r=e=>440*2**((e-69)/12),i=[[45,57,60,64,67],[41,53,57,60,64],[48,55,60,64,67],[43,55,59,62,66]],a=(e,t,n)=>{let r=0;for(let i=1;i<=6;i++)r+=Math.sin(2*Math.PI*e*i*t)*Math.exp(-(i-1)*(.7+n*t));return r};return i.forEach((e,n)=>{for(let i of[0,1.5,2.75])e.forEach((e,o)=>t(n*4+i,1.1,t=>a(r(e)*(1+o*6e-4),t,5)*(o?.16:.32)*Math.min(1,t*250)*Math.exp(-t*3.2)*Math.min(1,(1.1-t)*20),(o-2)*.2))}),n()}var lt=[`C`,`C♯`,`D`,`E♭`,`E`,`F`,`F♯`,`G`,`A♭`,`A`,`B♭`,`B`],h=e=>e?`${lt[e.root]} ${e.mode}`:`Unknown`,ut=(e,t)=>e?.root===t?.root&&e?.mode===t?.mode,dt=e=>e.mode===`minor`?{root:(e.root+3)%12,mode:`major`}:{root:(e.root+9)%12,mode:`minor`},en={"1/8":8,"1/16":16,"1/32":32,"1/8T":12,"1/16T":24,"1/32T":48},tn=e=>e.endsWith(`T`),nn=e=>tn(e)?12:16,n={Free:0,"4 bars":4,"2 bars":2,"1 bar":1,"1/2":.5,"1/4":.25},r={"1/16":1/16,"1/8T":1/12,"1/16D":3/32,"1/8":1/8,"1/4T":1/6,"1/8D":3/16,"1/4":.25,"1/4D":3/8,"1/2":.5},on={lowOff:20,lowMax:1e3,highMin:800,highOff:18e3},sn=e=>Array.from({length:16},(t,n)=>e[n]===`x`),cn={rate:`1/16`,depth:1,length:.75,attack:3,release:15,swing:.5},ln=[{name:`Classic`,settings:{...cn,steps:sn(`x.xxx.xxx.xxx.xx`)}},{name:`Pulse`,settings:{...cn,steps:sn(`x.x.x.x.x.x.x.x.`),length:1,release:30}},{name:`Offbeat`,settings:{...cn,steps:sn(`..xx..xx..xx..xx`),length:1,release:25}},{name:`Syncopated`,settings:{...cn,steps:sn(`x..x..x.x..x..x.`),length:1,release:40}},{name:`Stutter`,settings:{...cn,steps:sn(`xxxx..xxxxxx..xx`),rate:`1/32`,length:.6,release:8}},{name:`Triplets`,settings:{...cn,steps:sn(`x.xx.xx.xx.x`),rate:`1/16T`}}],un=[{name:`Slow sweep`,settings:{rate:`4 bars`,speed:.2,depth:.8,feedback:.4,mix:.8}},{name:`Deep`,settings:{rate:`2 bars`,speed:.3,depth:1,feedback:.7,mix:1}},{name:`Bar sweep`,settings:{rate:`1 bar`,speed:.5,depth:.7,feedback:.3,mix:.8}},{name:`Pulse`,settings:{rate:`1/4`,speed:2,depth:.6,feedback:.4,mix:.7}},{name:`Drift`,settings:{rate:`Free`,speed:.12,depth:.6,feedback:.2,mix:.6}},{name:`Vibes`,settings:{rate:`Free`,speed:4,depth:.35,feedback:.1,mix:.7}}],dn=[{name:`Dotted`,settings:{time:`1/8D`,feedback:.45,pingPong:!1,lowCut:200,highCut:6e3,mix:.3}},{name:`Ping-pong`,settings:{time:`1/8D`,feedback:.55,pingPong:!0,lowCut:200,highCut:8e3,mix:.35}},{name:`Quarter`,settings:{time:`1/4`,feedback:.35,pingPong:!1,lowCut:150,highCut:7e3,mix:.25}},{name:`Triplet`,settings:{time:`1/4T`,feedback:.5,pingPong:!0,lowCut:200,highCut:7e3,mix:.3}},{name:`Slap`,settings:{time:`1/16`,feedback:.1,pingPong:!1,lowCut:120,highCut:9e3,mix:.3}},{name:`Dub`,settings:{time:`1/4D`,feedback:.75,pingPong:!1,lowCut:300,highCut:2500,mix:.4}}],er=[{name:`Small room`,settings:{type:`Small room`,size:.4,preDelay:0,lowCut:120,mix:.25}},{name:`Plate`,settings:{type:`Plate`,size:.5,preDelay:10,lowCut:200,mix:.3}},{name:`Hall`,settings:{type:`Hall`,size:.5,preDelay:25,lowCut:200,mix:.35}},{name:`Long wash`,settings:{type:`Long wash`,size:.5,preDelay:40,lowCut:300,mix:.45}}],tr=(e,t)=>{let[n,r]={"Small room":[.25,1.2],Plate:[.6,3.5],Hall:[1,6],"Long wash":[3,16]}[e];return n*(r/n)**t},nr=()=>({gater:{on:!1,last:!1,...structuredClone(ln[0].settings)},phaser:{on:!1,...un[0].settings},delay:{on:!1,...dn[0].settings},reverb:{on:!1,...er[2].settings}});function rr(e){let t=nr();for(let n of Object.keys(t))Object.assign(t[n],structuredClone(e?.[n]));return t}var ir=(e,t)=>Object.keys(e).every(n=>typeof e[n]==`number`?Math.abs(e[n]-t[n])<1e-6:e[n]===t[n]),ar=(e,t)=>e.rate===t.rate&&e.steps.slice(0,nn(e.rate)).every((e,n)=>e===t.steps[n])&&[`depth`,`length`,`attack`,`release`,`swing`].every(n=>Math.abs(e[n]-t[n])<1e-6),or=e=>Math.max(-24,Math.min(24,Math.round(e))),sr=e=>e.mode===`major`?e.root:(e.root+3)%12,cr=(e,t)=>({root:((e.root+t)%12+12)%12,mode:e.mode}),lr=()=>({locked:null,manual:0,last:null});function ur(e,t,n){let r=e.locked??t.type===`tonal`,i=e=>t.key&&cr(t.key,e);if(!r)return{locked:r,shift:e.manual,reason:`ok`,result:i(e.manual)};let a=t.key?t.level===`low`?`unsure-key`:n?`ok`:`no-project-key`:`unknown-key`,o=a===`ok`?function(e,t){let n=(sr(t)-sr(e)+12)%12;return n>6?n-12:n}(t.key,n):0;return{locked:r,shift:o,reason:a,result:i(o)}}var dr=class{limit;past=[];future=[];now=``;constructor(e=100){this.limit=e}reset(e){this.past=[],this.future=[],this.now=JSON.stringify(e)}mark(e){let t=JSON.stringify(e);t!==this.now&&(this.past.push(this.now),this.past.length>this.limit&&this.past.shift(),this.future=[],this.now=t)}get canUndo(){return this.past.length>0}get canRedo(){return this.future.length>0}undo(){return this.step(this.past,this.future)}redo(){return this.step(this.future,this.past)}step(e,t){let n=e.pop();return n===void 0?null:(t.push(this.now),this.now=n,JSON.parse(n))}},ei=[32,64,96,128],ti=(e=!1)=>Array(32).fill(e),ni=e=>e.bars/4;function ri(e,t){let n=Math.floor(t/4);if(!e[n])return-1;for(;n>0&&e[n-1];)n--;return t-n*4}var ii=e=>[...e].sort((e,t)=>e.start-t.start),ai=(e,t)=>e.start<t.start+t.len&&t.start<e.start+e.len,oi=(e,t,n)=>({...e,rows:e.rows.map((e,r)=>r<t.top||r>t.bottom?e:e.map((e,r)=>r<t.from||r>t.to?e:n))});function si(e){let t=0;for(let n of e.rows)for(let r=ni(e)-1;r>=t;r--)if(n[r]){t=r+1;break}for(let n of e.sections)n.start<ni(e)&&(t=Math.max(t,n.start+n.len));return t}var ci=e=>ei.find(t=>t>=e*4)??0,li=(e,t)=>`${t.len}:`+e.rows.map(e=>e.slice(t.start,t.start+t.len).map(Number).join(``)).join(`/`);function ui(e){let t=new Map;return e.sections.map(n=>{let r=t.get(n.name)??[];t.set(n.name,r);let i=li(e,n),a=r.indexOf(i);return a<0&&(a=r.push(i)-1),{text:n.name+(a===0?``:a===1?` alt`:` alt ${a}`),alt:a>0}})}var di=`<MidiTrack Id="{{TRACK}}">
<LomId Value="0" />
<LomIdView Value="0" />
<IsContentSelected Value="false" />
<EnvelopeModePreferred Value="false" />
<TrackDelay>
<Value Value="0" />
<IsValueSampleBased Value="false" />
</TrackDelay>
<Name>
<EffectiveName Value="{{NAME}}" />
<UserName Value="{{NAME}}" />
<Annotation Value="" />
<MemorizedFirstClipName Value="" />
</Name>
<ColorIndex Value="{{TRACKCOLOR}}" />
<AutomationEnvelopes>
<Envelopes />
</AutomationEnvelopes>
<TrackGroupId Value="-1" />
<TrackUnfolded Value="true" />
<DevicesListWrapper LomId="0" />
<ClipSlotsListWrapper LomId="0" />
<ViewData Value="{}" />
<SavedPlayingSlot Value="-1" />
<SavedPlayingOffset Value="0" />
<Freeze Value="false" />
<VelocityDetail Value="0" />
<NeedArrangerRefreeze Value="true" />
<PostProcessFreezeClips Value="0" />
<DeviceChain>
<AutomationLanes>
<AutomationLanes>
<AutomationLane Id="0">
<SelectedDevice Value="0" />
<SelectedEnvelope Value="0" />
<IsContentSelected Value="false" />
<LaneHeight Value="68" />
</AutomationLane>
</AutomationLanes>
<AreAdditionalAutomationLanesFolded Value="false" />
</AutomationLanes>
<ClipEnvelopeChooserViewState>
<SelectedDevice Value="0" />
<SelectedEnvelope Value="0" />
<PreferModulationVisible Value="true" />
</ClipEnvelopeChooserViewState>
<AudioInputRouting>
<Target Value="AudioIn/External/S0" />
<UpperDisplayString Value="Ext. In" />
<LowerDisplayString Value="1/2" />
</AudioInputRouting>
<MidiInputRouting>
<Target Value="MidiIn/External.All/-1" />
<UpperDisplayString Value="Ext: All Ins" />
<LowerDisplayString Value="" />
</MidiInputRouting>
<AudioOutputRouting>
<Target Value="AudioOut/Master" />
<UpperDisplayString Value="Master" />
<LowerDisplayString Value="" />
</AudioOutputRouting>
<MidiOutputRouting>
<Target Value="MidiOut/None" />
<UpperDisplayString Value="None" />
<LowerDisplayString Value="" />
</MidiOutputRouting>
<Mixer>
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="15830">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="0" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="false" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<Sends>
<TrackSendHolder Id="0">
<Send>
<LomId Value="0" />
<Manual Value="0.0003162277571" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="15831">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="15832">
<LockEnvelope Value="0" />
</ModulationTarget>
</Send>
<Active Value="true" />
</TrackSendHolder>
<TrackSendHolder Id="1">
<Send>
<LomId Value="0" />
<Manual Value="0.0003162277571" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="15833">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="15834">
<LockEnvelope Value="0" />
</ModulationTarget>
</Send>
<Active Value="true" />
</TrackSendHolder>
</Sends>
<Speaker>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="15835">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</Speaker>
<SoloSink Value="false" />
<PanMode Value="0" />
<Pan>
<LomId Value="0" />
<Manual Value="0" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="15836">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="15837">
<LockEnvelope Value="0" />
</ModulationTarget>
</Pan>
<SplitStereoPanL>
<LomId Value="0" />
<Manual Value="-1" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="16151">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="16152">
<LockEnvelope Value="0" />
</ModulationTarget>
</SplitStereoPanL>
<SplitStereoPanR>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="16153">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="16154">
<LockEnvelope Value="0" />
</ModulationTarget>
</SplitStereoPanR>
<Volume>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1.99526238" />
</MidiControllerRange>
<AutomationTarget Id="15838">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="15839">
<LockEnvelope Value="0" />
</ModulationTarget>
</Volume>
<ViewStateSesstionTrackWidth Value="93" />
<CrossFadeState>
<LomId Value="0" />
<Manual Value="1" />
<AutomationTarget Id="15840">
<LockEnvelope Value="0" />
</AutomationTarget>
</CrossFadeState>
<SendsListWrapper LomId="0" />
</Mixer>
<MainSequencer>
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="15841">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="0" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="false" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<ClipSlotList>
<ClipSlot Id="0">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="1">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="2">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="3">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="4">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="5">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="6">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="7">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
</ClipSlotList>
<MonitoringEnum Value="1" />
<ClipTimeable>
<ArrangerAutomation>
<Events>
<MidiClip Id="{{CLIP}}" Time="{{START}}">
<LomId Value="0" />
<LomIdView Value="0" />
<CurrentStart Value="{{START}}" />
<CurrentEnd Value="{{END}}" />
<Loop>
<LoopStart Value="0" />
<LoopEnd Value="{{LENGTH}}" />
<StartRelative Value="0" />
<LoopOn Value="true" />
<OutMarker Value="{{LENGTH}}" />
<HiddenLoopStart Value="0" />
<HiddenLoopEnd Value="{{LENGTH}}" />
</Loop>
<Name Value="{{CLIPNAME}}" />
<Annotation Value="" />
<ColorIndex Value="{{CLIPCOLOR}}" />
<LaunchMode Value="0" />
<LaunchQuantisation Value="0" />
<TimeSignature>
<TimeSignatures>
<RemoteableTimeSignature Id="0">
<Numerator Value="4" />
<Denominator Value="4" />
<Time Value="0" />
</RemoteableTimeSignature>
</TimeSignatures>
</TimeSignature>
<Envelopes>
<Envelopes />
</Envelopes>
<ScrollerTimePreserver>
<LeftTime Value="0" />
<RightTime Value="{{LENGTH}}" />
</ScrollerTimePreserver>
<TimeSelection>
<AnchorTime Value="0" />
<OtherTime Value="0" />
</TimeSelection>
<Legato Value="false" />
<Ram Value="false" />
<GrooveSettings>
<GrooveId Value="-1" />
</GrooveSettings>
<Disabled Value="false" />
<VelocityAmount Value="0" />
<FollowTime Value="4" />
<FollowActionA Value="0" />
<FollowActionB Value="0" />
<FollowChanceA Value="1" />
<FollowChanceB Value="0" />
<Grid>
<FixedNumerator Value="1" />
<FixedDenominator Value="16" />
<GridIntervalPixel Value="20" />
<Ntoles Value="2" />
<SnapToGrid Value="true" />
<Fixed Value="false" />
</Grid>
<FreezeStart Value="0" />
<FreezeEnd Value="0" />
<IsWarped Value="true" />
<Notes>
<KeyTracks>
{{KEYTRACKS}}
</KeyTracks>
<PerNoteEventStore>
<EventLists />
</PerNoteEventStore>
<NoteIdGenerator>
<NextId Value="{{NEXTNOTE}}" />
</NoteIdGenerator>
</Notes>
<BankSelectCoarse Value="-1" />
<BankSelectFine Value="-1" />
<ProgramChange Value="-1" />
<NoteEditorFoldInZoom Value="-1" />
<NoteEditorFoldInScroll Value="-1" />
<NoteEditorFoldOutZoom Value="384" />
<NoteEditorFoldOutScroll Value="0" />
</MidiClip>
</Events>
<AutomationTransformViewState>
<IsTransformPending Value="false" />
<TimeAndValueTransforms />
</AutomationTransformViewState>
</ArrangerAutomation>
</ClipTimeable>
<Recorder>
<IsArmed Value="false" />
<TakeCounter Value="0" />
</Recorder>
<MidiControllers>
<ControllerTargets.0 Id="15842">
<LockEnvelope Value="0" />
</ControllerTargets.0>
<ControllerTargets.1 Id="15843">
<LockEnvelope Value="1" />
</ControllerTargets.1>
<ControllerTargets.2 Id="15844">
<LockEnvelope Value="0" />
</ControllerTargets.2>
<ControllerTargets.3 Id="15845">
<LockEnvelope Value="0" />
</ControllerTargets.3>
<ControllerTargets.4 Id="15846">
<LockEnvelope Value="0" />
</ControllerTargets.4>
<ControllerTargets.5 Id="15847">
<LockEnvelope Value="0" />
</ControllerTargets.5>
<ControllerTargets.6 Id="15848">
<LockEnvelope Value="0" />
</ControllerTargets.6>
<ControllerTargets.7 Id="15849">
<LockEnvelope Value="0" />
</ControllerTargets.7>
<ControllerTargets.8 Id="15850">
<LockEnvelope Value="0" />
</ControllerTargets.8>
<ControllerTargets.9 Id="15851">
<LockEnvelope Value="0" />
</ControllerTargets.9>
<ControllerTargets.10 Id="15852">
<LockEnvelope Value="0" />
</ControllerTargets.10>
<ControllerTargets.11 Id="15853">
<LockEnvelope Value="1" />
</ControllerTargets.11>
<ControllerTargets.12 Id="15854">
<LockEnvelope Value="0" />
</ControllerTargets.12>
<ControllerTargets.13 Id="15855">
<LockEnvelope Value="0" />
</ControllerTargets.13>
<ControllerTargets.14 Id="15856">
<LockEnvelope Value="0" />
</ControllerTargets.14>
<ControllerTargets.15 Id="15857">
<LockEnvelope Value="0" />
</ControllerTargets.15>
<ControllerTargets.16 Id="15858">
<LockEnvelope Value="0" />
</ControllerTargets.16>
<ControllerTargets.17 Id="15859">
<LockEnvelope Value="0" />
</ControllerTargets.17>
<ControllerTargets.18 Id="15860">
<LockEnvelope Value="0" />
</ControllerTargets.18>
<ControllerTargets.19 Id="15861">
<LockEnvelope Value="0" />
</ControllerTargets.19>
<ControllerTargets.20 Id="15862">
<LockEnvelope Value="0" />
</ControllerTargets.20>
<ControllerTargets.21 Id="15863">
<LockEnvelope Value="0" />
</ControllerTargets.21>
<ControllerTargets.22 Id="15864">
<LockEnvelope Value="0" />
</ControllerTargets.22>
<ControllerTargets.23 Id="15865">
<LockEnvelope Value="0" />
</ControllerTargets.23>
<ControllerTargets.24 Id="15866">
<LockEnvelope Value="0" />
</ControllerTargets.24>
<ControllerTargets.25 Id="15867">
<LockEnvelope Value="0" />
</ControllerTargets.25>
<ControllerTargets.26 Id="15868">
<LockEnvelope Value="0" />
</ControllerTargets.26>
<ControllerTargets.27 Id="15869">
<LockEnvelope Value="0" />
</ControllerTargets.27>
<ControllerTargets.28 Id="15870">
<LockEnvelope Value="0" />
</ControllerTargets.28>
<ControllerTargets.29 Id="15871">
<LockEnvelope Value="0" />
</ControllerTargets.29>
<ControllerTargets.30 Id="15872">
<LockEnvelope Value="0" />
</ControllerTargets.30>
<ControllerTargets.31 Id="15873">
<LockEnvelope Value="0" />
</ControllerTargets.31>
<ControllerTargets.32 Id="15874">
<LockEnvelope Value="0" />
</ControllerTargets.32>
<ControllerTargets.33 Id="15875">
<LockEnvelope Value="0" />
</ControllerTargets.33>
<ControllerTargets.34 Id="15876">
<LockEnvelope Value="0" />
</ControllerTargets.34>
<ControllerTargets.35 Id="15877">
<LockEnvelope Value="0" />
</ControllerTargets.35>
<ControllerTargets.36 Id="15878">
<LockEnvelope Value="0" />
</ControllerTargets.36>
<ControllerTargets.37 Id="15879">
<LockEnvelope Value="0" />
</ControllerTargets.37>
<ControllerTargets.38 Id="15880">
<LockEnvelope Value="0" />
</ControllerTargets.38>
<ControllerTargets.39 Id="15881">
<LockEnvelope Value="0" />
</ControllerTargets.39>
<ControllerTargets.40 Id="15882">
<LockEnvelope Value="0" />
</ControllerTargets.40>
<ControllerTargets.41 Id="15883">
<LockEnvelope Value="0" />
</ControllerTargets.41>
<ControllerTargets.42 Id="15884">
<LockEnvelope Value="0" />
</ControllerTargets.42>
<ControllerTargets.43 Id="15885">
<LockEnvelope Value="0" />
</ControllerTargets.43>
<ControllerTargets.44 Id="15886">
<LockEnvelope Value="0" />
</ControllerTargets.44>
<ControllerTargets.45 Id="15887">
<LockEnvelope Value="0" />
</ControllerTargets.45>
<ControllerTargets.46 Id="15888">
<LockEnvelope Value="0" />
</ControllerTargets.46>
<ControllerTargets.47 Id="15889">
<LockEnvelope Value="0" />
</ControllerTargets.47>
<ControllerTargets.48 Id="15890">
<LockEnvelope Value="0" />
</ControllerTargets.48>
<ControllerTargets.49 Id="15891">
<LockEnvelope Value="0" />
</ControllerTargets.49>
<ControllerTargets.50 Id="15892">
<LockEnvelope Value="0" />
</ControllerTargets.50>
<ControllerTargets.51 Id="15893">
<LockEnvelope Value="0" />
</ControllerTargets.51>
<ControllerTargets.52 Id="15894">
<LockEnvelope Value="0" />
</ControllerTargets.52>
<ControllerTargets.53 Id="15895">
<LockEnvelope Value="0" />
</ControllerTargets.53>
<ControllerTargets.54 Id="15896">
<LockEnvelope Value="0" />
</ControllerTargets.54>
<ControllerTargets.55 Id="15897">
<LockEnvelope Value="0" />
</ControllerTargets.55>
<ControllerTargets.56 Id="15898">
<LockEnvelope Value="0" />
</ControllerTargets.56>
<ControllerTargets.57 Id="15899">
<LockEnvelope Value="0" />
</ControllerTargets.57>
<ControllerTargets.58 Id="15900">
<LockEnvelope Value="0" />
</ControllerTargets.58>
<ControllerTargets.59 Id="15901">
<LockEnvelope Value="0" />
</ControllerTargets.59>
<ControllerTargets.60 Id="15902">
<LockEnvelope Value="0" />
</ControllerTargets.60>
<ControllerTargets.61 Id="15903">
<LockEnvelope Value="0" />
</ControllerTargets.61>
<ControllerTargets.62 Id="15904">
<LockEnvelope Value="0" />
</ControllerTargets.62>
<ControllerTargets.63 Id="15905">
<LockEnvelope Value="0" />
</ControllerTargets.63>
<ControllerTargets.64 Id="15906">
<LockEnvelope Value="0" />
</ControllerTargets.64>
<ControllerTargets.65 Id="15907">
<LockEnvelope Value="0" />
</ControllerTargets.65>
<ControllerTargets.66 Id="15908">
<LockEnvelope Value="1" />
</ControllerTargets.66>
<ControllerTargets.67 Id="15909">
<LockEnvelope Value="0" />
</ControllerTargets.67>
<ControllerTargets.68 Id="15910">
<LockEnvelope Value="0" />
</ControllerTargets.68>
<ControllerTargets.69 Id="15911">
<LockEnvelope Value="0" />
</ControllerTargets.69>
<ControllerTargets.70 Id="15912">
<LockEnvelope Value="0" />
</ControllerTargets.70>
<ControllerTargets.71 Id="15913">
<LockEnvelope Value="0" />
</ControllerTargets.71>
<ControllerTargets.72 Id="15914">
<LockEnvelope Value="0" />
</ControllerTargets.72>
<ControllerTargets.73 Id="15915">
<LockEnvelope Value="0" />
</ControllerTargets.73>
<ControllerTargets.74 Id="15916">
<LockEnvelope Value="0" />
</ControllerTargets.74>
<ControllerTargets.75 Id="15917">
<LockEnvelope Value="0" />
</ControllerTargets.75>
<ControllerTargets.76 Id="15918">
<LockEnvelope Value="0" />
</ControllerTargets.76>
<ControllerTargets.77 Id="15919">
<LockEnvelope Value="0" />
</ControllerTargets.77>
<ControllerTargets.78 Id="15920">
<LockEnvelope Value="0" />
</ControllerTargets.78>
<ControllerTargets.79 Id="15921">
<LockEnvelope Value="0" />
</ControllerTargets.79>
<ControllerTargets.80 Id="15922">
<LockEnvelope Value="0" />
</ControllerTargets.80>
<ControllerTargets.81 Id="15923">
<LockEnvelope Value="0" />
</ControllerTargets.81>
<ControllerTargets.82 Id="15924">
<LockEnvelope Value="0" />
</ControllerTargets.82>
<ControllerTargets.83 Id="15925">
<LockEnvelope Value="0" />
</ControllerTargets.83>
<ControllerTargets.84 Id="15926">
<LockEnvelope Value="0" />
</ControllerTargets.84>
<ControllerTargets.85 Id="15927">
<LockEnvelope Value="0" />
</ControllerTargets.85>
<ControllerTargets.86 Id="15928">
<LockEnvelope Value="0" />
</ControllerTargets.86>
<ControllerTargets.87 Id="15929">
<LockEnvelope Value="0" />
</ControllerTargets.87>
<ControllerTargets.88 Id="15930">
<LockEnvelope Value="0" />
</ControllerTargets.88>
<ControllerTargets.89 Id="15931">
<LockEnvelope Value="0" />
</ControllerTargets.89>
<ControllerTargets.90 Id="15932">
<LockEnvelope Value="0" />
</ControllerTargets.90>
<ControllerTargets.91 Id="15933">
<LockEnvelope Value="0" />
</ControllerTargets.91>
<ControllerTargets.92 Id="15934">
<LockEnvelope Value="0" />
</ControllerTargets.92>
<ControllerTargets.93 Id="15935">
<LockEnvelope Value="0" />
</ControllerTargets.93>
<ControllerTargets.94 Id="15936">
<LockEnvelope Value="0" />
</ControllerTargets.94>
<ControllerTargets.95 Id="15937">
<LockEnvelope Value="0" />
</ControllerTargets.95>
<ControllerTargets.96 Id="15938">
<LockEnvelope Value="0" />
</ControllerTargets.96>
<ControllerTargets.97 Id="15939">
<LockEnvelope Value="0" />
</ControllerTargets.97>
<ControllerTargets.98 Id="15940">
<LockEnvelope Value="0" />
</ControllerTargets.98>
<ControllerTargets.99 Id="15941">
<LockEnvelope Value="0" />
</ControllerTargets.99>
<ControllerTargets.100 Id="15942">
<LockEnvelope Value="0" />
</ControllerTargets.100>
<ControllerTargets.101 Id="15943">
<LockEnvelope Value="0" />
</ControllerTargets.101>
<ControllerTargets.102 Id="15944">
<LockEnvelope Value="0" />
</ControllerTargets.102>
<ControllerTargets.103 Id="15945">
<LockEnvelope Value="0" />
</ControllerTargets.103>
<ControllerTargets.104 Id="15946">
<LockEnvelope Value="0" />
</ControllerTargets.104>
<ControllerTargets.105 Id="15947">
<LockEnvelope Value="0" />
</ControllerTargets.105>
<ControllerTargets.106 Id="15948">
<LockEnvelope Value="0" />
</ControllerTargets.106>
<ControllerTargets.107 Id="15949">
<LockEnvelope Value="0" />
</ControllerTargets.107>
<ControllerTargets.108 Id="15950">
<LockEnvelope Value="0" />
</ControllerTargets.108>
<ControllerTargets.109 Id="15951">
<LockEnvelope Value="0" />
</ControllerTargets.109>
<ControllerTargets.110 Id="15952">
<LockEnvelope Value="0" />
</ControllerTargets.110>
<ControllerTargets.111 Id="15953">
<LockEnvelope Value="0" />
</ControllerTargets.111>
<ControllerTargets.112 Id="15954">
<LockEnvelope Value="0" />
</ControllerTargets.112>
<ControllerTargets.113 Id="15955">
<LockEnvelope Value="0" />
</ControllerTargets.113>
<ControllerTargets.114 Id="15956">
<LockEnvelope Value="0" />
</ControllerTargets.114>
<ControllerTargets.115 Id="15957">
<LockEnvelope Value="0" />
</ControllerTargets.115>
<ControllerTargets.116 Id="15958">
<LockEnvelope Value="0" />
</ControllerTargets.116>
<ControllerTargets.117 Id="15959">
<LockEnvelope Value="0" />
</ControllerTargets.117>
<ControllerTargets.118 Id="15960">
<LockEnvelope Value="0" />
</ControllerTargets.118>
<ControllerTargets.119 Id="15961">
<LockEnvelope Value="0" />
</ControllerTargets.119>
<ControllerTargets.120 Id="15962">
<LockEnvelope Value="0" />
</ControllerTargets.120>
<ControllerTargets.121 Id="15963">
<LockEnvelope Value="0" />
</ControllerTargets.121>
<ControllerTargets.122 Id="15964">
<LockEnvelope Value="0" />
</ControllerTargets.122>
<ControllerTargets.123 Id="15965">
<LockEnvelope Value="0" />
</ControllerTargets.123>
<ControllerTargets.124 Id="15966">
<LockEnvelope Value="0" />
</ControllerTargets.124>
<ControllerTargets.125 Id="15967">
<LockEnvelope Value="0" />
</ControllerTargets.125>
<ControllerTargets.126 Id="15968">
<LockEnvelope Value="0" />
</ControllerTargets.126>
<ControllerTargets.127 Id="15969">
<LockEnvelope Value="0" />
</ControllerTargets.127>
<ControllerTargets.128 Id="15970">
<LockEnvelope Value="0" />
</ControllerTargets.128>
<ControllerTargets.129 Id="15971">
<LockEnvelope Value="0" />
</ControllerTargets.129>
<ControllerTargets.130 Id="15972">
<LockEnvelope Value="0" />
</ControllerTargets.130>
</MidiControllers>
</MainSequencer>
<FreezeSequencer>
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="15973">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="0" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="false" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<ClipSlotList>
<ClipSlot Id="0">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="1">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="2">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="3">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="4">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="5">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="6">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="7">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
</ClipSlotList>
<MonitoringEnum Value="1" />
<Sample>
<ArrangerAutomation>
<Events />
<AutomationTransformViewState>
<IsTransformPending Value="false" />
<TimeAndValueTransforms />
</AutomationTransformViewState>
</ArrangerAutomation>
</Sample>
<VolumeModulationTarget Id="15974">
<LockEnvelope Value="0" />
</VolumeModulationTarget>
<TranspositionModulationTarget Id="15975">
<LockEnvelope Value="0" />
</TranspositionModulationTarget>
<GrainSizeModulationTarget Id="15976">
<LockEnvelope Value="0" />
</GrainSizeModulationTarget>
<FluxModulationTarget Id="15977">
<LockEnvelope Value="0" />
</FluxModulationTarget>
<SampleOffsetModulationTarget Id="15978">
<LockEnvelope Value="0" />
</SampleOffsetModulationTarget>
<PitchViewScrollPosition Value="-1073741824" />
<SampleOffsetModulationScrollPosition Value="-1073741824" />
<Recorder>
<IsArmed Value="false" />
<TakeCounter Value="1" />
</Recorder>
</FreezeSequencer>
<DeviceChain>
<Devices />
</DeviceChain>
</DeviceChain>
<ReWireSlaveMidiTargetId Value="0" />
</MidiTrack>
`,ea=`<?xml version="1.0" encoding="UTF-8"?>
<Ableton MajorVersion="5" MinorVersion="10.0_377" SchemaChangeCount="3" Creator="Ableton Live 10.1.15" Revision="38482bc723e52fbede344f40166043c9e5f3833c">
<LiveSet>
<NextPointeeId Value="{{NEXT}}" />
<OverwriteProtectionNumber Value="2561" />
<LomId Value="0" />
<LomIdView Value="0" />
<Tracks>
<AudioTrack Id="{{TRACK}}">
<LomId Value="0" />
<LomIdView Value="0" />
<IsContentSelected Value="false" />
<EnvelopeModePreferred Value="false" />
<TrackDelay>
<Value Value="0" />
<IsValueSampleBased Value="false" />
</TrackDelay>
<Name>
<EffectiveName Value="{{NAME}}" />
<UserName Value="{{NAME}}" />
<Annotation Value="" />
<MemorizedFirstClipName Value="" />
</Name>
<ColorIndex Value="{{TRACKCOLOR}}" />
<AutomationEnvelopes>
<Envelopes />
</AutomationEnvelopes>
<TrackGroupId Value="-1" />
<TrackUnfolded Value="true" />
<DevicesListWrapper LomId="0" />
<ClipSlotsListWrapper LomId="0" />
<ViewData Value="{}" />
<SavedPlayingSlot Value="-1" />
<SavedPlayingOffset Value="0" />
<Freeze Value="false" />
<VelocityDetail Value="0" />
<NeedArrangerRefreeze Value="true" />
<PostProcessFreezeClips Value="0" />
<DeviceChain>
<AutomationLanes>
<AutomationLanes>
<AutomationLane Id="0">
<SelectedDevice Value="0" />
<SelectedEnvelope Value="0" />
<IsContentSelected Value="false" />
<LaneHeight Value="68" />
</AutomationLane>
</AutomationLanes>
<AreAdditionalAutomationLanesFolded Value="false" />
</AutomationLanes>
<ClipEnvelopeChooserViewState>
<SelectedDevice Value="0" />
<SelectedEnvelope Value="0" />
<PreferModulationVisible Value="false" />
</ClipEnvelopeChooserViewState>
<AudioInputRouting>
<Target Value="AudioIn/External/M0" />
<UpperDisplayString Value="Ext. In" />
<LowerDisplayString Value="1" />
</AudioInputRouting>
<MidiInputRouting>
<Target Value="MidiIn/External.All/-1" />
<UpperDisplayString Value="Ext: All Ins" />
<LowerDisplayString Value="" />
</MidiInputRouting>
<AudioOutputRouting>
<Target Value="AudioOut/Master" />
<UpperDisplayString Value="Master" />
<LowerDisplayString Value="" />
</AudioOutputRouting>
<MidiOutputRouting>
<Target Value="MidiOut/None" />
<UpperDisplayString Value="None" />
<LowerDisplayString Value="" />
</MidiOutputRouting>
<Mixer>
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="20288">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="0" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="false" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<Sends>
<TrackSendHolder Id="0">
<Send>
<LomId Value="0" />
<Manual Value="0.0003162277571" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="20289">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="20290">
<LockEnvelope Value="0" />
</ModulationTarget>
</Send>
<Active Value="true" />
</TrackSendHolder>
<TrackSendHolder Id="1">
<Send>
<LomId Value="0" />
<Manual Value="0.0003162277571" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="20291">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="20292">
<LockEnvelope Value="0" />
</ModulationTarget>
</Send>
<Active Value="true" />
</TrackSendHolder>
</Sends>
<Speaker>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="20293">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</Speaker>
<SoloSink Value="false" />
<PanMode Value="0" />
<Pan>
<LomId Value="0" />
<Manual Value="0" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="20294">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="20295">
<LockEnvelope Value="0" />
</ModulationTarget>
</Pan>
<SplitStereoPanL>
<LomId Value="0" />
<Manual Value="-1" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="20296">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="20297">
<LockEnvelope Value="0" />
</ModulationTarget>
</SplitStereoPanL>
<SplitStereoPanR>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="20298">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="20299">
<LockEnvelope Value="0" />
</ModulationTarget>
</SplitStereoPanR>
<Volume>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1.99526238" />
</MidiControllerRange>
<AutomationTarget Id="20300">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="20301">
<LockEnvelope Value="0" />
</ModulationTarget>
</Volume>
<ViewStateSesstionTrackWidth Value="93" />
<CrossFadeState>
<LomId Value="0" />
<Manual Value="1" />
<AutomationTarget Id="20302">
<LockEnvelope Value="0" />
</AutomationTarget>
</CrossFadeState>
<SendsListWrapper LomId="0" />
</Mixer>
<MainSequencer>
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="20303">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="0" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="true" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<ClipSlotList>
<ClipSlot Id="0">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="1">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="2">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="3">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="4">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="5">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="6">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="7">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
</ClipSlotList>
<MonitoringEnum Value="1" />
<Sample>
<ArrangerAutomation>
<Events>
<AudioClip Id="{{CLIP}}" Time="{{START}}">
<LomId Value="0" />
<LomIdView Value="0" />
<CurrentStart Value="{{START}}" />
<CurrentEnd Value="{{END}}" />
<Loop>
<LoopStart Value="{{START}}" />
<LoopEnd Value="{{END}}" />
<StartRelative Value="0" />
<LoopOn Value="false" />
<OutMarker Value="{{END}}" />
<HiddenLoopStart Value="{{START}}" />
<HiddenLoopEnd Value="{{END}}" />
</Loop>
<Name Value="{{CLIPNAME}}" />
<Annotation Value="" />
<ColorIndex Value="{{CLIPCOLOR}}" />
<LaunchMode Value="0" />
<LaunchQuantisation Value="0" />
<TimeSignature>
<TimeSignatures>
<RemoteableTimeSignature Id="0">
<Numerator Value="4" />
<Denominator Value="4" />
<Time Value="0" />
</RemoteableTimeSignature>
</TimeSignatures>
</TimeSignature>
<Envelopes>
<Envelopes />
</Envelopes>
<ScrollerTimePreserver>
<LeftTime Value="0" />
<RightTime Value="0" />
</ScrollerTimePreserver>
<TimeSelection>
<AnchorTime Value="0" />
<OtherTime Value="0" />
</TimeSelection>
<Legato Value="false" />
<Ram Value="false" />
<GrooveSettings>
<GrooveId Value="-1" />
</GrooveSettings>
<Disabled Value="false" />
<VelocityAmount Value="0" />
<FollowTime Value="4" />
<FollowActionA Value="0" />
<FollowActionB Value="0" />
<FollowChanceA Value="1" />
<FollowChanceB Value="0" />
<Grid>
<FixedNumerator Value="1" />
<FixedDenominator Value="16" />
<GridIntervalPixel Value="20" />
<Ntoles Value="2" />
<SnapToGrid Value="true" />
<Fixed Value="false" />
</Grid>
<FreezeStart Value="0" />
<FreezeEnd Value="0" />
<IsWarped Value="true" />
<SampleRef>
<FileRef>
<HasRelativePath Value="true" />
<RelativePathType Value="3" />
<RelativePath>
<RelativePathElement Id="0" Dir="Samples" />
<RelativePathElement Id="1" Dir="Imported" />
</RelativePath>
<Name Value="{{FILE}}" />
<Type Value="2" />
<Data />
<RefersToFolder Value="false" />
<SearchHint>
<PathHint />
<FileSize Value="0" />
<Crc Value="0" />
<MaxCrcSize Value="0" />
<HasExtendedInfo Value="false" />
</SearchHint>
<LivePackName Value="" />
<LivePackId Value="" />
</FileRef>
<LastModDate Value="{{DATE}}" />
<SourceContext />
<SampleUsageHint Value="0" />
<DefaultDuration Value="{{FRAMES}}" />
<DefaultSampleRate Value="{{RATE}}" />
</SampleRef>
<Onsets>
<UserOnsets />
<HasUserOnsets Value="false" />
</Onsets>
<WarpMode Value="0" />
<GranularityTones Value="30" />
<GranularityTexture Value="65" />
<FluctuationTexture Value="25" />
<TransientResolution Value="6" />
<TransientLoopMode Value="2" />
<TransientEnvelope Value="100" />
<ComplexProFormants Value="100" />
<ComplexProEnvelope Value="128" />
<Sync Value="true" />
<HiQ Value="true" />
<Fade Value="false" />
<Fades>
<FadeInLength Value="0" />
<FadeOutLength Value="0" />
<ClipFadesAreInitialized Value="true" />
<CrossfadeInState Value="0" />
<FadeInCurveSkew Value="0" />
<FadeInCurveSlope Value="0" />
<FadeOutCurveSkew Value="0" />
<FadeOutCurveSlope Value="0" />
<IsDefaultFadeIn Value="true" />
<IsDefaultFadeOut Value="true" />
</Fades>
<PitchCoarse Value="0" />
<PitchFine Value="0" />
<SampleVolume Value="1" />
<MarkerDensity Value="2" />
<AutoWarpTolerance Value="4" />
<WarpMarkers>
<WarpMarker Id="0" SecTime="0" BeatTime="0" />
<WarpMarker Id="1" SecTime="{{MARKER}}" BeatTime="0.03125" />
</WarpMarkers>
<SavedWarpMarkersForStretched />
<MarkersGenerated Value="false" />
<IsSongTempoMaster Value="false" />
</AudioClip>
</Events>
<AutomationTransformViewState>
<IsTransformPending Value="false" />
<TimeAndValueTransforms />
</AutomationTransformViewState>
</ArrangerAutomation>
</Sample>
<VolumeModulationTarget Id="20304">
<LockEnvelope Value="0" />
</VolumeModulationTarget>
<TranspositionModulationTarget Id="20305">
<LockEnvelope Value="0" />
</TranspositionModulationTarget>
<GrainSizeModulationTarget Id="20306">
<LockEnvelope Value="0" />
</GrainSizeModulationTarget>
<FluxModulationTarget Id="20307">
<LockEnvelope Value="0" />
</FluxModulationTarget>
<SampleOffsetModulationTarget Id="20308">
<LockEnvelope Value="0" />
</SampleOffsetModulationTarget>
<PitchViewScrollPosition Value="-1073741824" />
<SampleOffsetModulationScrollPosition Value="-1073741824" />
<Recorder>
<IsArmed Value="false" />
<TakeCounter Value="0" />
</Recorder>
</MainSequencer>
<FreezeSequencer>
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="20309">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="0" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="true" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<ClipSlotList>
<ClipSlot Id="0">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="1">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="2">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="3">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="4">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="5">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="6">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
<ClipSlot Id="7">
<LomId Value="0" />
<ClipSlot>
<Value />
</ClipSlot>
<HasStop Value="true" />
<NeedRefreeze Value="true" />
</ClipSlot>
</ClipSlotList>
<MonitoringEnum Value="1" />
<Sample>
<ArrangerAutomation>
<Events />
<AutomationTransformViewState>
<IsTransformPending Value="false" />
<TimeAndValueTransforms />
</AutomationTransformViewState>
</ArrangerAutomation>
</Sample>
<VolumeModulationTarget Id="20310">
<LockEnvelope Value="0" />
</VolumeModulationTarget>
<TranspositionModulationTarget Id="20311">
<LockEnvelope Value="0" />
</TranspositionModulationTarget>
<GrainSizeModulationTarget Id="20312">
<LockEnvelope Value="0" />
</GrainSizeModulationTarget>
<FluxModulationTarget Id="20313">
<LockEnvelope Value="0" />
</FluxModulationTarget>
<SampleOffsetModulationTarget Id="20314">
<LockEnvelope Value="0" />
</SampleOffsetModulationTarget>
<PitchViewScrollPosition Value="-1073741824" />
<SampleOffsetModulationScrollPosition Value="-1073741824" />
<Recorder>
<IsArmed Value="false" />
<TakeCounter Value="1" />
</Recorder>
</FreezeSequencer>
<DeviceChain>
<Devices />
</DeviceChain>
</DeviceChain>
</AudioTrack>
<ReturnTrack Id="2">
<LomId Value="0" />
<LomIdView Value="0" />
<IsContentSelected Value="false" />
<EnvelopeModePreferred Value="false" />
<TrackDelay>
<Value Value="0" />
<IsValueSampleBased Value="false" />
</TrackDelay>
<Name>
<EffectiveName Value="A-Reverb" />
<UserName Value="" />
<Annotation Value="" />
<MemorizedFirstClipName Value="" />
</Name>
<ColorIndex Value="142" />
<AutomationEnvelopes>
<Envelopes />
</AutomationEnvelopes>
<TrackGroupId Value="-1" />
<TrackUnfolded Value="false" />
<DevicesListWrapper LomId="0" />
<ClipSlotsListWrapper LomId="0" />
<ViewData Value="{}" />
<DeviceChain>
<AutomationLanes>
<AutomationLanes>
<AutomationLane Id="0">
<SelectedDevice Value="2" />
<SelectedEnvelope Value="2" />
<IsContentSelected Value="false" />
<LaneHeight Value="85" />
</AutomationLane>
</AutomationLanes>
<AreAdditionalAutomationLanesFolded Value="false" />
</AutomationLanes>
<ClipEnvelopeChooserViewState>
<SelectedDevice Value="0" />
<SelectedEnvelope Value="0" />
<PreferModulationVisible Value="false" />
</ClipEnvelopeChooserViewState>
<AudioInputRouting>
<Target Value="AudioIn/External/S0" />
<UpperDisplayString Value="Ext. In" />
<LowerDisplayString Value="1/2" />
</AudioInputRouting>
<MidiInputRouting>
<Target Value="MidiIn/External.All/-1" />
<UpperDisplayString Value="Ext: All Ins" />
<LowerDisplayString Value="" />
</MidiInputRouting>
<AudioOutputRouting>
<Target Value="AudioOut/Master" />
<UpperDisplayString Value="Master" />
<LowerDisplayString Value="" />
</AudioOutputRouting>
<MidiOutputRouting>
<Target Value="MidiOut/None" />
<UpperDisplayString Value="None" />
<LowerDisplayString Value="" />
</MidiOutputRouting>
<Mixer>
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="484">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="2" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="false" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<Sends>
<TrackSendHolder Id="0">
<Send>
<LomId Value="0" />
<Manual Value="0.0003162277571" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="501">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="502">
<LockEnvelope Value="0" />
</ModulationTarget>
</Send>
<Active Value="false" />
</TrackSendHolder>
<TrackSendHolder Id="1">
<Send>
<LomId Value="0" />
<Manual Value="0.0003162277571" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="522">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="523">
<LockEnvelope Value="0" />
</ModulationTarget>
</Send>
<Active Value="false" />
</TrackSendHolder>
</Sends>
<Speaker>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="485">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</Speaker>
<SoloSink Value="false" />
<PanMode Value="0" />
<Pan>
<LomId Value="0" />
<Manual Value="0" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="486">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="487">
<LockEnvelope Value="0" />
</ModulationTarget>
</Pan>
<SplitStereoPanL>
<LomId Value="0" />
<Manual Value="-1" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="16167">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="16168">
<LockEnvelope Value="0" />
</ModulationTarget>
</SplitStereoPanL>
<SplitStereoPanR>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="16169">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="16170">
<LockEnvelope Value="0" />
</ModulationTarget>
</SplitStereoPanR>
<Volume>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1.99526238" />
</MidiControllerRange>
<AutomationTarget Id="488">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="489">
<LockEnvelope Value="0" />
</ModulationTarget>
</Volume>
<ViewStateSesstionTrackWidth Value="93" />
<CrossFadeState>
<LomId Value="0" />
<Manual Value="1" />
<AutomationTarget Id="490">
<LockEnvelope Value="0" />
</AutomationTarget>
</CrossFadeState>
<SendsListWrapper LomId="0" />
</Mixer>
<DeviceChain>
<Devices>
<Reverb Id="2">
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="19085">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="0" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="false" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<OverwriteProtectionNumber Value="2561" />
<PreDelay>
<LomId Value="0" />
<Manual Value="2.5" />
<MidiControllerRange>
<Min Value="0.5" />
<Max Value="250" />
</MidiControllerRange>
<AutomationTarget Id="19086">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19087">
<LockEnvelope Value="0" />
</ModulationTarget>
</PreDelay>
<BandHighOn>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="19088">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</BandHighOn>
<BandLowOn>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="19089">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</BandLowOn>
<BandFreq>
<LomId Value="0" />
<Manual Value="829.999939" />
<MidiControllerRange>
<Min Value="50" />
<Max Value="18000" />
</MidiControllerRange>
<AutomationTarget Id="19090">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19091">
<LockEnvelope Value="0" />
</ModulationTarget>
</BandFreq>
<BandWidth>
<LomId Value="0" />
<Manual Value="5.8499999" />
<MidiControllerRange>
<Min Value="0.5" />
<Max Value="9" />
</MidiControllerRange>
<AutomationTarget Id="19092">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19093">
<LockEnvelope Value="0" />
</ModulationTarget>
</BandWidth>
<SpinOn>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="19094">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</SpinOn>
<EarlyReflectModFreq>
<LomId Value="0" />
<Manual Value="0.2535530031" />
<MidiControllerRange>
<Min Value="0.07400000095" />
<Max Value="1.29999995" />
</MidiControllerRange>
<AutomationTarget Id="19095">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19096">
<LockEnvelope Value="0" />
</ModulationTarget>
</EarlyReflectModFreq>
<EarlyReflectModDepth>
<LomId Value="0" />
<Manual Value="3" />
<MidiControllerRange>
<Min Value="2" />
<Max Value="55" />
</MidiControllerRange>
<AutomationTarget Id="19097">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19098">
<LockEnvelope Value="0" />
</ModulationTarget>
</EarlyReflectModDepth>
<DiffuseDelay>
<LomId Value="0" />
<Manual Value="0.5" />
<MidiControllerRange>
<Min Value="0" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="19099">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19100">
<LockEnvelope Value="0" />
</ModulationTarget>
</DiffuseDelay>
<ShelfHighOn>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="19101">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</ShelfHighOn>
<ShelfHiFreq>
<LomId Value="0" />
<Manual Value="4500.00049" />
<MidiControllerRange>
<Min Value="20" />
<Max Value="16000" />
</MidiControllerRange>
<AutomationTarget Id="19102">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19103">
<LockEnvelope Value="0" />
</ModulationTarget>
</ShelfHiFreq>
<ShelfHiGain>
<LomId Value="0" />
<Manual Value="0.6999999881" />
<MidiControllerRange>
<Min Value="0.200000003" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="19104">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19105">
<LockEnvelope Value="0" />
</ModulationTarget>
</ShelfHiGain>
<ShelfLowOn>
<LomId Value="0" />
<Manual Value="false" />
<AutomationTarget Id="19106">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</ShelfLowOn>
<ShelfLoFreq>
<LomId Value="0" />
<Manual Value="90" />
<MidiControllerRange>
<Min Value="20" />
<Max Value="15000" />
</MidiControllerRange>
<AutomationTarget Id="19107">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19108">
<LockEnvelope Value="0" />
</ModulationTarget>
</ShelfLoFreq>
<ShelfLoGain>
<LomId Value="0" />
<Manual Value="0.75" />
<MidiControllerRange>
<Min Value="0.200000003" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="19109">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19110">
<LockEnvelope Value="0" />
</ModulationTarget>
</ShelfLoGain>
<ChorusOn>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="19111">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</ChorusOn>
<SizeModFreq>
<LomId Value="0" />
<Manual Value="0.01999999955" />
<MidiControllerRange>
<Min Value="0.009999999776" />
<Max Value="8" />
</MidiControllerRange>
<AutomationTarget Id="19112">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19113">
<LockEnvelope Value="0" />
</ModulationTarget>
</SizeModFreq>
<SizeModDepth>
<LomId Value="0" />
<Manual Value="0.01999999955" />
<MidiControllerRange>
<Min Value="0.009999999776" />
<Max Value="4" />
</MidiControllerRange>
<AutomationTarget Id="19114">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19115">
<LockEnvelope Value="0" />
</ModulationTarget>
</SizeModDepth>
<DecayTime>
<LomId Value="0" />
<Manual Value="2500" />
<MidiControllerRange>
<Min Value="200" />
<Max Value="60000" />
</MidiControllerRange>
<AutomationTarget Id="19116">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19117">
<LockEnvelope Value="0" />
</ModulationTarget>
</DecayTime>
<AllPassGain>
<LomId Value="0" />
<Manual Value="0.6000000238" />
<MidiControllerRange>
<Min Value="0.001000000047" />
<Max Value="0.9599999785" />
</MidiControllerRange>
<AutomationTarget Id="19118">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19119">
<LockEnvelope Value="0" />
</ModulationTarget>
</AllPassGain>
<AllPassSize>
<LomId Value="0" />
<Manual Value="0.400000006" />
<MidiControllerRange>
<Min Value="0.05000000075" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="19120">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19121">
<LockEnvelope Value="0" />
</ModulationTarget>
</AllPassSize>
<FreezeOn>
<LomId Value="0" />
<Manual Value="false" />
<AutomationTarget Id="19122">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</FreezeOn>
<FlatOn>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="19123">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</FlatOn>
<CutOn>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="19124">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</CutOn>
<RoomSize>
<LomId Value="0" />
<Manual Value="100.000008" />
<MidiControllerRange>
<Min Value="0.2220000029" />
<Max Value="500" />
</MidiControllerRange>
<AutomationTarget Id="19125">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19126">
<LockEnvelope Value="0" />
</ModulationTarget>
</RoomSize>
<StereoSeparation>
<LomId Value="0" />
<Manual Value="100" />
<MidiControllerRange>
<Min Value="0" />
<Max Value="120" />
</MidiControllerRange>
<AutomationTarget Id="19127">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19128">
<LockEnvelope Value="0" />
</ModulationTarget>
</StereoSeparation>
<StereoSeparationOnDrySignal Value="false" />
<RoomType>
<LomId Value="0" />
<Manual Value="2" />
<AutomationTarget Id="19129">
<LockEnvelope Value="0" />
</AutomationTarget>
</RoomType>
<MixReflect>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="0.02999999933" />
<Max Value="1.99530005" />
</MidiControllerRange>
<AutomationTarget Id="19130">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19131">
<LockEnvelope Value="0" />
</ModulationTarget>
</MixReflect>
<MixDiffuse>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="0.02999999933" />
<Max Value="1.99530005" />
</MidiControllerRange>
<AutomationTarget Id="19132">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19133">
<LockEnvelope Value="0" />
</ModulationTarget>
</MixDiffuse>
<MixDirect>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="0" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="19134">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="19135">
<LockEnvelope Value="0" />
</ModulationTarget>
</MixDirect>
</Reverb>
</Devices>
</DeviceChain>
<FreezeSequencer>
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="491">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="0" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="false" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<ClipSlotList />
<MonitoringEnum Value="1" />
<Sample>
<ArrangerAutomation>
<Events />
<AutomationTransformViewState>
<IsTransformPending Value="false" />
<TimeAndValueTransforms />
</AutomationTransformViewState>
</ArrangerAutomation>
</Sample>
<VolumeModulationTarget Id="492">
<LockEnvelope Value="0" />
</VolumeModulationTarget>
<TranspositionModulationTarget Id="493">
<LockEnvelope Value="0" />
</TranspositionModulationTarget>
<GrainSizeModulationTarget Id="494">
<LockEnvelope Value="0" />
</GrainSizeModulationTarget>
<FluxModulationTarget Id="495">
<LockEnvelope Value="0" />
</FluxModulationTarget>
<SampleOffsetModulationTarget Id="496">
<LockEnvelope Value="0" />
</SampleOffsetModulationTarget>
<PitchViewScrollPosition Value="-1073741824" />
<SampleOffsetModulationScrollPosition Value="-1073741824" />
<Recorder>
<IsArmed Value="false" />
<TakeCounter Value="1" />
</Recorder>
</FreezeSequencer>
</DeviceChain>
</ReturnTrack>
<ReturnTrack Id="3">
<LomId Value="0" />
<LomIdView Value="0" />
<IsContentSelected Value="false" />
<EnvelopeModePreferred Value="false" />
<TrackDelay>
<Value Value="0" />
<IsValueSampleBased Value="false" />
</TrackDelay>
<Name>
<EffectiveName Value="B-Delay" />
<UserName Value="" />
<Annotation Value="" />
<MemorizedFirstClipName Value="" />
</Name>
<ColorIndex Value="143" />
<AutomationEnvelopes>
<Envelopes />
</AutomationEnvelopes>
<TrackGroupId Value="-1" />
<TrackUnfolded Value="false" />
<DevicesListWrapper LomId="0" />
<ClipSlotsListWrapper LomId="0" />
<ViewData Value="{}" />
<DeviceChain>
<AutomationLanes>
<AutomationLanes>
<AutomationLane Id="0">
<SelectedDevice Value="1" />
<SelectedEnvelope Value="1" />
<IsContentSelected Value="false" />
<LaneHeight Value="85" />
</AutomationLane>
</AutomationLanes>
<AreAdditionalAutomationLanesFolded Value="false" />
</AutomationLanes>
<ClipEnvelopeChooserViewState>
<SelectedDevice Value="0" />
<SelectedEnvelope Value="0" />
<PreferModulationVisible Value="false" />
</ClipEnvelopeChooserViewState>
<AudioInputRouting>
<Target Value="AudioIn/External/S0" />
<UpperDisplayString Value="Ext. In" />
<LowerDisplayString Value="1/2" />
</AudioInputRouting>
<MidiInputRouting>
<Target Value="MidiIn/External.All/-1" />
<UpperDisplayString Value="Ext: All Ins" />
<LowerDisplayString Value="" />
</MidiInputRouting>
<AudioOutputRouting>
<Target Value="AudioOut/Master" />
<UpperDisplayString Value="Master" />
<LowerDisplayString Value="" />
</AudioOutputRouting>
<MidiOutputRouting>
<Target Value="MidiOut/None" />
<UpperDisplayString Value="None" />
<LowerDisplayString Value="" />
</MidiOutputRouting>
<Mixer>
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="503">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="0" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="false" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<Sends>
<TrackSendHolder Id="0">
<Send>
<LomId Value="0" />
<Manual Value="0.0003162277571" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="504">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="505">
<LockEnvelope Value="0" />
</ModulationTarget>
</Send>
<Active Value="false" />
</TrackSendHolder>
<TrackSendHolder Id="1">
<Send>
<LomId Value="0" />
<Manual Value="0.0003162277571" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="524">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="525">
<LockEnvelope Value="0" />
</ModulationTarget>
</Send>
<Active Value="false" />
</TrackSendHolder>
</Sends>
<Speaker>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="506">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</Speaker>
<SoloSink Value="false" />
<PanMode Value="0" />
<Pan>
<LomId Value="0" />
<Manual Value="0" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="507">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="508">
<LockEnvelope Value="0" />
</ModulationTarget>
</Pan>
<SplitStereoPanL>
<LomId Value="0" />
<Manual Value="-1" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="16171">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="16172">
<LockEnvelope Value="0" />
</ModulationTarget>
</SplitStereoPanL>
<SplitStereoPanR>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="16173">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="16174">
<LockEnvelope Value="0" />
</ModulationTarget>
</SplitStereoPanR>
<Volume>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1.99526238" />
</MidiControllerRange>
<AutomationTarget Id="509">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="510">
<LockEnvelope Value="0" />
</ModulationTarget>
</Volume>
<ViewStateSesstionTrackWidth Value="93" />
<CrossFadeState>
<LomId Value="0" />
<Manual Value="1" />
<AutomationTarget Id="511">
<LockEnvelope Value="0" />
</AutomationTarget>
</CrossFadeState>
<SendsListWrapper LomId="0" />
</Mixer>
<DeviceChain>
<Devices>
<Delay Id="7">
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="10578">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="1" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="true" />
<UserName Value="Delay" />
<Annotation Value="" />
<SourceContext>
<Value>
<BranchSourceContext Id="0">
<OriginalFileRef>
<FileRef Id="0">
<HasRelativePath Value="true" />
<RelativePathType Value="5" />
<RelativePath>
<RelativePathElement Id="9" Dir="Devices" />
<RelativePathElement Id="10" Dir="Audio Effects" />
<RelativePathElement Id="11" Dir="Simple Delay" />
</RelativePath>
<Name Value="Dotted Eighth Note.adv" />
<Type Value="2" />
<Data />
<RefersToFolder Value="false" />
<SearchHint>
<PathHint />
<FileSize Value="0" />
<Crc Value="0" />
<MaxCrcSize Value="0" />
<HasExtendedInfo Value="false" />
</SearchHint>
<LivePackName Value="Core Library" />
<LivePackId Value="www.ableton.com/0" />
</FileRef>
</OriginalFileRef>
<BrowserContentPath Value="query:AudioFx#Simple%20Delay:Dotted%20Eighth%20Note.adv" />
<PresetRef>
<FilePresetRef Id="0">
<FileRef>
<HasRelativePath Value="true" />
<RelativePathType Value="5" />
<RelativePath>
<RelativePathElement Id="9" Dir="Devices" />
<RelativePathElement Id="10" Dir="Audio Effects" />
<RelativePathElement Id="11" Dir="Simple Delay" />
</RelativePath>
<Name Value="Dotted Eighth Note.adv" />
<Type Value="2" />
<Data />
<RefersToFolder Value="false" />
<SearchHint>
<PathHint />
<FileSize Value="0" />
<Crc Value="0" />
<MaxCrcSize Value="0" />
<HasExtendedInfo Value="false" />
</SearchHint>
<LivePackName Value="Core Library" />
<LivePackId Value="www.ableton.com/0" />
</FileRef>
</FilePresetRef>
</PresetRef>
<BranchDeviceId Value="device:ableton:audiofx:CrossDelay?n=Simple%20Delay" />
</BranchSourceContext>
</Value>
</SourceContext>
<OverwriteProtectionNumber Value="2561" />
<DelayLine_SmoothingMode>
<LomId Value="0" />
<Manual Value="0" />
<AutomationTarget Id="17335">
<LockEnvelope Value="0" />
</AutomationTarget>
</DelayLine_SmoothingMode>
<DelayLine_Link>
<LomId Value="0" />
<Manual Value="false" />
<AutomationTarget Id="10579">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</DelayLine_Link>
<DelayLine_PingPong>
<LomId Value="0" />
<Manual Value="false" />
<AutomationTarget Id="17336">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</DelayLine_PingPong>
<DelayLine_SyncL>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="10580">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</DelayLine_SyncL>
<DelayLine_SyncR>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="10586">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</DelayLine_SyncR>
<DelayLine_TimeL>
<LomId Value="0" />
<Manual Value="0.02209999785" />
<MidiControllerRange>
<Min Value="0.001000000047" />
<Max Value="5" />
</MidiControllerRange>
<AutomationTarget Id="17337">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="17338">
<LockEnvelope Value="0" />
</ModulationTarget>
</DelayLine_TimeL>
<DelayLine_TimeR>
<LomId Value="0" />
<Manual Value="0.02289999276" />
<MidiControllerRange>
<Min Value="0.001000000047" />
<Max Value="5" />
</MidiControllerRange>
<AutomationTarget Id="17339">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="17340">
<LockEnvelope Value="0" />
</ModulationTarget>
</DelayLine_TimeR>
<DelayLine_SimpleDelayTimeL>
<LomId Value="0" />
<Manual Value="22.1000004" />
<MidiControllerRange>
<Min Value="1" />
<Max Value="300" />
</MidiControllerRange>
<AutomationTarget Id="10584">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="10585">
<LockEnvelope Value="0" />
</ModulationTarget>
</DelayLine_SimpleDelayTimeL>
<DelayLine_SimpleDelayTimeR>
<LomId Value="0" />
<Manual Value="22.8999996" />
<MidiControllerRange>
<Min Value="1" />
<Max Value="300" />
</MidiControllerRange>
<AutomationTarget Id="10590">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="10591">
<LockEnvelope Value="0" />
</ModulationTarget>
</DelayLine_SimpleDelayTimeR>
<DelayLine_PingPongDelayTimeL>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="1" />
<Max Value="999" />
</MidiControllerRange>
<AutomationTarget Id="17341">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="17342">
<LockEnvelope Value="0" />
</ModulationTarget>
</DelayLine_PingPongDelayTimeL>
<DelayLine_PingPongDelayTimeR>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="1" />
<Max Value="999" />
</MidiControllerRange>
<AutomationTarget Id="17343">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="17344">
<LockEnvelope Value="0" />
</ModulationTarget>
</DelayLine_PingPongDelayTimeR>
<DelayLine_SyncedSixteenthL>
<LomId Value="0" />
<Manual Value="2" />
<AutomationTarget Id="10581">
<LockEnvelope Value="0" />
</AutomationTarget>
</DelayLine_SyncedSixteenthL>
<DelayLine_SyncedSixteenthR>
<LomId Value="0" />
<Manual Value="2" />
<AutomationTarget Id="10587">
<LockEnvelope Value="0" />
</AutomationTarget>
</DelayLine_SyncedSixteenthR>
<DelayLine_OffsetL>
<LomId Value="0" />
<Manual Value="0" />
<MidiControllerRange>
<Min Value="-0.3330000043" />
<Max Value="0.3330000043" />
</MidiControllerRange>
<AutomationTarget Id="10582">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="10583">
<LockEnvelope Value="0" />
</ModulationTarget>
</DelayLine_OffsetL>
<DelayLine_OffsetR>
<LomId Value="0" />
<Manual Value="0" />
<MidiControllerRange>
<Min Value="-0.3330000043" />
<Max Value="0.3330000043" />
</MidiControllerRange>
<AutomationTarget Id="10588">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="10589">
<LockEnvelope Value="0" />
</ModulationTarget>
</DelayLine_OffsetR>
<DelayLine_CompatibilityMode Value="0" />
<Feedback>
<LomId Value="0" />
<Manual Value="0.2099999934" />
<MidiControllerRange>
<Min Value="0" />
<Max Value="0.9499999881" />
</MidiControllerRange>
<AutomationTarget Id="10592">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="10593">
<LockEnvelope Value="0" />
</ModulationTarget>
</Feedback>
<Freeze>
<LomId Value="0" />
<Manual Value="false" />
<AutomationTarget Id="17345">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</Freeze>
<Filter_On>
<LomId Value="0" />
<Manual Value="false" />
<AutomationTarget Id="17346">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</Filter_On>
<Filter_Frequency>
<LomId Value="0" />
<Manual Value="999.999878" />
<MidiControllerRange>
<Min Value="49.9999962" />
<Max Value="18000.0059" />
</MidiControllerRange>
<AutomationTarget Id="17347">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="17348">
<LockEnvelope Value="0" />
</ModulationTarget>
</Filter_Frequency>
<Filter_Bandwidth>
<LomId Value="0" />
<Manual Value="8" />
<MidiControllerRange>
<Min Value="0.5" />
<Max Value="9" />
</MidiControllerRange>
<AutomationTarget Id="17349">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="17350">
<LockEnvelope Value="0" />
</ModulationTarget>
</Filter_Bandwidth>
<Modulation_Frequency>
<LomId Value="0" />
<Manual Value="0.5" />
<MidiControllerRange>
<Min Value="0.01000000071" />
<Max Value="39.9999962" />
</MidiControllerRange>
<AutomationTarget Id="17351">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="17352">
<LockEnvelope Value="0" />
</ModulationTarget>
</Modulation_Frequency>
<Modulation_AmountTime>
<LomId Value="0" />
<Manual Value="0" />
<MidiControllerRange>
<Min Value="0" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="17353">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="17354">
<LockEnvelope Value="0" />
</ModulationTarget>
</Modulation_AmountTime>
<Modulation_AmountFilter>
<LomId Value="0" />
<Manual Value="0" />
<MidiControllerRange>
<Min Value="0" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="17355">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="17356">
<LockEnvelope Value="0" />
</ModulationTarget>
</Modulation_AmountFilter>
<DryWet>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="0" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="10594">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="10595">
<LockEnvelope Value="0" />
</ModulationTarget>
</DryWet>
<DryWetMode Value="1" />
</Delay>
</Devices>
</DeviceChain>
<FreezeSequencer>
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="512">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="0" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="false" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<ClipSlotList />
<MonitoringEnum Value="1" />
<Sample>
<ArrangerAutomation>
<Events />
<AutomationTransformViewState>
<IsTransformPending Value="false" />
<TimeAndValueTransforms />
</AutomationTransformViewState>
</ArrangerAutomation>
</Sample>
<VolumeModulationTarget Id="513">
<LockEnvelope Value="0" />
</VolumeModulationTarget>
<TranspositionModulationTarget Id="514">
<LockEnvelope Value="0" />
</TranspositionModulationTarget>
<GrainSizeModulationTarget Id="515">
<LockEnvelope Value="0" />
</GrainSizeModulationTarget>
<FluxModulationTarget Id="516">
<LockEnvelope Value="0" />
</FluxModulationTarget>
<SampleOffsetModulationTarget Id="517">
<LockEnvelope Value="0" />
</SampleOffsetModulationTarget>
<PitchViewScrollPosition Value="-1073741824" />
<SampleOffsetModulationScrollPosition Value="-1073741824" />
<Recorder>
<IsArmed Value="false" />
<TakeCounter Value="1" />
</Recorder>
</FreezeSequencer>
</DeviceChain>
</ReturnTrack>
</Tracks>
<MasterTrack>
<LomId Value="0" />
<LomIdView Value="0" />
<IsContentSelected Value="false" />
<EnvelopeModePreferred Value="false" />
<TrackDelay>
<Value Value="0" />
<IsValueSampleBased Value="false" />
</TrackDelay>
<Name>
<EffectiveName Value="Master" />
<UserName Value="" />
<Annotation Value="" />
<MemorizedFirstClipName Value="" />
</Name>
<ColorIndex Value="166" />
<AutomationEnvelopes>
<Envelopes>
<AutomationEnvelope Id="0">
<EnvelopeTarget>
<PointeeId Value="10" />
</EnvelopeTarget>
<Automation>
<Events>
<EnumEvent Id="0" Time="-63072000" Value="201" />
</Events>
<AutomationTransformViewState>
<IsTransformPending Value="false" />
<TimeAndValueTransforms />
</AutomationTransformViewState>
</Automation>
</AutomationEnvelope>
<AutomationEnvelope Id="1">
<EnvelopeTarget>
<PointeeId Value="8" />
</EnvelopeTarget>
<Automation>
<Events>
<FloatEvent Id="0" Time="-63072000" Value="{{BPM}}" />
</Events>
<AutomationTransformViewState>
<IsTransformPending Value="false" />
<TimeAndValueTransforms />
</AutomationTransformViewState>
</Automation>
</AutomationEnvelope>
</Envelopes>
</AutomationEnvelopes>
<TrackGroupId Value="-1" />
<TrackUnfolded Value="false" />
<DevicesListWrapper LomId="0" />
<ClipSlotsListWrapper LomId="0" />
<ViewData Value="{}" />
<DeviceChain>
<AutomationLanes>
<AutomationLanes>
<AutomationLane Id="0">
<SelectedDevice Value="1" />
<SelectedEnvelope Value="2" />
<IsContentSelected Value="false" />
<LaneHeight Value="85" />
</AutomationLane>
</AutomationLanes>
<AreAdditionalAutomationLanesFolded Value="false" />
</AutomationLanes>
<ClipEnvelopeChooserViewState>
<SelectedDevice Value="0" />
<SelectedEnvelope Value="0" />
<PreferModulationVisible Value="false" />
</ClipEnvelopeChooserViewState>
<AudioInputRouting>
<Target Value="AudioIn/External/S0" />
<UpperDisplayString Value="Ext. In" />
<LowerDisplayString Value="1/2" />
</AudioInputRouting>
<MidiInputRouting>
<Target Value="MidiIn/External.All/-1" />
<UpperDisplayString Value="Ext: All Ins" />
<LowerDisplayString Value="" />
</MidiInputRouting>
<AudioOutputRouting>
<Target Value="AudioOut/External/S0" />
<UpperDisplayString Value="Ext. Out" />
<LowerDisplayString Value="1/2" />
</AudioOutputRouting>
<MidiOutputRouting>
<Target Value="MidiOut/None" />
<UpperDisplayString Value="None" />
<LowerDisplayString Value="" />
</MidiOutputRouting>
<Mixer>
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="1">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="2" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="false" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<Sends />
<Speaker>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="2">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</Speaker>
<SoloSink Value="false" />
<PanMode Value="0" />
<Pan>
<LomId Value="0" />
<Manual Value="0" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="3">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="4">
<LockEnvelope Value="0" />
</ModulationTarget>
</Pan>
<SplitStereoPanL>
<LomId Value="0" />
<Manual Value="-1" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="16175">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="16176">
<LockEnvelope Value="0" />
</ModulationTarget>
</SplitStereoPanL>
<SplitStereoPanR>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="16177">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="16178">
<LockEnvelope Value="0" />
</ModulationTarget>
</SplitStereoPanR>
<Volume>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1.99526238" />
</MidiControllerRange>
<AutomationTarget Id="5">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="6">
<LockEnvelope Value="0" />
</ModulationTarget>
</Volume>
<ViewStateSesstionTrackWidth Value="93" />
<CrossFadeState>
<LomId Value="0" />
<Manual Value="1" />
<AutomationTarget Id="7">
<LockEnvelope Value="0" />
</AutomationTarget>
</CrossFadeState>
<SendsListWrapper LomId="0" />
<Tempo>
<LomId Value="0" />
<Manual Value="{{BPM}}" />
<MidiControllerRange>
<Min Value="60" />
<Max Value="200" />
</MidiControllerRange>
<AutomationTarget Id="8">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="9">
<LockEnvelope Value="0" />
</ModulationTarget>
</Tempo>
<TimeSignature>
<LomId Value="0" />
<Manual Value="201" />
<AutomationTarget Id="10">
<LockEnvelope Value="0" />
</AutomationTarget>
</TimeSignature>
<GlobalGrooveAmount>
<LomId Value="0" />
<Manual Value="100" />
<MidiControllerRange>
<Min Value="0" />
<Max Value="131.25" />
</MidiControllerRange>
<AutomationTarget Id="11">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="12">
<LockEnvelope Value="0" />
</ModulationTarget>
</GlobalGrooveAmount>
<CrossFade>
<LomId Value="0" />
<Manual Value="0" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="13">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="14">
<LockEnvelope Value="0" />
</ModulationTarget>
</CrossFade>
<TempoAutomationViewBottom Value="60" />
<TempoAutomationViewTop Value="200" />
</Mixer>
<FreezeSequencer>
<AudioSequencer Id="0">
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="15">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="0" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="false" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<ClipSlotList />
<MonitoringEnum Value="1" />
<Sample>
<ArrangerAutomation>
<Events />
<AutomationTransformViewState>
<IsTransformPending Value="false" />
<TimeAndValueTransforms />
</AutomationTransformViewState>
</ArrangerAutomation>
</Sample>
<VolumeModulationTarget Id="16">
<LockEnvelope Value="0" />
</VolumeModulationTarget>
<TranspositionModulationTarget Id="17">
<LockEnvelope Value="0" />
</TranspositionModulationTarget>
<GrainSizeModulationTarget Id="18">
<LockEnvelope Value="0" />
</GrainSizeModulationTarget>
<FluxModulationTarget Id="19">
<LockEnvelope Value="0" />
</FluxModulationTarget>
<SampleOffsetModulationTarget Id="20">
<LockEnvelope Value="0" />
</SampleOffsetModulationTarget>
<PitchViewScrollPosition Value="-1073741824" />
<SampleOffsetModulationScrollPosition Value="-1073741824" />
<Recorder>
<IsArmed Value="false" />
<TakeCounter Value="1" />
</Recorder>
</AudioSequencer>
</FreezeSequencer>
<DeviceChain>
<Devices />
</DeviceChain>
</DeviceChain>
</MasterTrack>
<PreHearTrack>
<LomId Value="0" />
<LomIdView Value="0" />
<IsContentSelected Value="false" />
<EnvelopeModePreferred Value="false" />
<TrackDelay>
<Value Value="0" />
<IsValueSampleBased Value="false" />
</TrackDelay>
<Name>
<EffectiveName Value="Master" />
<UserName Value="" />
<Annotation Value="" />
<MemorizedFirstClipName Value="" />
</Name>
<ColorIndex Value="0" />
<AutomationEnvelopes>
<Envelopes />
</AutomationEnvelopes>
<TrackGroupId Value="-1" />
<TrackUnfolded Value="false" />
<DevicesListWrapper LomId="0" />
<ClipSlotsListWrapper LomId="0" />
<ViewData Value="{}" />
<DeviceChain>
<AutomationLanes>
<AutomationLanes>
<AutomationLane Id="0">
<SelectedDevice Value="0" />
<SelectedEnvelope Value="0" />
<IsContentSelected Value="false" />
<LaneHeight Value="85" />
</AutomationLane>
</AutomationLanes>
<AreAdditionalAutomationLanesFolded Value="false" />
</AutomationLanes>
<ClipEnvelopeChooserViewState>
<SelectedDevice Value="0" />
<SelectedEnvelope Value="0" />
<PreferModulationVisible Value="false" />
</ClipEnvelopeChooserViewState>
<AudioInputRouting>
<Target Value="AudioIn/External/S0" />
<UpperDisplayString Value="Ext. In" />
<LowerDisplayString Value="1/2" />
</AudioInputRouting>
<MidiInputRouting>
<Target Value="MidiIn/External.All/-1" />
<UpperDisplayString Value="Ext: All Ins" />
<LowerDisplayString Value="" />
</MidiInputRouting>
<AudioOutputRouting>
<Target Value="AudioOut/External/S0" />
<UpperDisplayString Value="Ext. Out" />
<LowerDisplayString Value="1/2" />
</AudioOutputRouting>
<MidiOutputRouting>
<Target Value="MidiOut/None" />
<UpperDisplayString Value="None" />
<LowerDisplayString Value="" />
</MidiOutputRouting>
<Mixer>
<LomId Value="0" />
<LomIdView Value="0" />
<IsExpanded Value="true" />
<On>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="21">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</On>
<ParametersListWrapper LomId="0" />
<LastSelectedTimeableIndex Value="0" />
<LastSelectedClipEnvelopeIndex Value="0" />
<LastPresetRef>
<Value />
</LastPresetRef>
<LockedScripts />
<IsFolded Value="false" />
<ShouldShowPresetName Value="false" />
<UserName Value="" />
<Annotation Value="" />
<SourceContext>
<Value />
</SourceContext>
<Sends />
<Speaker>
<LomId Value="0" />
<Manual Value="true" />
<AutomationTarget Id="22">
<LockEnvelope Value="0" />
</AutomationTarget>
<MidiCCOnOffThresholds>
<Min Value="64" />
<Max Value="127" />
</MidiCCOnOffThresholds>
</Speaker>
<SoloSink Value="false" />
<PanMode Value="0" />
<Pan>
<LomId Value="0" />
<Manual Value="0" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="23">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="24">
<LockEnvelope Value="0" />
</ModulationTarget>
</Pan>
<SplitStereoPanL>
<LomId Value="0" />
<Manual Value="-1" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="16179">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="16180">
<LockEnvelope Value="0" />
</ModulationTarget>
</SplitStereoPanL>
<SplitStereoPanR>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="-1" />
<Max Value="1" />
</MidiControllerRange>
<AutomationTarget Id="16181">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="16182">
<LockEnvelope Value="0" />
</ModulationTarget>
</SplitStereoPanR>
<Volume>
<LomId Value="0" />
<Manual Value="1" />
<MidiControllerRange>
<Min Value="0.0003162277571" />
<Max Value="1.99526238" />
</MidiControllerRange>
<AutomationTarget Id="25">
<LockEnvelope Value="0" />
</AutomationTarget>
<ModulationTarget Id="26">
<LockEnvelope Value="0" />
</ModulationTarget>
</Volume>
<ViewStateSesstionTrackWidth Value="74" />
<CrossFadeState>
<LomId Value="0" />
<Manual Value="1" />
<AutomationTarget Id="27">
<LockEnvelope Value="0" />
</AutomationTarget>
</CrossFadeState>
<SendsListWrapper LomId="0" />
</Mixer>
<DeviceChain>
<Devices />
</DeviceChain>
</DeviceChain>
</PreHearTrack>
<SendsPre>
<SendPreBool Id="0" Value="false" />
<SendPreBool Id="1" Value="false" />
</SendsPre>
<SceneNames>
<Scene Id="0" Value=" 1">
<Annotation Value="" />
<ColorIndex Value="0" />
<LomId Value="0" />
<ClipSlotsListWrapper LomId="0" />
</Scene>
<Scene Id="1" Value=" 2">
<Annotation Value="" />
<ColorIndex Value="0" />
<LomId Value="0" />
<ClipSlotsListWrapper LomId="0" />
</Scene>
<Scene Id="2" Value=" 3">
<Annotation Value="" />
<ColorIndex Value="0" />
<LomId Value="0" />
<ClipSlotsListWrapper LomId="0" />
</Scene>
<Scene Id="3" Value=" 4">
<Annotation Value="" />
<ColorIndex Value="0" />
<LomId Value="0" />
<ClipSlotsListWrapper LomId="0" />
</Scene>
<Scene Id="4" Value=" 5">
<Annotation Value="" />
<ColorIndex Value="0" />
<LomId Value="0" />
<ClipSlotsListWrapper LomId="0" />
</Scene>
<Scene Id="5" Value=" 6">
<Annotation Value="" />
<ColorIndex Value="0" />
<LomId Value="0" />
<ClipSlotsListWrapper LomId="0" />
</Scene>
<Scene Id="6" Value=" 7">
<Annotation Value="" />
<ColorIndex Value="0" />
<LomId Value="0" />
<ClipSlotsListWrapper LomId="0" />
</Scene>
<Scene Id="7" Value=" 8">
<Annotation Value="" />
<ColorIndex Value="0" />
<LomId Value="0" />
<ClipSlotsListWrapper LomId="0" />
</Scene>
</SceneNames>
<Transport>
<PhaseNudgeTempo Value="10" />
<LoopOn Value="false" />
<LoopStart Value="8" />
<LoopLength Value="16" />
<LoopIsSongStart Value="false" />
<CurrentTime Value="0" />
<PunchIn Value="false" />
<PunchOut Value="false" />
<MetronomeTickDuration Value="0" />
<DrawMode Value="false" />
</Transport>
<SongMasterValues>
<SessionScrollerPos X="0" Y="0" />
</SongMasterValues>
<GlobalQuantisation Value="4" />
<AutoQuantisation Value="0" />
<Grid>
<FixedNumerator Value="1" />
<FixedDenominator Value="16" />
<GridIntervalPixel Value="20" />
<Ntoles Value="2" />
<SnapToGrid Value="true" />
<Fixed Value="false" />
</Grid>
<ScaleInformation>
<RootNote Value="{{ROOT}}" />
<Name Value="{{SCALE}}" />
</ScaleInformation>
<SmpteFormat Value="0" />
<TimeSelection>
<AnchorTime Value="0" />
<OtherTime Value="0" />
</TimeSelection>
<SequencerNavigator>
<BeatTimeHelper>
<CurrentZoom Value="0.254945054945054927" />
</BeatTimeHelper>
<ScrollerPos X="0" Y="0" />
<ClientSize X="754" Y="676" />
</SequencerNavigator>
<ViewStateLaunchPanel Value="false" />
<ViewStateEnvelopePanel Value="false" />
<ViewStateSamplePanel Value="true" />
<ContentSplitterProperties>
<Open Value="true" />
<Size Value="35" />
</ContentSplitterProperties>
<ViewStateFxSlotCount Value="4" />
<ViewStateSessionMixerHeight Value="120" />
<Locators>
<Locators>{{LOCATORS}}</Locators>
</Locators>
<DetailClipKeyMidis />
<TracksListWrapper LomId="0" />
<VisibleTracksListWrapper LomId="0" />
<ReturnTracksListWrapper LomId="0" />
<ScenesListWrapper LomId="0" />
<CuePointsListWrapper LomId="0" />
<ChooserBar Value="0" />
<Annotation Value="" />
<SoloOrPflSavedValue Value="true" />
<SoloInPlace Value="true" />
<CrossfadeCurve Value="2" />
<LatencyCompensation Value="2" />
<HighlightedTrackIndex Value="0" />
<GroovePool>
<Grooves />
</GroovePool>
<AutomationMode Value="false" />
<SnapAutomationToGrid Value="true" />
<ArrangementOverdub Value="false" />
<ColorSequenceIndex Value="5" />
<AutoColorPickerForPlayerAndGroupTracks>
<NextColorIndex Value="12" />
</AutoColorPickerForPlayerAndGroupTracks>
<AutoColorPickerForReturnAndMasterTracks>
<NextColorIndex Value="3" />
</AutoColorPickerForReturnAndMasterTracks>
<ViewData Value="{}" />
<MidiFoldIn Value="false" />
<MidiPrelisten Value="false" />
<UseWarperLegacyHiQMode Value="false" />
<VideoWindowRect Top="-2147483648" Left="-2147483648" Bottom="-2147483648" Right="-2147483648" />
<ShowVideoWindow Value="true" />
<TrackHeaderWidth Value="93" />
<ViewStateArrangerHasDetail Value="true" />
<ViewStateSessionHasDetail Value="true" />
<ViewStateDetailIsSample Value="false" />
<ViewStates>
<SessionIO Value="1" />
<SessionSends Value="1" />
<SessionReturns Value="1" />
<SessionMixer Value="1" />
<SessionTrackDelay Value="0" />
<SessionCrossFade Value="0" />
<SessionShowOverView Value="0" />
<ArrangerIO Value="1" />
<ArrangerReturns Value="1" />
<ArrangerMixer Value="1" />
<ArrangerTrackDelay Value="0" />
<ArrangerShowOverView Value="1" />
</ViewStates>
</LiveSet>
</Ableton>
`,ta=e=>e.replace(/[\u0000-\u001f]/g,` `).replace(/[&<>"]/g,e=>({"&":`&amp;`,"<":`&lt;`,">":`&gt;`,'"':`&quot;`})[e]).replace(/\{\{/g,`&#123;&#123;`),na=(e,t)=>e.replace(/\{\{(\w+)\}\}/g,(e,n)=>String(t[n])),ra=[1,9,12,5,10,14,7,3],ia=/<((?:\w*ModulationTarget)|AutomationTarget|ControllerTargets\.\d+) Id="\d+">/g;function aa(e,t){let n=e.indexOf(`<${t} `),r=e.indexOf(`</${t}>`)+t.length+4;return{around:`${e.slice(0,n)}{{CLIPS}}
${e.slice(r)}`,clip:e.slice(n,r)}}function oa({bpm:e,audio:t,midi:n=[],key:r=null,markers:i=[]}){let a=Number(/<VolumeModulationTarget Id="(\d+)"/.exec(ea)[1]);for(let e of ea.matchAll(/ Id="(\d+)"/g))a=Math.max(a,Number(e[1])+1);let o=ea.indexOf(`<AudioTrack `),s=ea.indexOf(`</AudioTrack>`)+14,c=e=>e.replace(ia,(e,t)=>`<${t} Id="${a++}">`),l=aa(ea.slice(o,s),`AudioClip`),u=t?.tracks??[],d=u.map((n,r)=>{let i=ra[r%ra.length],a={NAME:ta(n.name),FILE:ta(n.file),DATE:Math.floor((t.date??Date.now())/1e3),CLIPCOLOR:i,FRAMES:n.frames,RATE:t.sampleRate,MARKER:60/e*.03125},o=n.clips.map((e,t)=>na(l.clip,{...a,CLIP:t,START:e.start,END:e.end,CLIPNAME:ta(n.name)+(e.tail?` tail`:``)})).join(``);return na(c(l.around),{...a,TRACK:100+r,TRACKCOLOR:140+i,CLIPS:o})}).join(``),f=aa(di,`MidiClip`),p=n.map((e,t)=>{let n=u.length+t,r=ra[n%ra.length],i=e.clips.map((t,n)=>na(f.clip,{CLIP:n,START:t.start,END:t.end,LENGTH:t.end-t.start,CLIPNAME:ta(t.name??e.name),CLIPCOLOR:r,KEYTRACKS:function(e){let t=new Map;for(let n of[...e].sort((e,t)=>e.start-t.start))t.set(n.pitch,[...t.get(n.pitch)??[],n]);let n=1;return[...t].sort((e,t)=>e[0]-t[0]).map(([e,t],r)=>`
<KeyTrack Id="${r}">
<Notes>
${t.map(e=>`<MidiNoteEvent Time="${e.start}" Duration="${e.length}" Velocity="${e.velocity}" OffVelocity="64" IsEnabled="true" NoteId="${n++}" />`).join(`
`)}
</Notes>
<MidiKey Value="${e}" />
</KeyTrack>`).join(``)}(t.notes),NEXTNOTE:t.notes.length+1})).join(``);return na(c(f.around),{NAME:ta(e.name),TRACK:100+n,TRACKCOLOR:140+r,CLIPS:i})}).join(``),m=i.map((e,t)=>`
<Locator Id="${t}">
<LomId Value="0" />
<Time Value="${e.beat}" />
<Name Value="${ta(e.name)}" />
<Annotation Value="" />
<IsSongStart Value="false" />
</Locator>`).join(``)+`
`;return na(ea.slice(0,o)+d+p+ea.slice(s),{BPM:e,NEXT:a,ROOT:r?.root??0,SCALE:r?.mode===`minor`?`Minor`:`Major`,LOCATORS:m})}var sa=(e,t,n,r=null,i=[],a=Date.now())=>oa({bpm:e,audio:{sampleRate:t,tracks:n,date:a},key:r,markers:i});function ca(e,t,n,r){let i=e.rows[t],a=new Set(e.sections.flatMap(e=>[e.start,e.start+e.len]).map(e=>e*4)),o=[];for(let e=n;e<r;e++){if(ri(i,e)<0)continue;let t=o[o.length-1],r=(e-n)*4;t?.end===r&&!a.has(e)?t.end+=4:o.push({start:r,end:r+4})}return o}function la(e,t,n){let r=ui(e);return e.sections.flatMap((e,i)=>{let a=Math.max(t,e.start*4);return a<Math.min(n,(e.start+e.len)*4)?[{beat:(a-t)*4,name:r[i].text}]:[]})}var ua=2**23*10**-3.6;async function da(e,t,n,r){let i=r*60/n,a=(t.size-44)/6,o=a/i,s=async(e,n)=>{let r=e=>44+Math.min(a,Math.round(e*i))*6,o=new Uint8Array(await t.slice(r(e),r(n)).arrayBuffer());for(let e=0;e<o.length;e+=3)if(Math.abs((o[e]|o[e+1]<<8|o[e+2]<<16)<<8>>8)>ua)return!0;return!1},c=[];for(let[t,n]of e.entries()){c.push(n);let r=e[t+1]?.start??o,i=n.end;for(;i<r-.001&&await s(i,Math.min(r,i+4));)i=Math.min(r,i+4);i>n.end&&c.push({start:n.end,end:i,tail:!0})}return c}async function eo(e,t,n,r,a=null,o=[]){let s=`${ee(e)} Project`,c=r.map(e=>({...e,file:`${String(e.number).padStart(2,`0`)} ${ee(e.name)}.wav`})),l=[];for(let e of c)l.push({name:e.name,file:e.file,frames:(e.data.size-44)/6,clips:await da(e.clips,e.data,t,n)});let u=sa(t,n,l,a,o),d=await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream(`gzip`))).blob();return i([{name:`${s}/Ableton Project Info/`,data:new Blob([]),crc:0},{name:`${s}/${ee(e)}.als`,data:d,crc:await an(d)},...c.map(e=>({name:`${s}/Samples/Imported/${e.file}`,data:e.data,crc:e.crc}))])}var to=null,no=()=>to??=new Promise((e,t)=>{let n=indexedDB.open(`loopsketch`,1);n.onupgradeneeded=()=>{n.result.createObjectStore(`samples`,{keyPath:`id`}),n.result.createObjectStore(`files`),n.result.createObjectStore(`state`)},n.onsuccess=()=>{n.result.onclose=()=>{to=null},e(n.result)},n.onerror=()=>{to=null,t(n.error)}});async function g(e,t,n){let r=async()=>{let r=(await no()).transaction(e,t);return new Promise((e,t)=>{let i=n(r);r.oncomplete=()=>e(i?.result),r.onabort=r.onerror=()=>t(r.error??Error(`Storage failed`))})};try{return await r()}catch(e){if(e?.name!==`InvalidStateError`)throw e;return to=null,r()}}var _={samples:()=>g([`samples`],`readonly`,e=>e.objectStore(`samples`).getAll()),file:e=>g([`files`],`readonly`,t=>t.objectStore(`files`).get(e)),add:(e,t)=>g([`samples`,`files`],`readwrite`,n=>{n.objectStore(`samples`).put(e),t&&n.objectStore(`files`).put(t,e.id)}),save:e=>g([`samples`],`readwrite`,t=>{t.objectStore(`samples`).put(e)}),remove:e=>g([`samples`,`files`],`readwrite`,t=>{t.objectStore(`samples`).delete(e),t.objectStore(`files`).delete(e)}),session:()=>g([`state`],`readonly`,e=>e.objectStore(`state`).get(`session`)),projects:()=>g([`state`],`readonly`,e=>e.objectStore(`state`).getAll(IDBKeyRange.bound(`project:`,`project;`))),current:()=>g([`state`],`readonly`,e=>e.objectStore(`state`).get(`current`)),setCurrent:e=>g([`state`],`readwrite`,t=>{t.objectStore(`state`).put(e,`current`)}),saveProject:e=>g([`state`],`readwrite`,t=>{t.objectStore(`state`).put(e,`project:${e.id}`)}),removeProject:e=>g([`state`],`readwrite`,t=>{t.objectStore(`state`).delete(`project:${e}`)})};async function ro(e){try{return await navigator.storage.persisted()?!0:e?await navigator.storage.persist():!1}catch{return!1}}var v=(e,t=document)=>t.querySelector(e),y=e=>String(Math.round(e*100)/100),b=e=>e.replace(/[&<>"]/g,e=>`&#${e.charCodeAt(0)};`),io=(e,t,n)=>n?{text:`Set by you`,cls:``}:e===`name`?{text:t===`high`?`From file name`:`From file name, check it`,cls:t===`high`?``:`warn`}:{text:`Estimated, ${t} confidence`,cls:t===`high`?``:`warn`},ao=e=>`
  <div class="roots">${lt.map((e,t)=>`<button data-root="${t}">${e}</button>`).join(``)}</div>
  <div class="seg wide"><button data-mode="major">Major</button><button data-mode="minor">Minor</button><button class="nokey">${e}</button></div>`,oo=class{act;sample=null;armed=!1;root=document.createElement(`dialog`);constructor(e){this.act=e,this.root.className=`sheet`,this.root.innerHTML=`
      <div class="sheet-head"><strong class="title"></strong><button class="close">Done</button></div>
      <div class="sheet-body">
        <div class="field"><div class="label"><span>Type</span><em class="type-src"></em></div>
          <div class="seg wide"><button data-type="tonal">Tonal</button><button data-type="drums">Drums</button></div></div>
        <div class="field"><div class="label"><span>Original BPM</span><em class="bpm-src"></em></div>
          <div class="line"><button data-bpm="-1" aria-label="Lower BPM">−</button><input class="num bpm" inputmode="decimal" autocomplete="off" aria-label="Original BPM"><button data-bpm="1" aria-label="Higher BPM">+</button></div>
          <div class="seg wide"><button class="half">Half-time</button><button class="double">Double-time</button></div></div>
        <div class="field"><div class="label"><span>Bars</span><em class="bars-src"></em></div>
          <div class="line"><button data-bars="-1" aria-label="One bar less">−</button><output class="num bars"></output><button data-bars="1" aria-label="One bar more">+</button></div>
          <p class="note region"></p></div>
        <div class="field"><div class="label"><span>Key</span><em class="key-src"></em></div>
          ${ao(`Unknown`)}
          <p class="note key-note"></p></div>
        <button class="auto">Back to automatic values</button>
        <button class="match"></button>
        <button class="remove">Delete loop</button>
      </div>`,document.body.append(this.root),this.bind()}get openId(){return this.root.open?this.sample?.id:void 0}show(e){this.sample=e,this.armed=!1,this.draw(),this.root.open||this.root.showModal(),v(`.sheet-body`,this.root).scrollTop=0}close(){this.root.open&&this.root.close()}edit(e){this.sample&&(e(this.sample),this.armed=!1,this.draw(),this.act.changed(this.sample))}fit(){return tt(this.sample.auto,this.sample.manual,this.sample.frames,f)}key(){let{auto:e,manual:t}=this.sample;return t.key===void 0?e.key:t.key}draw(){let e=this.sample;if(!e)return;let{auto:t,manual:n}=e,r=this.fit(),i=n.type??t.type,a=this.key(),o=(e,t)=>{let n=v(e,this.root);n.textContent=t.text,n.className=`${e.slice(1)} ${t.cls}`},s=(e,t)=>this.root.querySelectorAll(e).forEach(e=>e.classList.toggle(`on`,t(e)));v(`.title`,this.root).innerHTML=b(e.name),s(`[data-type]`,e=>e.dataset.type===i),o(`.type-src`,{text:n.type?`Set by you`:t.typeFrom===`name`?`From file name`:`Estimated`,cls:``});let c=v(`input.bpm`,this.root);document.activeElement!==c&&(c.value=y(r.bpm)),o(`.bpm-src`,!n.bpm&&n.bars&&t.bpmFrom===`audio`?{text:`From your bar count`,cls:``}:io(t.bpmFrom,t.bpmLevel,!!n.bpm)),o(`.bars-src`,{text:n.bars?`Set by you`:`From BPM and length`,cls:``}),v(`output.bars`,this.root).textContent=String(r.bars),v(`.half`,this.root).disabled=r.bars%2!=0||r.bpm/2<de.min,v(`.double`,this.root).disabled=r.bars*2>128||r.bpm*2>de.max;let l=e=>(e/f).toFixed(2),u=e.frames-r.frames,d=v(`.region`,this.root);d.textContent=u===0?`Uses the whole file, ${l(e.frames)} s.`:u>0?`Uses the first ${l(r.frames)} s of ${l(e.frames)} s.`:`The file is ${l(-u)} s short, silence is added at the end.`,s(`[data-root]`,e=>a?.root===Number(e.dataset.root)),s(`[data-mode]`,e=>a?.mode===e.dataset.mode),v(`.nokey`,this.root).classList.toggle(`on`,!a),o(`.key-src`,n.key===void 0?t.key?io(t.keyFrom,t.keyLevel,!1):{text:i===`drums`?`Not needed for drums`:`Not found`,cls:i===`drums`?``:`warn`}:io(`audio`,`high`,!0)),v(`.key-note`,this.root).textContent=a?`${h(a)}, same notes as ${h(dt(a))}`:``,v(`.auto`,this.root).disabled=Object.keys(n).length===0;let p=v(`.match`,this.root),m=le(r.frames,r.bars,f);p.textContent=`Set project to ${y(m)} BPM`,p.disabled=m<60||m>200,v(`.remove`,this.root).textContent=this.armed?`Tap again to delete`:`Delete loop`,v(`.remove`,this.root).classList.toggle(`danger`,this.armed)}bind(){let e=this.root,t=(t,n)=>e.querySelectorAll(t).forEach(e=>{e.onclick=()=>n(e)});v(`.close`,e).onclick=()=>this.close(),t(`[data-type]`,e=>this.edit(t=>{t.manual.type=e.dataset.type}));let n=e=>this.edit(t=>{e>=de.min&&e<=de.max&&(t.manual.bpm=Math.round(e*1e3)/1e3)});t(`[data-bpm]`,e=>{let t=this.fit().bpm,r=Number(e.dataset.bpm);n(r>0?Math.floor(t+1.001):Math.ceil(t-1.001))});let r=v(`input.bpm`,e);r.onfocus=()=>r.select(),r.onkeydown=e=>{e.key===`Enter`&&(e.preventDefault(),r.blur())},r.onblur=()=>{let e=parseFloat(r.value.replace(`,`,`.`));r.value===y(this.fit().bpm)?this.draw():n(e)};let i=e=>()=>this.edit(t=>{let n=this.fit();t.manual.bpm=n.bpm*e,t.manual.bars=n.bars*e});v(`.half`,e).onclick=i(.5),v(`.double`,e).onclick=i(2),t(`[data-bars]`,e=>this.edit(t=>{t.manual.bars=Math.min(128,Math.max(1,this.fit().bars+Number(e.dataset.bars)))}));let a=e=>this.edit(t=>{ut(e,this.key())&&t.auto.keyLevel===`high`||(t.manual.key=e)});t(`[data-root]`,e=>a({root:Number(e.dataset.root),mode:this.key()?.mode??`minor`})),t(`[data-mode]`,e=>a({root:this.key()?.root??0,mode:e.dataset.mode})),v(`.nokey`,e).onclick=()=>a(null),v(`.auto`,e).onclick=()=>this.edit(e=>{e.manual={}}),v(`.match`,e).onclick=()=>{let e=this.fit();this.act.matchProject(le(e.frames,e.bars,f))},v(`.remove`,e).onclick=()=>{if(!this.armed)return this.armed=!0,this.draw();let e=this.sample;this.close(),this.act.remove(e)}}},x=8,so=class{root;act;view;signature=``;constructor(e,t){this.root=e,this.act=t,e.innerHTML=`
      <div class="top"><div class="corner"></div><div class="lane"><div class="names"></div><div class="ruler"></div></div></div>
      <div class="rows"><div class="heads"></div><div class="cells"></div><div class="playhead" hidden></div></div>
      <div class="empty" hidden><p>No tracks yet.<br>Open Loops and tap + next to a loop.</p><button class="big">Open Loops</button></div>`,v(`.empty button`,e).onclick=()=>this.act.openLoops(),new ResizeObserver(()=>this.fit()).observe(e),this.bindCells(v(`.cells`,e)),this.bindRuler(v(`.ruler`,e)),v(`.names`,e).onclick=e=>{let t=e.target.closest(`[data-sec]`)?.dataset.sec;t&&this.act.section(Number(t))},v(`.heads`,e).onclick=e=>{let t=e.target.closest(`button`);t&&(t.dataset.open?this.act.openTrack(Number(t.dataset.open)):this.act.mute(Number(t.dataset.mute)))}}fit(){let e=this.view?.tracks.length;if(!e||!this.root.clientHeight)return;let t=this.root.clientHeight-v(`.top`,this.root).offsetHeight;this.root.style.setProperty(`--row`,`${Math.max(46,Math.min(72,Math.floor(t/e)))}px`)}draw(e){this.view=e;let t=e.page*x,n=Array.from({length:x},(e,n)=>t+n),r=e.tracks.length,i=v(`.cells`,this.root),a=v(`.heads`,this.root),o=v(`.ruler`,this.root);v(`.empty`,this.root).hidden=r>0,v(`.top`,this.root).hidden=r===0;let s=String(r);s!==this.signature&&(this.signature=s,i.innerHTML=e.tracks.map((e,t)=>n.map((e,n)=>`<i data-y="${t}" data-x="${n}"></i>`).join(``)).join(``),a.innerHTML=e.tracks.map((e,t)=>`<div class="head t${t%8}"><button class="open" data-open="${t}"><span></span></button><button class="m" data-mute="${t}" aria-label="Mute">M</button></div>`).join(``),o.innerHTML=n.map(()=>`<i></i>`).join(``)),e.tracks.forEach((e,t)=>{let n=a.children[t];v(`span`,n).textContent=e.name,n.classList.toggle(`silent`,e.silent),n.classList.toggle(`busy`,e.busy),n.classList.toggle(`flag`,e.warn),v(`.m`,n).classList.toggle(`on`,e.muted)});let c=e.mode===`select`?e.range:null;[...i.children].forEach((n,r)=>{let i=Math.floor(r/x),a=t+r%x,o=e.song.rows[i][a],s=o&&ri(e.song.rows[i],a*4)%e.loopBars[i]!==0;n.className=`t${i%8}${o?` on`:a%4>1?` shade`:``}${s?` mid`:``}${e.tracks[i].silent?` silent`:``}${c&&i>=c.top&&i<=c.bottom&&a>=c.from&&a<=c.to?` sel`:``}`}),[...o.children].forEach((n,r)=>{let i=t+r;n.textContent=String(i*4+1),n.className=`${e.loop.on&&i>=e.loop.from&&i<e.loop.to?`looped`:``}${i===e.start?` start`:``}`});let l=ui(e.song);v(`.names`,this.root).innerHTML=e.song.sections.map((n,r)=>{let i=Math.max(n.start,t),a=Math.min(n.start+n.len,t+x,ni(e.song));return a<=i?``:`<button data-sec="${r}" class="${l[r].alt?`alt`:``}" style="left:${(i-t)/x*100}%;width:${(a-i)/x*100}%">${b(l[r].text)}</button>`}).join(``),this.fit()}playhead(e){let t=v(`.playhead`,this.root),n=e===null?-1:(e-this.view.page*x)/x;t.hidden=n<0||n>=1,t.hidden||t.style.setProperty(`--x`,String(n))}column(e,t){let n=t.getBoundingClientRect();return this.view.page*x+Math.max(0,Math.min(7,Math.floor((e.clientX-n.left)/n.width*x)))}bindCells(e){let t=null,n=null,r=!1,i=t=>{let n=e.getBoundingClientRect(),r=this.view.tracks.length;return{x:this.column(t,e),y:Math.max(0,Math.min(r-1,Math.floor((t.clientY-n.top)/n.height*r)))}};e.onpointerdown=a=>{if(!t&&this.view.tracks.length){if(e.setPointerCapture(a.pointerId),t=n=i(a),this.view.mode===`select`)return this.act.select({top:t.y,bottom:t.y,from:t.x,to:t.x});r=!this.view.song.rows[t.y][t.x],this.act.strokeStart(),this.act.paint(t.y,t.x,r)}},e.onpointermove=e=>{if(!t||!n)return;let a=i(e);if(a.x!==n.x||a.y!==n.y){if(this.view.mode===`select`)this.act.select({top:Math.min(t.y,a.y),bottom:Math.max(t.y,a.y),from:Math.min(t.x,a.x),to:Math.max(t.x,a.x)});else{let e=Math.max(Math.abs(a.x-n.x),Math.abs(a.y-n.y));for(let t=1;t<=e;t++)this.act.paint(Math.round(n.y+(a.y-n.y)*t/e),Math.round(n.x+(a.x-n.x)*t/e),r)}n=a}},e.onpointerup=e.onpointercancel=()=>{t&&this.view.mode===`draw`&&this.act.strokeEnd(),t=n=null}}bindRuler(e){let t=-1,n=!1;e.onpointerdown=r=>{e.setPointerCapture(r.pointerId),t=this.column(r,e),n=!1},e.onpointermove=r=>{if(t<0)return;let i=this.column(r,e);(i!==t||n)&&(n=!0,this.act.loopRange(Math.min(t,i),Math.max(t,i)+1))},e.onpointerup=()=>{t>=0&&!n&&this.act.jump(t),t=-1},e.onpointercancel=()=>{t=-1}}},S=class{root=document.createElement(`dialog`);body;constructor(e){this.root.className=`sheet`,this.root.innerHTML=`<div class="sheet-head"><strong class="title"></strong><button class="close">Done</button></div><div class="sheet-body">${e}</div>`,document.body.append(this.root),this.body=v(`.sheet-body`,this.root),v(`.close`,this.root).onclick=()=>this.close()}set title(e){v(`.title`,this.root).textContent=e}get isOpen(){return this.root.open}open(){this.root.open||this.root.showModal(),this.body.scrollTop=0}close(){this.root.open&&this.root.close()}},co=e=>`${Math.round(e*100)}%`,lo=e=>e>=1e3?`${(e/1e3).toFixed(1)} kHz`:`${Math.round(e)} Hz`,uo={key:`mix`,name:`Mix`,min:0,max:1,text:co},es={key:`lowCut`,name:`Low cut`,min:on.lowOff,max:on.lowMax,log:!0,text:e=>e<=on.lowOff?`Off`:lo(e)},ts={phaser:{name:`Phaser`,presets:un,presetTitle:`Presets`,choice:{key:`rate`,name:`Sweep length`,options:Object.keys(n)},knobs:[{key:`speed`,name:`Speed`,min:.05,max:6,log:!0,text:e=>e<1?`${(1/e).toFixed(1)} s per sweep`:`${e.toFixed(1)} per second`,show:e=>e.rate===`Free`},{key:`depth`,name:`Depth`,min:0,max:1,text:co},{key:`feedback`,name:`Feedback`,min:0,max:.8,text:co},uo]},delay:{name:`Delay`,presets:dn,presetTitle:`Presets`,choice:{key:`time`,name:`Time`,options:Object.keys(r)},toggle:{key:`pingPong`,text:e=>`Ping-pong is ${e?`on`:`off`}`},knobs:[{key:`feedback`,name:`Feedback`,min:0,max:.9,text:co},uo,es,{key:`highCut`,name:`High cut`,min:on.highMin,max:on.highOff,log:!0,text:e=>e>=on.highOff?`Off`:lo(e)}]},reverb:{name:`Reverb`,presets:er,presetTitle:`Type`,knobs:[{key:`size`,name:`Size`,min:0,max:1,text:(e,t)=>`${tr(t.type,e).toFixed(1)} s`},uo,{key:`preDelay`,name:`Pre-delay`,min:0,max:200,step:1,text:e=>`${e} ms`},es]}},ns=(e,t)=>ts[e].presets.find(e=>ir(e.settings,t))?.name??`Custom`,rs=class{sheet=new S(``);show(e,t,n,r){let i=ts[e],a=n[e],o=this.sheet.body,s=i.knobs;o.innerHTML=`
      <button class="power big"></button>
      <div class="field"><div class="label"><span>${i.presetTitle}</span></div><div class="chips">${i.presets.map((e,t)=>`<button data-preset="${t}">${e.name}</button>`).join(``)}</div></div>
      ${i.choice?`<div class="field"><div class="label"><span>${i.choice.name}</span></div><div class="chips">${i.choice.options.map(e=>`<button data-choice="${e}">${e}</button>`).join(``)}</div></div>`:``}
      ${i.toggle?`<button class="toggle wide"></button>`:``}
      ${s.map((e,t)=>`<div class="field" data-field="${t}"><div class="label"><span>${e.name}</span><em></em></div>
        <input data-knob="${t}" type="range" min="${e.log?0:e.min}" max="${e.log?1:e.max}" step="${e.log?.001:e.step??.01}" aria-label="${e.name}"></div>`).join(``)}`;let c=()=>{let t=v(`.power`,o);if(t.textContent=`${i.name} is ${a.on?`on`:`off`}`,t.classList.toggle(`on`,!!a.on),o.querySelectorAll(`[data-preset]`).forEach((t,n)=>{let r=i.presets[n].settings;t.classList.toggle(`on`,e===`reverb`?r.type===a.type:ir(r,a))}),o.querySelectorAll(`[data-choice]`).forEach(e=>e.classList.toggle(`on`,e.dataset.choice===a[i.choice.key])),i.toggle){let e=v(`.toggle`,o),t=!!a[i.toggle.key];e.textContent=i.toggle.text(t),e.classList.toggle(`on`,t)}s.forEach((e,t)=>{let n=v(`[data-field="${t}"]`,o),r=a[e.key];n.hidden=!!e.show&&!e.show(a),v(`input`,n).value=String(e.log?Math.log(r/e.min)/Math.log(e.max/e.min):r),v(`em`,n).textContent=e.text(r,a)})},l=e=>{e(),c(),r()};v(`.power`,o).onclick=()=>l(()=>{a.on=!a.on}),o.querySelectorAll(`[data-preset]`).forEach((e,t)=>{e.onclick=()=>l(()=>Object.assign(a,i.presets[t].settings,{on:!0}))}),o.querySelectorAll(`[data-choice]`).forEach(e=>{e.onclick=()=>l(()=>{a[i.choice.key]=e.dataset.choice})}),i.toggle&&(v(`.toggle`,o).onclick=()=>l(()=>{a[i.toggle.key]=!a[i.toggle.key]})),o.querySelectorAll(`[data-knob]`).forEach((e,t)=>{let n=s[t];e.oninput=()=>l(()=>{let t=Number(e.value);a[n.key]=n.log?t>=1?n.max:t<=0?n.min:Number((n.min*(n.max/n.min)**t).toPrecision(3)):t})}),this.sheet.title=`${i.name} · ${t}`,c(),this.sheet.open()}},is=class{source;run;stop;src;range=`song`;mix=!0;stems=!1;live=!1;effects=!0;tail=!0;busy=!1;sheet=new S(`
    <div class="setup">
      <div class="field"><div class="label"><span>Bars</span></div>
        <div class="ranges"><button data-range="song"><b>Whole song</b><span></span></button><button data-range="loop"><b>Current loop</b><span></span></button><button data-range="custom"><b>Choose bars</b><span>Type the first and last bar</span></button></div>
        <div class="custom"><label>From bar<input class="num from" inputmode="numeric" autocomplete="off"></label><label>To bar<input class="num to" inputmode="numeric" autocomplete="off"></label></div></div>
      <div class="field"><div class="label"><span>Files</span></div>
        <div class="seg wide"><button class="mix">Mix</button><button class="stems">Stems</button><button class="live">Ableton Live</button></div>
        <button class="stem-fx wide"></button></div>
      <button class="tail wide"></button>
      <p class="note sum"></p>
      <button class="go big"></button>
    </div>
    <div class="working" hidden><p class="info"></p><progress max="1"></progress><button class="cancel wide">Cancel</button><p class="note">Keep the app open and the screen on until this is done.</p></div>
    <p class="status" role="status"></p>`);constructor(e,t,n){this.source=e,this.run=t,this.stop=n;let r=this.sheet.body;this.sheet.title=`Export`,r.querySelectorAll(`[data-range]`).forEach(e=>{e.onclick=()=>{this.range=e.dataset.range,this.tail=this.range!==`loop`,this.draw(),this.range===`custom`&&v(`.from`,r).focus()}});let i=(e,t)=>{v(e,r).onclick=()=>{this[t]=!this[t],this.draw()}};i(`.mix`,`mix`),i(`.stems`,`stems`),i(`.live`,`live`),i(`.stem-fx`,`effects`),i(`.tail`,`tail`);for(let e of[`.from`,`.to`]){let t=v(e,r);t.onfocus=()=>t.select(),t.oninput=()=>this.draw(),t.onkeydown=e=>{e.key===`Enter`&&t.blur()}}v(`.go`,r).onclick=()=>{let e=this.bars();typeof e!=`string`&&this.run({from:e[0],to:e[1],mix:this.mix,stems:this.stems,live:this.live,effects:this.effects,tail:this.tail})},v(`.cancel`,r).onclick=()=>this.stop(),this.sheet.root.addEventListener(`close`,()=>{this.busy&&this.stop()})}show(){this.src=this.source();let e=this.sheet.body;this.range===`loop`&&!this.src.loop&&(this.range=`song`),this.range!==`custom`&&(v(`.from`,e).value=`1`,v(`.to`,e).value=String(this.src.used||this.src.bars)),this.status(``),this.progress(null),this.draw(),this.sheet.open()}close(){this.busy=!1,this.sheet.close()}status(e){v(`.status`,this.sheet.body).textContent=e}progress(e){let t=this.sheet.body;this.busy=!!e,v(`.setup`,t).hidden=!!e,v(`.working`,t).hidden=!e,e&&(v(`.working .info`,t).textContent=e.text,v(`progress`,t).value=e.value)}bars(){let e=this.src;if(this.range===`song`)return e.used?[0,e.used]:`The song is empty. Fill some blocks first.`;if(this.range===`loop`)return e.loop;let t=this.sheet.body,n=Number(v(`.from`,t).value),r=Number(v(`.to`,t).value);return!Number.isInteger(n)||!Number.isInteger(r)||n<1||r>e.bars?`Bars go from 1 to ${e.bars}.`:r<n?`The last bar comes before the first.`:[n-1,r]}draw(){let e=this.sheet.body,t=this.src,n=this.bars(),r=(e,t)=>`Bars ${e+1}–${t}`;e.querySelectorAll(`[data-range]`).forEach(e=>e.classList.toggle(`on`,e.dataset.range===this.range)),v(`[data-range=song] span`,e).textContent=t.used?r(0,t.used):`Empty`,v(`[data-range=loop] span`,e).textContent=t.loop?r(...t.loop):`Loop is off`,v(`[data-range=loop]`,e).disabled=!t.loop,v(`.custom`,e).hidden=this.range!==`custom`;let i=(t,n,r)=>{let i=v(t,e);i.classList.toggle(`on`,n),i.setAttribute(`aria-pressed`,String(n)),r&&(i.textContent=r)};i(`.mix`,this.mix),i(`.stems`,this.stems),i(`.live`,this.live),i(`.stem-fx`,this.effects,`${this.stems?`Stems`:`Tracks`} with${this.effects?``:`out`} effects`),v(`.stem-fx`,e).hidden=!this.stems&&!this.live,i(`.tail`,this.tail,this.tail?`Echo and reverb ring out after the last bar`:`Ends exactly on the last bar`);let a=v(`.go`,e);a.disabled=!0,a.textContent=`Export`;let o=v(`.sum`,e);if(typeof n==`string`){o.textContent=n;return}let s=t.describe(...n),c=+!!this.mix+(this.stems?s.tracks:0)+ +!!this.live,l=+!!this.mix+(this.stems?s.tracks:0)+(this.live?s.tracks:0);if(!s.tracks){o.textContent=`No track can be heard in these bars.`;return}if(!c){o.textContent=`Choose Mix, Stems or Ableton Live.`;return}let u=`${Math.floor(s.seconds/60)}:${String(Math.round(s.seconds%60)).padStart(2,`0`)}`;o.textContent=`${r(...n)}, ${u}. WAV, 24-bit, 48 kHz, about ${Math.max(1,Math.round(s.seconds*.288*l))} MB.`+(this.stems?` All stems start at the first bar and have the same length, silence included.`:``)+(this.live?` The Live project is a ZIP with a clip for every part that plays. Unpack it on the computer, then open the .als file.`:``)+(s.muted?` ${s.muted} muted ${s.muted===1?`track is`:`tracks are`} left out.`:``),a.textContent=c===1?`Export 1 file`:`Export ${c} files`,a.disabled=!1}},as={depth:{name:`Depth`,min:0,max:1,step:.01,text:e=>`${Math.round(e*100)}%`},length:{name:`Gate length`,min:.1,max:1,step:.01,text:e=>`${Math.round(e*100)}% of a step`},swing:{name:`Swing`,min:.5,max:.75,step:.01,text:e=>e===.5?`Straight`:`${Math.round(e*100)}%`},attack:{name:`Attack`,min:1,max:60,step:1,text:e=>`${e} ms`},release:{name:`Release`,min:1,max:200,step:1,text:e=>`${e} ms`}},os=class{s;changed=()=>{};sheet=new S(`
    <button class="power big"></button>
    <div class="field"><div class="label"><span>Presets</span></div><div class="chips presets">${ln.map((e,t)=>`<button data-preset="${t}">${e.name}</button>`).join(``)}</div></div>
    <div class="field"><div class="label"><span>Steps</span><em class="span"></em></div><div class="steps">${Array.from({length:16},(e,t)=>`<i data-step="${t}"></i>`).join(``)}</div></div>
    <button class="last wide"></button>
    <div class="field"><div class="label"><span>Rate</span></div><div class="chips">${Object.keys(en).map(e=>`<button data-rate="${e}">${e}</button>`).join(``)}</div></div>
    ${Object.keys(as).map(e=>`<div class="field knob-${e}"><div class="label"><span>${as[e].name}</span><em></em></div>
      <input data-knob="${e}" type="range" min="${as[e].min}" max="${as[e].max}" step="${as[e].step}" aria-label="${as[e].name}"></div>`).join(``)}`);constructor(){let e=this.sheet.body,t=e=>{e(),this.draw(),this.changed()};v(`.power`,e).onclick=()=>t(()=>{this.s.on=!this.s.on}),v(`.last`,e).onclick=()=>t(()=>{this.s.last=!this.s.last}),e.querySelectorAll(`[data-preset]`).forEach(e=>{e.onclick=()=>t(()=>Object.assign(this.s,structuredClone(ln[Number(e.dataset.preset)].settings),{on:!0}))}),e.querySelectorAll(`[data-rate]`).forEach(e=>{e.onclick=()=>t(()=>{this.s.rate=e.dataset.rate})}),e.querySelectorAll(`[data-knob]`).forEach(e=>{e.oninput=()=>t(()=>{this.s[e.dataset.knob]=Number(e.value)})});let n=v(`.steps`,e),r=!1,i=-1,a=e=>{let t=n.getBoundingClientRect(),r=nn(this.s.rate)/2,i=Math.max(0,Math.min(r-1,Math.floor((e.clientX-t.left)/t.width*r)));return(e.clientY-t.top>t.height/2?r:0)+i},o=e=>t(()=>{this.s.steps[e]=r});n.onpointerdown=e=>{n.setPointerCapture(e.pointerId),i=a(e),r=!this.s.steps[i],o(i)},n.onpointermove=e=>{if(i<0)return;let t=a(e);t!==i&&(i=t,o(t))},n.onpointerup=n.onpointercancel=()=>{i=-1}}show(e,t,n){this.s=t,this.changed=n,this.sheet.title=`Gater · ${e}`,this.sheet.open(),this.draw()}draw(){let e=this.sheet.body,t=this.s,n=nn(t.rate),r=v(`.power`,e);r.textContent=t.on?`Gater is on`:`Gater is off`,r.classList.toggle(`on`,t.on);let i=v(`.last`,e);i.textContent=t.last?`Gate comes last: chops echoes and reverb`:`Gate comes first: echoes and reverb ring on`,i.classList.toggle(`on`,!!t.last),i.setAttribute(`aria-pressed`,String(!!t.last)),e.querySelectorAll(`[data-preset]`).forEach((e,n)=>e.classList.toggle(`on`,ar(ln[n].settings,t))),e.querySelectorAll(`[data-rate]`).forEach(e=>e.classList.toggle(`on`,e.dataset.rate===t.rate)),v(`.steps`,e).style.gridTemplateColumns=`repeat(${n/2}, 1fr)`;let a=tn(t.rate)?3:4;e.querySelectorAll(`[data-step]`).forEach((e,r)=>{e.hidden=r>=n,e.className=`${t.steps[r]?`on`:``}${r%a===0?` beat`:``}`});let o=n/en[t.rate];v(`.span`,e).textContent=`${n} steps, ${o===1?`1 bar`:o>1?`${o} bars`:`1/${1/o} bar`}`,Object.keys(as).forEach(n=>{v(`[data-knob=${n}]`,e).value=String(t[n]),v(`.knob-${n} em`,e).textContent=as[n].text(t[n])}),v(`.knob-swing`,e).hidden=tn(t.rate)}},ss=class{act;loop=null;draft=null;root=document.createElement(`dialog`);constructor(e){this.act=e,this.root.className=`sheet`,this.root.innerHTML=`
      <div class="sheet-head"><strong class="title"></strong><button class="close"></button></div>
      <div class="sheet-body">
        <div class="field"><div class="label"><span class="what"></span><em class="src"></em></div>${ao(`No key`)}<p class="note"></p></div>
        <button class="confirm">Use as project key</button>
        <div class="field from"><div class="label"><span>Or take it from a loop</span></div><div class="loops"></div></div>
      </div>`,document.body.append(this.root);let t=this.root;v(`.close`,t).onclick=()=>{this.loop?this.back():t.close()},t.querySelectorAll(`[data-root]`).forEach(e=>{e.onclick=()=>this.pick({root:Number(e.dataset.root),mode:this.key?.mode??`minor`})}),t.querySelectorAll(`[data-mode]`).forEach(e=>{e.onclick=()=>this.pick({root:this.key?.root??0,mode:e.dataset.mode})}),v(`.nokey`,t).onclick=()=>this.pick(null),v(`.confirm`,t).onclick=()=>{this.act.useLoop(this.loop,this.draft),this.back()},v(`.loops`,t).onclick=e=>{let n=e.target.closest(`[data-id]`)?.dataset.id,r=this.act.loops().find(e=>e.id===n);r&&(this.loop=r,this.draft=this.act.keyOf(r),this.draw(),v(`.sheet-body`,t).scrollTop=0)}}show(){this.loop=null,this.draw(),this.root.showModal(),v(`.sheet-body`,this.root).scrollTop=0}back(){this.loop=null,this.draw()}get key(){return this.loop?this.draft:this.act.project().key}pick(e){this.loop?this.draft=e:this.act.set(e),this.draw()}draw(){let e=this.root,t=this.loop,n=this.key,r=this.act.project().from;v(`.title`,e).textContent=t?t.name:`Project key`,v(`.close`,e).textContent=t?`Back`:`Done`,v(`.what`,e).textContent=t?`Is this the right key?`:`Key`;let i=v(`.src`,e),a=t?t.manual.key===void 0&&!t.auto.key?{text:`Not found`,cls:`warn`}:io(t.auto.keyFrom,t.auto.keyLevel,t.manual.key!==void 0):{text:r?`From ${r}`:``,cls:``};i.textContent=a.text,i.className=`src ${a.cls}`,e.querySelectorAll(`[data-root]`).forEach(e=>e.classList.toggle(`on`,n?.root===Number(e.dataset.root))),e.querySelectorAll(`[data-mode]`).forEach(e=>e.classList.toggle(`on`,n?.mode===e.dataset.mode));let o=v(`.nokey`,e);o.hidden=!!t,o.classList.toggle(`on`,!n),v(`.note`,e).textContent=n?`${h(n)}, same notes as ${h(dt(n))}`:t?`Choose the key of this loop.`:`Locked tracks keep their original pitch.`;let s=v(`.confirm`,e);s.hidden=!t,s.disabled=!n,s.classList.toggle(`on`,!!n),v(`.from`,e).hidden=!!t,v(`.loops`,e).innerHTML=this.act.loops().map(e=>`<button class="loop" data-id="${e.id}"><b>${b(e.name)}</b><span>${b(this.act.summary(e))}</span></button>`).join(``)||`<p class="blank">No tonal loops yet.</p>`}},cs=class{act;armed=null;sheet=new S(`
    <input class="name-in" maxlength="60" autocomplete="off" autocorrect="off" aria-label="Project name">
    <button class="export big">Export audio</button>
    <div class="seg wide"><button class="backup">Back up</button><button class="duplicate">Duplicate</button></div>
    <p class="status" role="status"></p>
    <div class="field"><div class="label"><span>All projects</span></div><div class="projects"></div></div>
    <div class="seg wide"><button class="new">New project</button><button class="restore">Restore backup</button></div>
    <p class="note">Everything is saved as you go. A backup holds one project with its loops, so keep one outside this phone.</p>
    <input class="file" type="file" accept=".zip,application/zip" hidden>`);constructor(e){this.act=e;let t=this.sheet.body,n=v(`.name-in`,t),r=v(`.file`,t);this.sheet.title=`Project`,n.onchange=()=>{let t=n.value.trim();t&&e.rename(t),this.draw()},n.onkeydown=e=>{e.key===`Enter`&&n.blur()},v(`.export`,t).onclick=()=>e.export(),v(`.backup`,t).onclick=()=>e.backup(),v(`.duplicate`,t).onclick=()=>e.duplicate(),v(`.new`,t).onclick=()=>e.create(),v(`.restore`,t).onclick=()=>r.click(),r.onchange=()=>{let t=r.files?.[0];r.value=``,t&&e.restore(t)},v(`.projects`,t).onclick=t=>{let n=t.target.closest(`button`);if(n?.dataset.open&&e.open(n.dataset.open),n?.dataset.trash){let t=n.dataset.trash;this.armed===t?(this.armed=null,e.remove(t)):(this.armed=t,this.draw())}}}show(){this.armed=null,this.status(``),this.sheet.open(),this.draw()}close(){this.sheet.close()}status(e){v(`.status`,this.sheet.body).textContent=e}draw(){let e=this.act.current(),t=this.act.list(),n=v(`.name-in`,this.sheet.body);document.activeElement!==n&&(n.value=t.find(t=>t.id===e)?.name??``),v(`.projects`,this.sheet.body).innerHTML=t.map(t=>{let n=t.tracks.filter(Boolean).length,r=this.armed===t.id;return`<button class="project${t.id===e?` on`:``}${r?` danger`:``}" data-${r?`trash`:`open`}="${t.id}"><b>${b(t.name)}</b>
        <span>${r?`Tap again to delete this project`:`${y(t.bpm)} BPM · ${n} ${n===1?`track`:`tracks`} · ${new Date(t.updated).toLocaleDateString()}`}</span></button>
        <button class="trash" data-trash="${t.id}" aria-label="Delete ${b(t.name)}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg></button>`}).join(``)}},ls=class{act;i=0;sheet=new S(`
    <p class="note where"></p>
    <div class="field"><button class="repeat">Duplicate right after</button><button class="append">Duplicate at the end</button>
      <p class="note">Each copy is independent. A copy you change is marked "alt".</p></div>
    <button class="match"></button>
    <button class="loop-it">Loop this section</button>
    <div class="field"><div class="label"><span>Name</span></div><input class="name-in" maxlength="12" autocomplete="off" autocapitalize="words" aria-label="Section name"></div>
    <button class="drop">Remove name, keep the blocks</button>`);constructor(e){this.act=e;let t=this.sheet.body,n=(e,n)=>{v(e,t).onclick=()=>{this.sheet.close(),n(this.i)}};n(`.repeat`,e.repeat),n(`.append`,e.append),n(`.loop-it`,e.loop),n(`.match`,e.match),n(`.drop`,e.drop);let r=v(`.name-in`,t);r.onkeydown=e=>{e.key===`Enter`&&r.blur()},r.onblur=()=>{let t=r.value.trim(),n=e.song().sections[this.i]?.name;t&&n&&t!==n&&e.rename(this.i,t),this.draw()}}show(e){this.i=e,this.sheet.open(),this.draw()}draw(){let e=this.act.song(),t=e.sections[this.i],n=this.sheet.body;if(!t)return this.sheet.close();let r=ui(e)[this.i];this.sheet.title=`Section ${r.text}`,v(`.where`,n).textContent=`Bars ${t.start*4+1} to ${(t.start+t.len)*4}`,v(`.match`,n).hidden=!r.alt,v(`.match`,n).textContent=`Make it the same as ${t.name} again`,v(`.name-in`,n).value=t.name}},us=class{sheet=new S(`
    <p class="info"></p>
    <button class="share big">Share to…</button>
    <p class="note">AirDrop, Google Drive, Save to Files and every other app in the share menu.</p>
    <button class="share-zip wide">Share as one ZIP file</button>
    <button class="save wide"></button>
    <p class="status" role="status"></p>
    <div class="field"><div class="label"><span>Files</span><em>Tap to share only one</em></div><div class="files"></div></div>`);files=[];zipName=``;packed=null;constructor(){let e=this.sheet.body;v(`.share`,e).onclick=()=>void this.share(this.files.map(e=>e.file)),v(`.share-zip`,e).onclick=()=>void this.share([this.packed]),v(`.save`,e).onclick=()=>this.save(this.packed??this.files[0].file),v(`.files`,e).onclick=e=>{let t=e.target.closest(`[data-file]`);t&&this.share([this.files[Number(t.dataset.file)].file])}}async show(e,t,n,r){if(this.files=n,this.zipName=r,this.packed=null,n.length>1){let e=[];for(let t of n)e.push({name:t.file.name,data:t.file,crc:t.crc??await an(t.file)});this.packed=new File([i(e)],this.zipName,{type:`application/zip`})}let a=this.sheet.body,o=n.length>1;v(`.info`,a).textContent=t,v(`.status`,a).textContent=``,v(`.share-zip`,a).hidden=!o,v(`.save`,a).textContent=o?`Save to this device as ZIP`:`Save to this device`,v(`.files`,a).innerHTML=n.map((e,t)=>`<button data-file="${t}"><b>${b(e.file.name)}</b><span>${(e=>e<1e6?`${Math.max(1,Math.round(e/1e3))} KB`:`${(e/1e6).toFixed(1)} MB`)(e.file.size)}</span></button>`).join(``),this.sheet.title=e,this.sheet.open()}async share(e){let t=v(`.status`,this.sheet.body);if(t.textContent=``,!navigator.canShare?.({files:e}))t.textContent=`This browser cannot share these files. Use "Save to this device".`;else try{await navigator.share({files:e})}catch(n){if(n.name===`AbortError`)return;t.textContent=`Sharing did not work (${n.message||n.name}). ${e.length>1?`Try one ZIP file, or a single file.`:`Try "Save to this device".`}`}}save(e){let t=document.createElement(`a`);t.href=URL.createObjectURL(e),t.download=e.name,document.body.append(t),t.click(),t.remove(),setTimeout(()=>URL.revokeObjectURL(t.href),6e5),v(`.status`,this.sheet.body).textContent=`Handed over to the browser. If nothing happened, use Share, then "Save to Files".`}},ds=class{get;set;tap=new ue;sheet=new S(`
    <div class="line"><button class="down" aria-label="Slower">−</button><input class="num bpm" inputmode="decimal" autocomplete="off" aria-label="Project BPM"><button class="up" aria-label="Faster">+</button></div>
    <input class="slide" type="range" min="60" max="200" step="1" aria-label="Project tempo">
    <button class="tap">Tap tempo</button>
    <p class="note">60 to 200 BPM. Changes come in on the next bar.</p>`);constructor(e,t){this.get=e,this.set=t;let n=this.sheet.body,r=v(`.bpm`,n),i=e=>{e>0&&this.set(e),this.draw()};v(`.down`,n).onclick=()=>i(this.get()-1),v(`.up`,n).onclick=()=>i(this.get()+1),v(`.slide`,n).oninput=e=>i(Number(e.target.value)),v(`.tap`,n).onpointerdown=e=>{let t=this.tap.tap(e.timeStamp);t&&i(t)},r.onfocus=()=>r.select(),r.onkeydown=e=>{e.key===`Enter`&&(e.preventDefault(),r.blur())},r.onblur=()=>i(parseFloat(r.value.replace(`,`,`.`)))}show(){this.sheet.title=`Tempo`,this.sheet.open(),this.draw()}draw(){let e=v(`.bpm`,this.sheet.body);document.activeElement!==e&&(e.value=y(this.get())),v(`.slide`,this.sheet.body).value=String(this.get())}},ec=e=>e>0?`+${e}`:e<0?`−${-e}`:`0`,tc=class{act;track=-1;armed=!1;sheet=new S(`
    <p class="note info"></p>
    <div class="field"><div class="label"><span>Volume</span><em class="vol-text"></em></div><input class="vol" type="range" min="0" max="1" step="0.01" aria-label="Volume"></div>
    <div class="field"><div class="label"><span>Pan</span><em class="pan-text"></em></div><input class="pan" type="range" min="-1" max="1" step="0.05" aria-label="Pan"></div>
    <div class="seg wide"><button class="mute">Mute</button><button class="solo">Solo</button></div>
    <div class="field pitch"><div class="label"><span>Key</span></div>
      <div class="row"><button class="lock"></button><p class="key-line"></p></div>
      <div class="shift"><button data-s="-12">−12</button><button data-s="-1" aria-label="Down one semitone">−</button><output></output><button data-s="1" aria-label="Up one semitone">+</button><button data-s="12">+12</button><button class="reset">Reset</button></div>
      <button class="last"></button></div>
    <div class="field"><div class="label"><span>Effects</span></div><div class="effects"></div></div>
    <div class="field"><div class="label"><span>Loop</span></div><div class="seg wide"><button class="edit">Edit loop</button><button class="replace">Replace loop</button></div></div>
    <div class="field"><div class="label"><span>Blocks</span></div><div class="seg wide"><button class="fill">Fill all</button><button class="clear">Clear all</button></div></div>
    <button class="remove">Remove track</button>`);constructor(e){this.act=e;let t=this.sheet.body,n=(e,n)=>{v(e,t).onclick=()=>{this.armed=!1,n(),this.draw()}};v(`.vol`,t).oninput=e=>{this.act.volume(this.track,Number(e.target.value)),this.draw()},v(`.pan`,t).oninput=e=>{let t=Number(e.target.value);this.act.pan(this.track,Math.abs(t)<.08?0:t),this.draw()},n(`.mute`,()=>this.act.mute(this.track)),n(`.solo`,()=>this.act.solo(this.track)),n(`.lock`,()=>this.act.lock(this.track)),t.querySelectorAll(`[data-s]`).forEach(e=>{e.onclick=()=>{this.act.shift(this.track,Number(e.dataset.s)),this.draw()}}),n(`.reset`,()=>this.act.setShift(this.track,0)),n(`.last`,()=>this.act.setShift(this.track,this.act.info(this.track)?.last??0)),v(`.effects`,t).onclick=e=>{let t=e.target.closest(`button`);t?.dataset.fx&&this.act.effect(this.track,t.dataset.fx),t?.dataset.power&&(this.act.toggleEffect(this.track,t.dataset.power),this.draw())},v(`.edit`,t).onclick=()=>this.act.edit(this.track),v(`.replace`,t).onclick=()=>{this.close(),this.act.replace(this.track)},n(`.fill`,()=>this.act.fill(this.track,!0)),n(`.clear`,()=>this.act.fill(this.track,!1)),v(`.remove`,t).onclick=()=>{if(!this.armed)return this.armed=!0,this.draw();this.close(),this.act.remove(this.track)}}show(e){this.track=e,this.armed=!1,this.sheet.open(),this.draw()}close(){this.sheet.close()}draw(){if(!this.sheet.isOpen)return;let e=this.act.info(this.track),t=this.sheet.body;if(!e)return this.close();this.sheet.title=e.name,this.sheet.root.classList.add(`tinted`),this.sheet.root.style.setProperty(`--c`,`var(--c${this.track%8})`),v(`.info`,t).textContent=e.summary,v(`.vol`,t).value=String(e.volume),v(`.vol-text`,t).textContent=`${Math.round(e.volume*100)}%`,v(`.pan`,t).value=String(e.pan),v(`.pan-text`,t).textContent=e.pan===0?`Center`:`${Math.round(Math.abs(e.pan)*100)}% ${e.pan<0?`left`:`right`}`,v(`.mute`,t).classList.toggle(`on`,e.muted),v(`.solo`,t).classList.toggle(`on`,e.solo),v(`.effects`,t).innerHTML=e.effects.map(e=>`<button class="power${e.on?` on`:``}" data-power="${e.id}" aria-label="${e.name} ${e.on?`off`:`on`}">${e.on?`On`:`Off`}</button>
      <button class="effect" data-fx="${e.id}"><b>${e.name}</b><span>${b(e.text)}</span></button>`).join(``);let n=e.pitch,r=v(`.lock`,t);r.innerHTML=(e=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="${e?`M8 11V8a4 4 0 0 1 8 0v3`:`M8 11V7a4 4 0 0 1 7.6-1.7`}"/></svg>`)(n.locked),r.classList.toggle(`on`,n.locked),r.setAttribute(`aria-label`,n.locked?`Unlock from project key`:`Lock to project key`);let i=v(`.key-line`,t);i.classList.toggle(`warn`,n.locked&&(n.reason===`unknown-key`||n.reason===`unsure-key`));let a=e.key?n.shift?`${h(e.key)} → ${h(n.result)}`:h(e.key):e.drums?`No key`:`Key unknown`;i.innerHTML=n.reason===`unknown-key`?`Key unknown, not transposed. Set it in Edit loop.`:n.reason===`unsure-key`?`${b(h(e.key))}? Not sure, so not transposed. Confirm it in Edit loop.`:n.reason===`no-project-key`?`${b(a)}<br>Choose a project key to transpose`:`${b(a)}<br>${n.shift?`${ec(n.shift)} ${Math.abs(n.shift)===1?`semitone`:`semitones`}`:`Original pitch`}${n.locked?`, follows project`:`, manual`}`,v(`.shift`,t).hidden=n.locked,v(`.shift output`,t).textContent=ec(n.shift),t.querySelectorAll(`[data-s]`).forEach(e=>{e.disabled=Math.abs(n.shift+Number(e.dataset.s))>24}),v(`.reset`,t).disabled=n.shift===0,v(`.last`,t).hidden=n.locked||e.last===null||e.last===n.shift,v(`.last`,t).textContent=`Use last manual shift (${ec(e.last??0)})`,v(`.remove`,t).textContent=this.armed?`Tap again to remove`:`Remove track`,v(`.remove`,t).classList.toggle(`danger`,this.armed)}},nc=document.querySelector(`#splash small`);nc&&(nc.textContent=`v1.0.1`);var rc=8,ic=rc,ac=300,C=new t(9),w={id:``,name:``,created:0},T=[],E=[],D=32,O=[],k={on:!1,from:0,to:1},A=0,j=[],M=null,N=null,oc=!1,sc=`grid`,P=0,cc=`draw`,F=null,lc=!1,uc=null,dc=new dr,I=null,L=null,R=null,z=null,B=null,V=e=>`<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${e}</svg>`;v(`#app`).innerHTML=`
  <header><button id="menu" aria-label="Project, export and backup">${V(`<path d="M4 7h16M4 12h16M4 17h16"/>`)}</button><button id="tempo"></button><button id="key"></button><button id="length"></button><button id="view"></button></header>
  <p id="message" role="status"></p>
  <main id="grid-view">
    <div class="seg wide" id="pages"></div>
    <div id="grid"></div>
    <div class="tools">
      <div class="seg wide" id="select-tools"><button data-do="copy">Copy</button><button data-do="paste">Paste</button><button data-do="fill">Fill</button><button data-do="clear">Clear</button><button data-do="extend">Extend</button><button data-do="section">Name</button></div>
      <div class="bar"><div class="switch"><button data-mode="draw">Draw</button><button data-mode="select">Select</button></div><button id="loop">Loop</button><button id="undo" aria-label="Undo">${V(`<path d="M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-4"/>`)}</button><button id="redo" aria-label="Redo">${V(`<path d="M16 5l4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h4"/>`)}</button></div>
    </div>
  </main>
  <main id="library">
    <div class="seg wide" id="library-tools">
      <button id="import" aria-label="Import files">${V(`<path d="M9 18V6l9-2v7"/><circle cx="6.5" cy="18" r="2.5"/><path d="M18 15v6M15 18h6"/>`)}</button>
      <button id="import-folder" aria-label="Import a folder">${V(`<path d="M3 18V6a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM12 10.500v5M9.5 13h5"/>`)}</button>
      <button data-latch="delete" aria-label="Delete loops">${V(`<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>`)}</button>
      <button data-latch="rename" aria-label="Rename loops">${V(`<path d="M4 20l1-4L16.5 4.500a2 2 0 0 1 3 3L8 19zM14.5 6.500l3 3"/>`)}</button>
    </div>
    <button id="stop-import" hidden></button>
    <p id="picking"></p>
    <div id="list"></div>
    <p id="storage"></p>
    <footer>Sketcher 27 v1.0.1 (e09230c) · <a href="./help.html">Help</a> · <a href="./rescue.html">Rescue</a></footer>
    <input id="files" type="file" multiple accept="audio/*,.wav,.wave,.aif,.aiff,.aifc,.mp3" hidden>
    <input id="folder" type="file" webkitdirectory multiple hidden>
  </main>
  <nav>
    <button id="click"><i class="led"></i>Click</button>
    <button id="play"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path class="go" d="M7 4.5v15l12-7.500z"/><rect class="halt" x="6" y="6" width="12" height="12" rx="1.500"/></svg><span>Play</span></button>
    <button id="pos" aria-label="Go to bar"><b>1</b><span class="beats"><i></i><i></i><i></i><i></i></span></button>
  </nav>`;var H={files:v(`#files`),folder:v(`#folder`),play:v(`#play`),click:v(`#click`),message:v(`#message`),list:v(`#list`),pages:v(`#pages`),bar:v(`#pos b`),beats:[...document.querySelectorAll(`.beats i`)]},U=e=>{H.message.textContent=e};H.message.onclick=()=>U(``);var W=e=>tt(e.auto,e.manual,e.frames,f),el=e=>e.manual.type??e.auto.type,tl=e=>e.manual.key===void 0?e.auto.key:e.manual.key,nl=e=>({key:tl(e),level:e.manual.key===void 0?e.auto.keyLevel:`high`,type:el(e)}),rl=e=>ur(e.pitch,nl(e.sample),M),il=e=>!e.manual.bpm&&!e.manual.bars&&e.auto.bpmLevel!==`high`,al=e=>el(e)===`tonal`&&e.manual.key===void 0&&e.auto.keyLevel!==`high`;function ol(e){let t=W(e),n=tl(e),r=n?h(n)+(al(e)?`?`:``):el(e)===`drums`?`Drums`:`Key unknown`;return`${y(t.bpm)} BPM${il(e)?`?`:``} · ${t.bars} ${t.bars===1?`bar`:`bars`} · ${r}`}var sl=e=>!e.muted&&(e.solo||!E.some(e=>e.solo)),cl=e=>{let t=sl(e)?e.volume**2:0;return[t*Math.min(1,1-e.pan),t*Math.min(1,1+e.pan)]},G=()=>({bars:D,rows:E.map(e=>e.cells),sections:O}),ll=()=>O.filter(e=>e.start<D/4);function K(){v(`#tempo`).textContent=`${y(C.bpm)} BPM`,v(`#key`).textContent=M?h(M):`Set key`,v(`#length`).textContent=`${D} bars`,v(`#view`).textContent=sc===`grid`?`Loops`:`Grid`,v(`#grid-view`).hidden=sc!==`grid`,v(`#library`).hidden=sc!==`library`,H.click.classList.toggle(`on`,C.click);let e=D/32;P=Math.min(P,e-1),H.pages.hidden=e===1,H.pages.innerHTML=Array.from({length:e},(e,t)=>`<button data-page="${t}" class="${t===P?`on`:``}">${t*32+1}–${t*32+32}</button>`).join(``),td.draw({song:{...G(),sections:ll()},tracks:E.map(e=>({name:e.sample.name.replace(/\.[A-Za-z0-9]{2,4}$/,``).replace(/_/g,` `),muted:e.muted,silent:!sl(e),busy:C.rendering[e.slot],warn:[`unknown-key`,`unsure-key`].includes(rl(e).reason)&&!!M})),loopBars:E.map(e=>W(e.sample).bars),page:P,mode:cc,range:F,loop:k,start:Math.floor(A/4)}),document.querySelectorAll(`[data-mode]`).forEach(e=>{e.closest(`.tools`)&&e.classList.toggle(`on`,e.dataset.mode===cc)}),v(`#loop`).classList.toggle(`on`,k.on),ul(),v(`#select-tools`).hidden=cc!==`select`,document.querySelectorAll(`[data-do]`).forEach(e=>{e.disabled=!F||e.dataset.do===`paste`&&!uc}),v(`[data-do=extend]`).classList.toggle(`on`,lc),rf.draw(),eu()}function ul(){v(`#undo`).disabled=!dc.canUndo,v(`#redo`).disabled=!dc.canRedo}var dl=e=>T.filter(t=>t.id!==w.id&&t.tracks.some(t=>t?.sample===e.id));function q(){document.querySelectorAll(`#library-tools button`).forEach(e=>{e.disabled=!!z,e.classList.toggle(`on`,!!e.dataset.latch&&e.dataset.latch===L),e.dataset.latch&&e.setAttribute(`aria-pressed`,String(e.dataset.latch===L))}),v(`#stop-import`).hidden=!z,v(`#stop-import`).textContent=z?`${z.text} Tap to stop`:``,v(`#picking`).textContent=L===`delete`?`Tap the loop you want to delete`:L===`rename`?`Tap the loop you want to rename`:I?`Choose a loop to replace "${I.sample.name}"`:``,H.list.innerHTML=j.map(e=>{let t=E.filter(t=>t.sample.id===e.id).length,n=E.findIndex(t=>t.sample.id===e.id),r=B?.id===e.id;return`<div class="item"><button class="hear${r?` on`:``}" data-hear="${e.id}" aria-label="${r?`Stop preview`:`Preview`}">${r?`■`:`▶︎`}</button>
      <button class="loop${R===e.id?` danger`:t?` used t${n%8}`:``}" data-id="${e.id}">${t&&R!==e.id?`<small aria-label="In use">✓${t>1?` ×${t}`:``}</small>`:``}<b>${b(e.name)}</b>
      <span class="${il(e)||al(e)?`warn`:``}">${R===e.id?function(e,t){let n=[t?t>1?`its ${t} tracks`:`its track`:``,dl(e).length?`its tracks in ${dl(e).length} other ${dl(e).length>1?`projects`:`project`}`:``].filter(Boolean);return`Tap again to delete${n.length?` it and ${n.join(` and `)}`:``}`}(e,t):b(ol(e))}</span></button>
      <button class="plus" data-add="${e.id}" aria-label="Add as a track"${E.length>=rc||L||I?` disabled`:``}>${V(`<path d="M12 5v14M5 12h14"/>`)}</button></div>`}).join(``)||`<p class="blank">No loops yet. Use the first two buttons to import files or a whole folder.</p>`;let e=j.reduce((e,t)=>e+t.bytes,0)/1e6;v(`#storage`).textContent=`${j.length} ${j.length===1?`loop`:`loops`}, ${e.toFixed(1)} MB on this device. `+(oc?`Storage is protected from automatic clearing.`:`The browser may clear this storage if space runs low, so keep your original files.`)}function eu(){let{playing:e,bar:t,beat:n}=C.state;td.playhead(e?(t+n/4)/4:null)}var tu=0,nu=!1;function ru(){let{playing:e,bar:t,beat:n}=C.state;v(`span`,H.play).textContent=C.interrupted?`Continue`:e?`Stop`:`Play`,H.play.classList.toggle(`on`,e),H.bar.textContent=String((e?t:A)+1),H.beats.forEach((t,r)=>t.classList.toggle(`on`,e&&r===n)),nu&&!e&&B?.synced&&sm(),nu=e;let r=Math.floor(t/32);e&&r!==tu&&P===tu&&!F&&(P=r,K()),e&&(tu=r),eu()}var J=e=>t=>U(t?.name===`QuotaExceededError`?`This device is out of storage space for the app.`:`${e}: ${t instanceof Error?t.message:t}`),iu=()=>({bpm:C.bpm,key:M,keyFrom:N,bars:D,sections:O,loop:k,start:A,tracks:E.map(e=>({sample:e.sample.id,volume:e.volume,pan:e.pan,muted:e.muted,solo:e.solo,pitch:e.pitch,cells:e.cells,fx:e.fx}))}),au=()=>({bpm:C.bpm,key:M,keyFrom:N,bars:D,sections:O,tracks:E.map(({source:e,sample:t,...n})=>({...n,sample:t.id}))});function Y(){ou&&(dc.mark(au()),ul())}var ou=!1,su=0;function X(){clearTimeout(su),su=window.setTimeout(Z,300)}function Z(){if(clearTimeout(su),!ou)return;Y();let e={...w,...iu(),updated:Date.now()},t=T.findIndex(t=>t.id===e.id);t>=0&&JSON.stringify({...T[t],updated:0})===JSON.stringify({...e,updated:0})||(t>=0?T[t]=structuredClone(e):T.push(structuredClone(e)),_.saveProject(e).catch(J(`Could not save`)))}function Q(){let e=Array.from({length:rc},()=>ti());E.forEach(t=>{e[t.slot]=t.cells}),e[ic]=null,C.setPlan({bars:D,rows:e,loop:k.on?[k.from*4,k.to*4]:null})}var cu=(e,t=0)=>C.setVoice(e.slot,{sample:e.sample.id,source:e.source,fit:W(e.sample),type:el(e.sample),shift:rl(e).shift,gain:cl(e)},t),lu=()=>E.forEach(e=>C.setGain(e.slot,cl(e)));function uu(e){D=e.bars,O=e.sections,e.rows.forEach((e,t)=>{E[t].cells=e});let t=D/4;A>=D&&(A=0),k.to>t&&(k={on:k.on&&k.from<t,from:Math.min(k.from,t-1),to:t}),F&&F.to>=t&&(F=null),Q(),X(),K()}var $=e=>{if(!e)return U(`There is no room for that. A song can be up to 128 bars.`);U(``),Y(),uu(e),Y()};function du(e,t){k={on:!0,from:e,to:t},A=e*4;let n=C.state.bar/4;C.state.playing&&(n<e||n>=t)&&C.jump(A),Q(),X(),K(),ru()}function ed(e){A=Math.max(0,Math.min(D-1,e));let t=A/4;k.on&&(t<k.from||t>=k.to)&&(k.on=!1,Q()),C.state.playing&&C.jump(A),X(),K(),ru()}var td=new so(v(`#grid`),{strokeStart:Y,paint(e,t,n){E[e].cells[t]!==n&&(E[e].cells=E[e].cells.map((e,r)=>r===t?n:e),Q(),K())},strokeEnd(){Y(),X()},select(e){lc&&F&&(e={top:Math.min(F.top,e.top),bottom:Math.max(F.bottom,e.bottom),from:Math.min(F.from,e.from),to:Math.max(F.to,e.to)}),F=e,K()},openTrack:e=>rf.show(e),openLoops:()=>{U(``),dm(`library`)},mute(e){Y(),E[e].muted=!E[e].muted,lu(),Y(),X(),K()},section:e=>nd.show(e),jump:e=>ed(e*4),loopRange:du}),nd=new ls({song:G,repeat:e=>$(function(e,t){let n=e.sections[t],r=n.start+n.len,i=ni(e),a=si(e),o=Math.max(e.bars,ci(Math.max(a,r)+n.len));return Math.max(a,r)+n.len>32?null:{bars:o,rows:e.rows.map(e=>{let t=e.slice(n.start,r);return[...e.slice(0,r),...t,...e.slice(r,i),...ti()].slice(0,o/4).concat(ti()).slice(0,32)}),sections:ii([...e.sections.filter(e=>e.start<i).map(e=>e.start>=r?{...e,start:e.start+n.len}:e),{...n,start:r}])}}(G(),e)),append:e=>$(function(e,t){let n=e.sections[t],r=si(e),i=ni(e);return r+n.len>32?null:{bars:Math.max(e.bars,ci(r+n.len)),rows:e.rows.map(e=>e.map((t,a)=>a>=r&&a<r+n.len?e[n.start+a-r]:a>=i?!1:t)),sections:ii([...e.sections.filter(e=>e.start<i),{...n,start:r}])}}(G(),e)),loop:e=>du(O[e].start,Math.min(D/4,O[e].start+O[e].len)),rename:(e,t)=>$(((e,t,n)=>({...e,sections:e.sections.map((e,r)=>r===t?{...e,name:n}:e)}))(G(),e,t)),match:e=>$(function(e,t){let n=e.sections[t],r=e.sections.find(e=>e.name===n.name);return{...e,rows:e.rows.map(e=>e.map((t,i)=>i>=n.start&&i<n.start+Math.min(n.len,r.len)?e[r.start+i-n.start]:t))}}(G(),e)),drop:e=>$(((e,t)=>({...e,sections:e.sections.filter((e,n)=>n!==t)}))(G(),e))});async function rd(e){let t=E.find(t=>t.sample.id===e.id);if(t)return t.source;if(e.demo)return e.demo===`drums`?st(f):ct(f);let n=await _.file(e.id);if(!n)throw Error(`the audio file is missing from storage`);return ie(n)}async function id(e,t={}){try{let n=await rd(e);if(!j.includes(e)||E.length>=rc)return;let r=Array.from({length:rc},(e,t)=>t).find(e=>!E.some(t=>t.slot===e)),i={sample:e,source:n,volume:.9,pan:0,muted:!1,solo:!1,pitch:lr(),fx:nr(),cells:ti(),...t,slot:r};E.push(i),F=null,C.setFx(i.slot,i.fx),cu(i),lu(),Q(),X()}catch(t){J(`Could not open "${e.name}"`)(t)}}async function ad(e,t){try{let n=await rd(t);if(!E.includes(e)||!j.includes(t))return;Object.assign(e,{sample:t,source:n,pitch:lr()}),cu(e),Y(),X()}catch(e){J(`Could not open "${t.name}"`)(e)}}var od=!1;async function sd(e){if(od)return;od=!0;let t=!E.length,n=E.length;if(U(``),Y(),await id(e),od=!1,E.length>n){let n=W(e),r=nl(e),i=[];t&&(af(function(e){for(;e<60;)e*=2;for(;e>200;)e/=2;return oe(Math.abs(e-Math.round(e))<.05?Math.round(e):e)}(le(n.frames,n.bars,f))),i.push(`${y(C.bpm)} BPM${il(e)?` (estimated)`:``}`)),(t||!M)&&r.type===`tonal`&&r.key&&r.level!==`low`&&(of(r.key,e.id),i.push(`${h(r.key)}${al(e)?` (estimated)`:``}`)),U(`Added as track ${E.length}.${i.length?` Project set to ${i.join(`, `)}.`:``}`)}Y(),K(),q()}function cd(e){Y(),E=E.filter(t=>t!==e),C.setVoice(e.slot,null),C.setFx(e.slot,nr()),F=null,lu(),Q(),Y(),X()}var ld=!1;async function ud(e){if(!ld){ld=!0;try{let t=e();if(!t)return;let n=[];for(let e of t.tracks){let t=j.find(t=>t.id===e.sample);t&&n.push([E.find(t=>t.slot===e.slot),e,t,await rd(t)])}C.setBpm(t.bpm),M=t.key,N=t.keyFrom;for(let e of E)t.tracks.some(t=>t.slot===e.slot)||(C.setVoice(e.slot,null),C.setFx(e.slot,nr()));E=n.map(([e,t,n,r])=>Object.assign(e??{},t,{sample:n,source:r})),F=null,E.forEach(e=>{C.setFx(e.slot,e.fx),cu(e)}),lu(),uu({bars:t.bars,sections:t.sections,rows:E.map(e=>e.cells)}),q()}catch(e){J(`Could not undo`)(e)}finally{ld=!1}}}function dd(e,t){let n=E[e];n.pitch=t(n),cu(n,200),X(),K()}function ef(e){C.setFx(e.slot,e.fx),X(),rf.draw()}var tf=new os,nf=new rs,rf=new tc({info(e){let t=E[e];return t?{name:t.sample.name,summary:`${ol(t.sample)} · ${function(e){let t=W(e),n=Math.round((C.bpm/le(t.frames,t.bars,f)-1)*100);return n===0?`original speed`:n>0?`${n}% faster`:`${-n}% slower`}(t.sample)}`,volume:t.volume,pan:t.pan,muted:t.muted,solo:t.solo,effects:function(e){let{gater:t,phaser:n,delay:r,reverb:i}=e,a={id:`gater`,name:`Trance gater`,on:t.on,text:`${ln.find(e=>ar(e.settings,t))?.name??`Custom`}, ${t.rate}`},o=[{id:`phaser`,name:`Phaser`,on:n.on,text:`${ns(`phaser`,n)}, ${n.rate}`},{id:`delay`,name:`Delay`,on:r.on,text:`${ns(`delay`,r)}, ${r.time}`},{id:`reverb`,name:`Reverb`,on:i.on,text:`${i.type}, ${tr(i.type,i.size).toFixed(1)} s`}];return t.last?[...o,a]:[a,...o]}(t.fx),key:tl(t.sample),drums:el(t.sample)===`drums`,pitch:rl(t),last:t.pitch.last}:null},volume(e,t){E[e].volume=t,lu(),X()},pan(e,t){E[e].pan=t,lu(),X()},mute(e){E[e].muted=!E[e].muted,lu(),X(),K()},solo(e){E[e].solo=!E[e].solo,lu(),X(),K()},lock:e=>dd(e,e=>function(e,t){return t.locked?{locked:!1,manual:t.shift,last:e.last}:{locked:!0,manual:e.manual,last:e.manual}}(e.pitch,rl(e))),shift:(e,t)=>dd(e,e=>({...e.pitch,manual:or(e.pitch.manual+t)})),setShift:(e,t)=>dd(e,e=>({...e.pitch,manual:or(t)})),effect(e,t){let n=E[e],r=()=>ef(n);t===`gater`?tf.show(n.sample.name,n.fx.gater,r):nf.show(t,n.sample.name,n.fx,r)},toggleEffect(e,t){E[e].fx[t].on=!E[e].fx[t].on,ef(E[e])},edit:e=>rp.show(E[e].sample),replace:e=>{U(``),dm(`library`,E[e])},fill:(e,t)=>$(oi(G(),{top:e,bottom:e,from:0,to:D/4-1},t)),remove(e){cd(E[e]),K(),q()}});function af(e){Number.isFinite(e)&&(C.setBpm(oe(e)),X()),K()}function of(e,t){M=e,N=t,E.forEach(e=>cu(e,200));let n=B?.synced&&j.find(e=>e.id===B.id);n&&rd(n).then(e=>{B?.synced&&B.id===n.id&&cm(n,e)}).catch(()=>{}),X(),K()}var sf=new ds(()=>C.bpm,af),cf=new S(`<div class="lengths">${ei.map(e=>`<button data-bars="${e}">${e} bars</button>`).join(``)}</div>
  <p class="note">Shortening keeps the hidden blocks, so you can go back.</p>`);cf.title=`Song length`,cf.body.onclick=e=>{let t=Number(e.target.dataset.bars);t&&(t!==D&&$({...G(),bars:t}),cf.close())};var lf=new S(`<input class="num bar-in" inputmode="numeric" autocomplete="off" aria-label="Bar"><button class="go">Go to bar</button><p class="note"></p>`);lf.title=`Go to bar`;var uf=v(`.bar-in`,lf.body);uf.onfocus=()=>uf.select(),uf.onkeydown=e=>{e.key===`Enter`&&v(`.go`,lf.body).click()},v(`.go`,lf.body).onclick=()=>{let e=parseInt(uf.value,10);lf.close(),e>0&&(ed(e-1),P=Math.floor(A/32),K())};function df(e){B?.id===e.id&&sm(),j=j.filter(t=>t!==e),N===e.id&&(N=null),E.filter(t=>t.sample.id===e.id).forEach(cd);for(let t of dl(e))t.tracks=t.tracks.filter(t=>t?.sample!==e.id),t.keyFrom===e.id&&(t.keyFrom=null),_.saveProject(t).catch(J(`Could not save`));_.remove(e.id).catch(J(`Could not delete`)),dc.reset(au()),Z(),K(),q()}var ep=new S(`<input class="name-in" maxlength="80" autocomplete="off" autocorrect="off" aria-label="Loop name"><button class="save">Save name</button><p class="note"></p>`);ep.title=`Rename loop`;var tp=v(`.name-in`,ep.body),np=null;tp.onkeydown=e=>{e.key===`Enter`&&v(`.save`,ep.body).click()},v(`.save`,ep.body).onclick=()=>{let e=np,t=tp.value.trim();ep.close(),e&&t&&t!==e.name&&(e.file??=e.name,e.name=t,_.save(e).catch(J(`Could not save`)),K(),q())};var rp=new oo({changed(e){_.save(e).catch(J(`Could not save`)),e.id===N&&tl(e)&&of(tl(e),e.id),E.forEach(t=>{t.sample.id===e.id&&cu(t,250)}),K(),q()},remove:df,matchProject:af}),ip=new ss({project:()=>({key:M,from:j.find(e=>e.id===N)?.name??null}),loops:()=>j.filter(e=>el(e)===`tonal`).sort((e,t)=>Number(E.some(e=>e.sample===t))-Number(E.some(t=>t.sample===e))),keyOf:tl,summary:ol,set:e=>of(e,null),useLoop(e,t){(al(e)||!ut(t,tl(e)))&&(e.manual.key=t),_.save(e).catch(J(`Could not save`)),of(t,e.id),q()}}),ap=()=>[...T].sort((e,t)=>t.updated-e.updated)[0];function op(){let e=T.length+1;for(;T.some(t=>t.name===`Project ${e}`);)e++;return{id:crypto.randomUUID(),name:`Project ${e}`,created:Date.now(),updated:Date.now(),bpm:120,tracks:[]}}var sp=!1;async function cp(e,t){if(!sp){sp=!0,dp.status(`One moment…`);try{await t(),dp.status(``)}catch(t){dp.status(t?.name===`QuotaExceededError`?`This device is out of storage space for the app.`:`${e}: ${t instanceof Error?t.message:t}`)}finally{sp=!1,dp.draw()}}}async function lp(e){U(``),await eh(e),sc=`grid`,K(),dp.close()}var up=new us,dp=new cs({current:()=>w.id,list:()=>[...T].sort((e,t)=>t.updated-e.updated),open(e){let t=T.find(t=>t.id===e);e===w.id||!t?dp.close():cp(`Could not open the project`,()=>lp(t))},create:()=>void cp(`Could not make a project`,()=>lp(op())),rename(e){w.name=e,Z()},duplicate:()=>void cp(`Could not duplicate`,async()=>{Z();let e=`${w.name.replace(/ copy( \d+)?$/,``)} copy`,t=e;for(let n=2;T.some(e=>e.name===t);n++)t=`${e} ${n}`;await lp({...structuredClone(T.find(e=>e.id===w.id)),id:crypto.randomUUID(),name:t,created:Date.now()}),U(`This is now "${t}". The original is untouched.`)}),remove:e=>void cp(`Could not delete`,async()=>{T=T.filter(t=>t.id!==e),e===w.id&&(ou=!1,await eh(ap()??op())),await _.removeProject(e)}),export:()=>am.show(),backup:()=>void cp(`Could not make the backup`,async()=>{Z();let e=T.find(e=>e.id===w.id),t=j.filter(t=>e.keyFrom===t.id||e.tracks.some(e=>e?.sample===t.id)),n=new Date,r=[n.getFullYear(),n.getMonth()+1,n.getDate()].map(e=>String(e).padStart(2,`0`)).join(`-`),i=new File([await o(e,t,_.file)],`${ee(e.name)} backup ${r}.zip`,{type:`application/zip`});await up.show(`Backup`,`"${e.name}" with ${t.length} ${t.length===1?`loop`:`loops`}. Keep it outside this phone, for example in Google Drive.`,[{file:i}],i.name)}),restore:e=>void cp(`Could not restore`,async()=>{let{project:t,added:n}=await s(e,j,async(e,t)=>{await _.add(e,t),j.push(e)},()=>crypto.randomUUID());j.sort((e,t)=>t.added-e.added),T.some(e=>e.name===t.name)&&(t.name=`${t.name} restored`),await lp(t),U(`Restored "${t.name}"${n.length?` and ${n.length} ${n.length===1?`loop`:`loops`}`:``}.`)})}),em=e=>e.name.replace(/\.[A-Za-z0-9]{2,4}$/,``).replace(/_/g,` `),tm=(e,t,n)=>e.cells.slice(Math.floor(t/4),Math.ceil(n/4)).some(Boolean),nm=()=>{let e=D/4;return Math.max(0,...E.filter(sl).map(t=>t.cells.slice(0,e).lastIndexOf(!0)+1))*4};async function rm(){try{let e=await navigator.storage.getDirectory(),t=[];for await(let n of e.keys())n.startsWith(`export-`)&&t.push(n);for(let n of t)await e.removeEntry(n,{recursive:!0}).catch(()=>{})}catch{}}var im=null,am=new is(()=>({bars:D,used:nm(),loop:k.on?[k.from*4,k.to*4]:null,describe:(e,t)=>{let n=E.filter(n=>tm(n,e,t)),r=n.filter(sl).length;return{seconds:(t-e)*se(C.bpm,f)/f,tracks:r,muted:n.length-r}}}),e=>void om(e),()=>im?.());async function om(e){if(im)return;let t=!1,n=null,r=null,i=()=>{};im=()=>{t=!0,n?.terminate(),i()},am.status(``),am.progress({text:`Preparing the loops…`,value:0}),sm(),C.halt();try{r=await navigator.wakeLock?.request(`screen`).catch(()=>null)??null,await rm();let a=C.bpm,o=E.filter(t=>sl(t)&&tm(t,e.from,e.to)),s=new Map,c=[];for(let[e,n]of o.entries()){let r=W(n.sample),i=el(n.sample),l=rl(n).shift,u=[n.sample.id,l].join();if(s.has(u)||s.set(u,await te.run({channels:nt(n.source,r.frames,f),sourceFrames:r.frames,outFrames:ce(r.bars,a,f),character:i,shift:l,sampleRate:f})),t)return;c.push({channels:s.get(u),bars:r.bars}),am.progress({text:`Preparing the loops…`,value:.1*(e+1)/o.length})}let l=ee(w.name),u=e.from===0&&e.to===nm()?``:` bars ${e.from+1}-${e.to}`,d=`${y(a)} BPM${M?` ${h(M).replace(`♯`,`#`).replace(`♭`,`b`)}`:``}${u}`,p=o.map(e=>`${l} - ${String(E.indexOf(e)+1).padStart(2,`0`)} ${ee(em(e.sample))} - ${d}.wav`),m={dir:`export-${Date.now()}`,mixName:`${l} - Mix - ${d}.wav`,stemNames:p,job:{sampleRate:f,bpm:a,from:e.from,to:e.to,tail:e.tail,mix:e.mix,stems:!e.stems&&!e.live?`none`:e.effects?`effects`:`dry`,tracks:o.map((e,t)=>({loop:c[t],cells:e.cells,gain:cl(e),fx:e.fx}))}},ne=await new Promise((e,t)=>{i=()=>t(Error(`stopped`)),n=new ae,n.onerror=()=>t(Error(`the export stopped unexpectedly`)),n.onmessage=n=>{let r=n.data;`progress`in r?am.progress({text:`Rendering, ${Math.round(r.progress*100)}%`,value:.1+.9*r.progress}):`files`in r?e(r.files):t(Error(r.error))},n.postMessage(m,[...new Set(c.flatMap(e=>e.channels.map(e=>e.buffer)))])}),re=ne.some(e=>!e.blob)?await(await navigator.storage.getDirectory()).getDirectoryHandle(m.dir):null,ie=[];for(let e of ne)ie.push({crc:e.crc,file:new File([e.blob??await(await re.getFileHandle(e.name)).getFile()],e.name,{type:`audio/wav`})});let oe=e.stems?[...ie]:ie.slice(0,+!!e.mix);if(e.live){let t={...G(),sections:ll()},n=ie.slice(+!!e.mix).map((n,r)=>({name:em(o[r].sample),number:E.indexOf(o[r])+1,data:n.file,crc:n.crc,clips:ca(t,E.indexOf(o[r]),e.from,e.to)})),r=`${l} - ${d}`;oe.push({file:new File([await eo(r,a,f,n,M,la(t,e.from,e.to))],`${r} - Ableton Live.zip`,{type:`application/zip`})})}if(t)return;let se=(ie[0].file.size-44)/6/f,le=ne.filter(e=>e.over);am.close(),await up.show(`Export ready`,`${oe.length} ${oe.length===1?`file`:`files`}, ${oe.length>1?`each `:``}${Math.floor(se/60)}:${(se%60).toFixed(1).padStart(4,`0`)} long.`+(le.length?` Too loud and slightly distorted: ${le.map(e=>e.name.split(` - `)[1]).join(`, `)}. Lower the volume of the track and export again.`:``),oe,`${l} - ${d}.zip`)}catch(e){t||am.status(`The export did not work: ${e instanceof Error?e.message:e}`)}finally{n?.terminate(),r?.release().catch(()=>{}),im=null,am.progress(null)}}function sm(){B&&(B.synced?C.setVoice(ic,null):C.stopRaw(),B=null,q())}function cm(e,t){C.setVoice(ic,{sample:e.id,source:t,fit:W(e),type:el(e),shift:ur(lr(),nl(e),M).shift,gain:[.8,.8]})}async function lm(e){let t=B?.id===e.id;if(sm(),t)return;let n=B={id:e.id,synced:C.state.playing};q();try{await C.prepare();let t=await rd(e);if(B!==n)return;n.synced?cm(e,t):C.playRaw(nt(t,W(e).frames,f))}catch(t){B===n&&sm(),J(`Could not play "${e.name}"`)(t)}}async function um(e){let t=[],n=0;U(``);for(let[r,i]of e.entries()){if(z?.stop)break;if(z={text:`Importing ${r+1} of ${e.length}.`,stop:!1},r%10==0?q():v(`#stop-import`).textContent=`${z.text} Tap to stop`,j.some(e=>(e.file??e.name)===i.name&&e.bytes===i.size))t.push(`${i.name}: already imported.`);else try{let e=await i.arrayBuffer(),r;try{r=await ie(e)}catch{t.push(`${i.name}: Safari cannot read this format. Convert it to WAV and try again.`);continue}let a=r[0].length/f;if(a>ac){t.push(`${i.name}: ${Math.round(a)} seconds is too long, the limit is ${ac}.`);continue}if(a<.3){t.push(`${i.name}: too short to be a loop.`);continue}let o=await ne.run({name:i.name,channels:r,sampleRate:f}),s={id:crypto.randomUUID(),name:i.name,added:Date.now(),bytes:i.size,frames:r[0].length,auto:o,manual:{}};await _.add(s,e),j.unshift(s),n++}catch(e){t.push(`${i.name}: ${e?.name===`QuotaExceededError`?`not enough storage space.`:e instanceof Error?e.message:e}`)}}let r=z?.stop;z=null,n&&(oc=await ro(!0));let i=t.length-8;U([`${r?`Stopped. `:``}Imported ${n} ${n===1?`loop`:`loops`}.`,...t.slice(0,8),i>0?`And ${i} more files were skipped.`:``].filter(Boolean).join(`
`)),v(`#library`).scrollTop=0,q()}function dm(e,t=null){e===`grid`&&sm(),sc=e,I=t,L=R=null,e===`library`&&(v(`#library`).scrollTop=0),K(),q()}async function eh(e){Z(),ou=!1,clearTimeout(su),sm(),C.halt(),E.forEach(e=>{C.setVoice(e.slot,null),C.setFx(e.slot,nr())}),E=[],w={id:e.id,name:e.name,created:e.created},C.setBpm(e.bpm),M=e.key??null,N=e.keyFrom??null,D=e.bars??32,O=e.sections??[],k=e.loop??{on:!1,from:0,to:1},A=e.start??0,P=Math.floor(A/32),cc=`draw`,F=uc=I=L=R=null,lc=!1;let t=0;for(let n of structuredClone(e.tracks)){let e=n&&j.find(e=>e.id===n.sample);if(!n||!e){t++;continue}let{sample:r,...i}=n;await id(e,{...i,pitch:n.pitch??lr(),fx:rr(n.fx),cells:n.cells??ti(!0)})}t&&U(`${t} ${t===1?`track`:`tracks`} could not be opened, because the loop is no longer here.`),ou=!0,dc.reset(au()),Q(),_.setCurrent(e.id).catch(J(`Could not save`)),Z(),K(),q(),ru()}H.play.onclick=()=>{if(B&&!B.synced){let e=j.find(e=>e.id===B.id),t=B;C.stopRaw(),rd(e).then(n=>{B===t&&(t.synced=!0,cm(e,n))}).catch(J(`Could not play "${e.name}"`))}k.on&&(A<k.from*4||A>=k.to*4)&&(A=k.from*4),C.toggle(A)},H.click.onclick=()=>{C.setClick(!C.click),K()},v(`#tempo`).onclick=()=>sf.show(),v(`#key`).onclick=()=>ip.show(),v(`#length`).onclick=()=>{cf.body.querySelectorAll(`[data-bars]`).forEach(e=>e.classList.toggle(`on`,Number(e.dataset.bars)===D)),cf.open()},v(`#pos`).onclick=()=>{uf.value=String((C.state.playing?C.state.bar:A)+1),v(`.note`,lf.body).textContent=`1 to ${D}. While playing, the jump happens on the next bar.`,lf.open()},v(`#view`).onclick=()=>{U(``),dm(sc===`grid`?`library`:`grid`)},H.pages.onclick=e=>{let t=e.target.dataset.page;t&&(P=Number(t),K())},document.querySelectorAll(`.tools [data-mode]`).forEach(e=>{e.onclick=()=>{cc=e.dataset.mode,F=null,lc=!1,K()}}),document.querySelectorAll(`[data-do]`).forEach(e=>{e.onclick=()=>function(e){let t=F;if(t){if(e===`extend`)return lc=!lc,K();lc=!1,e===`copy`?(uc=((e,t)=>e.rows.slice(t.top,t.bottom+1).map(e=>e.slice(t.from,t.to+1)))(G(),t),U(`Copied. Tap where it should go, then Paste.`),K()):e===`paste`&&uc?$(((e,t,n,r)=>({...e,rows:e.rows.map((i,a)=>i.map((i,o)=>o<ni(e)?t[a-n]?.[o-r]??i:i))}))(G(),uc,t.top,t.from)):e===`fill`||e===`clear`?$(oi(G(),t,e===`fill`)):e===`section`&&($(function(e,t){return{...e,sections:ii([...e.sections.filter(e=>!ai(e,t)),t])}}(G(),{name:function(e){let t=new Set(e.sections.map(e=>e.name));for(let e=0;e<26;e++){let n=String.fromCharCode(65+e);if(!t.has(n))return n}return`Part`}(G()),start:t.from,len:t.to-t.from+1})),cc=`draw`,F=null,K())}}(e.dataset.do)}),v(`#loop`).onclick=()=>{k.on?(k.on=!1,Q(),X(),K()):F?du(F.from,F.to+1):(k.on=!0,Q(),X(),K())},v(`#undo`).onclick=()=>{Y(),ud(()=>dc.undo())},v(`#redo`).onclick=()=>{Y(),ud(()=>dc.redo())},v(`#menu`).onclick=()=>{Z(),dp.show()},v(`#import`).onclick=()=>H.files.click(),v(`#import-folder`).onclick=()=>H.folder.click(),v(`#stop-import`).onclick=()=>{z&&(z.stop=!0)},document.querySelectorAll(`[data-latch]`).forEach(e=>{e.onclick=()=>{L=L===e.dataset.latch?null:e.dataset.latch,I=R=null,U(``),q()}}),H.folder.onchange=()=>{let e=[...H.folder.files??[]];H.folder.value=``,function(e){let t=e.filter(e=>/\.(wav|wave|aiff?|aifc|mp3)$/i.test(e.name)&&!e.name.startsWith(`.`)).sort((e,t)=>e.name.localeCompare(t.name,void 0,{numeric:!0}));t.length?um(t):U(`No WAV, AIFF or MP3 files in that folder.`)}(e)},H.files.onchange=()=>{let e=[...H.files.files??[]];H.files.value=``,e.length&&um(e)},H.list.onclick=async e=>{let t=e.target.closest(`button`),n=j.find(e=>e.id===(t?.dataset.hear??t?.dataset.add??t?.dataset.id));if(!n)return;if(t.dataset.hear)return void lm(n);if(t.dataset.add)return void sd(n);if(L===`rename`)return function(e){np=e,tp.value=e.name,v(`.note`,ep.body).textContent=`File: ${e.file??e.name}. The name also changes on its tracks. BPM and key stay as they are.`,ep.open(),tp.focus()}(n);if(L===`delete`){R===n.id?(R=null,df(n)):(R=n.id,q());return}if(I===null)return rp.show(n);let r=I;I=null,await ad(r,n),dm(`grid`)},C.onChange=K,C.onState=ru,C.onMessage=U,document.addEventListener(`visibilitychange`,()=>{document.hidden&&Z()}),document.addEventListener(`gesturestart`,e=>e.preventDefault()),K(),q(),ru(),async function(){rm();let[e,t,n]=await Promise.all([_.samples(),_.projects(),_.current()]);if(j=e.sort((e,t)=>t.added-e.added),T=t,oc=await ro(!1),T.length)return eh(T.find(e=>e.id===n)??ap());let r=await _.session();if(r)return eh({...op(),...r});for(let[e,t,n]of[[`chords`,`Demo chords 100 BPM`,ct],[`drums`,`Demo drums 124 BPM`,st]]){let r=n(f),i=await ne.run({name:t,channels:r,sampleRate:f}),a={id:`demo-${e}`,name:t,added:+(e===`drums`),bytes:0,frames:r[0].length,auto:i,manual:{},demo:e};await _.add(a),j.unshift(a)}let i=e=>({sample:e,volume:.9,muted:!1,cells:ti(!0)});await eh({...op(),tracks:[i(`demo-drums`),i(`demo-chords`)]})}().catch(J(`Could not open the saved loops`)).finally(()=>{K(),q(),ru()}),`serviceWorker`in navigator&&navigator.serviceWorker.register(`./sw.js`).catch(()=>{}),document.documentElement.dataset.started=``;
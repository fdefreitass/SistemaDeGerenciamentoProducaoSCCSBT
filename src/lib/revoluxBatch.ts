// Local, real-time preview renderer. No upload or server API.
export type Source = {file:File;duration:number;width:number;height:number}
// Small container/frame rounding differences may be padded, not silently cut.
export const DURATION_TOLERANCE=0.12
export function durationFits(available:number,needed:number){return Number.isFinite(available)&&Number.isFinite(needed)&&available>0&&needed>0&&available+DURATION_TOLERANCE+1e-9>=needed}
export function batchIssue(durations:number[],signature:number|null,cut:number,total:number):string{
 if(!durations.length)return 'Selecione pelo menos um vídeo original.'
 if(signature===null)return 'Selecione a nova vinheta.'
 if(!Number.isFinite(cut)||!Number.isFinite(total)||cut<=0||cut>=total||total>120)return 'Informe um corte maior que zero e menor que a duração final (até 120s).'
 const bad=durations.findIndex(d=>!durationFits(d,cut))
 if(bad>=0)return 'O vídeo '+(bad+1)+' tem '+durations[bad].toFixed(2)+'s; o corte exige '+cut.toFixed(2)+'s.'
 if(!durationFits(signature,total-cut))return 'A vinheta tem '+signature.toFixed(2)+'s; são necessários '+(total-cut).toFixed(2)+'s. Ajuste o corte ou a duração final.'
 return ''
}
export function paddingNeeded(available:number,needed:number){return Math.max(0,needed-available)}

export async function probe(file:File):Promise<Source>{
 const v=document.createElement('video'),url=URL.createObjectURL(file)
 v.preload='metadata';v.src=url
 try{await ready(v);if(!Number.isFinite(v.duration)||v.duration<=0||!v.videoWidth)throw Error('Formato ou duração não suportados.');return {file,duration:v.duration,width:v.videoWidth,height:v.videoHeight}}
 finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(url)}
}
function ready(v:HTMLVideoElement){return new Promise<void>((resolve,reject)=>{if(v.readyState>=2){resolve();return}const end=(err?:Error)=>{clearTimeout(t);v.removeEventListener('loadeddata',ok);v.removeEventListener('error',bad);err?reject(err):resolve()};const ok=()=>end(),bad=()=>end(Error('Não foi possível decodificar o vídeo. Use MP4 H.264/AAC.'));const t=setTimeout(()=>end(Error('Tempo limite ao abrir vídeo.')),15000);v.addEventListener('loadeddata',ok);v.addEventListener('error',bad);v.preload='auto'})}
export type AudioTransition='soft'|'crossfade'|'none'
export type RenderOptions={transition:AudioTransition;fade:number}
export const EXPORT_WIDTH=1920, EXPORT_HEIGHT=1080
// MP4 first; WebM is a supported fallback, never renamed to MP4.
export function chooseMime(){if(typeof MediaRecorder==='undefined')return '';return ['video/mp4;codecs=avc1.420034,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm'].find(s=>MediaRecorder.isTypeSupported(s))??''}
export function safeOutputName(name:string,ext:string){const stem=name.trim().replace(/\.(mp4|mov|mxf|webm)$/i,'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').trim().slice(0,180)||'REVOLUX';return stem+'.'+ext}
export function parseSeconds(value:string){const s=value.trim().replace(',','.');return /^\d+(\.\d{1,2})?$/.test(s)?Number(s):NaN}
export function audioLevels(t:number,cut:number,total:number,options:RenderOptions){
 const fade=Math.max(0,Math.min(options.fade,cut,total-cut))
 if(options.transition==='none'||fade===0)return t<cut?[1,0]:[0,1]
 if(options.transition==='crossfade'){
  const x=Math.max(0,Math.min(1,(t-cut)/fade))
  return t<cut?[1,0]:[1-x,x]
 }
 return t<cut?[Math.max(0,Math.min(1,(cut-t)/fade)),0]:[0,Math.max(0,Math.min(1,(t-cut)/fade))]
}
export function checkExport(duration:number,width:number,height:number,total:number){
 if(width!==EXPORT_WIDTH||height!==EXPORT_HEIGHT)throw Error('Resolução do arquivo gerado diferente de 1920 × 1080.')
 // Never mark a short export as complete. Allow only small recorder/container overhead.
 if(!Number.isFinite(duration)||duration+0.000001<total||duration>total+0.20)throw Error('Duração conferida: '+(Number.isFinite(duration)?duration.toFixed(3)+'s':'indisponível')+'. Esperado '+total.toFixed(2)+'s. Resultado não liberado; tente novamente ou use FFmpeg local.')
}
// A readable export can be useful for review even when the container clock
// fails the strict delivery check. Never label it as validated.
export function assessPreview(duration:number,width:number,height:number,total:number):{duration:number|null;warning:string|null}{
 if(width!==EXPORT_WIDTH||height!==EXPORT_HEIGHT)throw Error('Resolução do arquivo gerado diferente de 1920 × 1080.')
 if(!Number.isFinite(duration)||duration<=0)return {duration:null,warning:'Duração não aferida pelo navegador. Prévia não validada; confira antes de usar.'}
 if(Math.abs(duration-total)>1.000001)throw Error('Duração gerada: '+duration.toFixed(3)+'s; esperada: '+total.toFixed(2)+'s. Divergência maior que 1s; tente novamente ou use o motor local.')
 try{checkExport(duration,width,height,total);return {duration,warning:null}}catch{return {duration,warning:'Duração gerada: '+duration.toFixed(3)+'s; esperada: '+total.toFixed(2)+'s. Prévia não validada para exibição.'}}
}
async function inspectOutput(blob:Blob,total:number,signal:AbortSignal){
 const v=document.createElement('video'),url=URL.createObjectURL(blob);v.preload='metadata';v.src=url
 try{
  await new Promise<void>((resolve,reject)=>{const end=(error?:Error)=>{clearTimeout(timer);v.removeEventListener('loadedmetadata',ok);v.removeEventListener('error',bad);error?reject(error):resolve()};const ok=()=>end(),bad=()=>end(Error('Não foi possível verificar o arquivo gerado.'));const timer=setTimeout(()=>end(Error('Tempo limite ao verificar o arquivo.')),15000);v.addEventListener('loadedmetadata',ok);v.addEventListener('error',bad);if(v.readyState>=1)ok()})
  // Chromium WebM recordings can initially report Infinity. Seeking to the end
  // may resolve the actual duration. Do not invent duration if it remains unknown.
  if(!Number.isFinite(v.duration)){
   await new Promise<void>((resolve)=>{const done=()=>{clearTimeout(timer);v.removeEventListener('durationchange',changed);resolve()};const changed=()=>{if(Number.isFinite(v.duration))done()};const timer=setTimeout(done,5000);v.addEventListener('durationchange',changed);try{v.currentTime=1e9}catch{done()}})
  }
  if(signal.aborted)throw Error('Cancelado.')
  return assessPreview(v.duration,v.videoWidth,v.videoHeight,total)
 }finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(url)}
}
export async function renderPreview(source:Source,signature:Source,cut:number,total:number,ctx:AudioContext,signal:AbortSignal,progress:(v:number)=>void,options:RenderOptions={transition:'soft',fade:0.5}):Promise<{blob:Blob;duration:number|null;warning:string|null}>{
 const issue=batchIssue([source.duration],signature.duration,cut,total);if(issue)throw Error(issue)
 if(signal.aborted||document.hidden)throw Error('Processamento cancelado ou aba inativa.')
 if(!Number.isFinite(options.fade)||options.fade<0||options.fade>3)throw Error('Transição inválida.')
 const mime=chooseMime();if(!mime)throw Error('Este navegador não suporta gravação. Use Chrome ou Edge.')
 const canvas=document.createElement('canvas');canvas.width=EXPORT_WIDTH;canvas.height=EXPORT_HEIGHT
 const g=canvas.getContext('2d',{alpha:false});if(!g)throw Error('Canvas indisponível.')
 const dest=ctx.createMediaStreamDestination();const stream=canvas.captureStream(30);dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t))
 const urls=[source,signature].map(s=>URL.createObjectURL(s.file))
 const videos=urls.map(url=>{const v=document.createElement('video');v.src=url;v.preload='auto';v.playsInline=true;return v})
 const gains=videos.map(()=>ctx.createGain())
 const nodes=videos.map((v,i)=>{const node=ctx.createMediaElementSource(v);node.connect(gains[i]);gains[i].connect(dest);gains[i].gain.value=0;return node})
 let rec:MediaRecorder|undefined;let raf=0;let timer=0
 const draw=(v:HTMLVideoElement)=>{if(v.readyState<2||v.ended)return;const scale=Math.min(EXPORT_WIDTH/v.videoWidth,EXPORT_HEIGHT/v.videoHeight),w=v.videoWidth*scale,h=v.videoHeight*scale;g.fillStyle='#000';g.fillRect(0,0,EXPORT_WIDTH,EXPORT_HEIGHT);g.drawImage(v,(EXPORT_WIDTH-w)/2,(EXPORT_HEIGHT-h)/2,w,h)}
 try{
  await Promise.all(videos.map(ready));if(signal.aborted)throw Error('Cancelado.')
  const chunks:Blob[]=[];rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:12000000,audioBitsPerSecond:192000})
  const recorder=rec;const recording=new Promise<Blob>((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType}));recorder.onerror=()=>reject(Error('Erro do codificador.'))});void recording.catch(()=>{})
  draw(videos[0]);recorder.start(250)
  const recordStart=performance.now()
  const fade=Math.max(0,Math.min(options.fade,cut,total-cut))
  const effective:RenderOptions={...options,fade}
  const setLevels=(t:number)=>{const levels=audioLevels(t,cut,total,effective);gains.forEach((gain,i)=>gain.gain.setTargetAtTime(levels[i],ctx.currentTime,0.008))}
  setLevels(0)
  const play=async(v:HTMLVideoElement,length:number,offset:number,keepPlaying=false)=>{
   if(signal.aborted)throw Error('Cancelado.')
   await v.play()
   await new Promise<void>((resolve,reject)=>{
    const started=performance.now();let last=0;let moved=started;let holdUntil:number|null=null
    const tick=()=>{
     if(signal.aborted||document.hidden){reject(Error('Cancelado: mantenha a aba aberta.'));return}
     if(v.error){reject(Error('Falha na decodificação.'));return}
     const now=performance.now()
     if(holdUntil!==null){if(now>=holdUntil){resolve();return}raf=requestAnimationFrame(tick);return}
     draw(v);setLevels(offset+Math.min(length,v.currentTime))
     if(offset>0&&options.transition==='crossfade'&&v.currentTime>=fade)videos[0].pause()
     if(v.currentTime>last+0.001){last=v.currentTime;moved=now}
     progress(Math.min(0.98,(offset+v.currentTime)/total*0.98))
     if(v.ended){if(!durationFits(v.currentTime,length)){reject(Error('O vídeo terminou antes do limite de tolerância.'));return}const gap=paddingNeeded(v.currentTime,length);v.pause();if(gap>0.001){holdUntil=now+gap*1000;raf=requestAnimationFrame(tick);return}resolve();return}
     if(v.currentTime>=length){if(!keepPlaying)v.pause();resolve();return}
     if(now-moved>5000||now-started>(length+10)*1000){reject(Error('Reprodução interrompida.'));return}
     raf=requestAnimationFrame(tick)
    }
    timer=window.setTimeout(()=>reject(Error('Tempo limite.')),(length+12)*1000);tick()
   }).finally(()=>{clearTimeout(timer);cancelAnimationFrame(raf);if(!keepPlaying||signal.aborted)v.pause()})
  }
  await play(videos[0],cut,0,options.transition==='crossfade'&&fade>0)
  draw(videos[1]);await play(videos[1],total-cut,cut)
  videos.forEach(v=>v.pause());gains.forEach(gain=>gain.gain.setValueAtTime(0,ctx.currentTime))
  // Keep the last decoded frame through the requested duration. The 70ms
  // recorder guard compensates frame/container startup rounding; verify below.
  await new Promise<void>((resolve,reject)=>{const tick=()=>{if(signal.aborted||document.hidden){reject(Error('Cancelado.'));return}if(performance.now()-recordStart>=total*1000+70){resolve();return}g.drawImage(canvas,0,0);raf=requestAnimationFrame(tick)};tick()})
  recorder.stop();const blob=await recording;if(!blob.size)throw Error('Arquivo vazio.')
  progress(0.99);const assessment=await inspectOutput(blob,total,signal);progress(1);return {blob,...assessment}
 }finally{clearTimeout(timer);cancelAnimationFrame(raf);if(rec&&rec.state!=='inactive')rec.stop();videos.forEach(v=>{v.pause();v.removeAttribute('src');v.load()});nodes.forEach(n=>n.disconnect());gains.forEach(n=>n.disconnect());stream.getTracks().forEach(t=>t.stop());dest.stream.getTracks().forEach(t=>t.stop());urls.forEach(u=>URL.revokeObjectURL(u))}
}

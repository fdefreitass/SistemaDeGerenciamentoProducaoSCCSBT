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
export function audioGain(time:number,length:number,fade:number,direction:'in'|'out'){
 const span=Math.min(Math.max(0,fade),Math.max(0,length))
 if(span===0)return 1
 const p=direction==='in'?time/span:(length-time)/span
 return Math.max(0,Math.min(1,p))
}
export function previewHoldMs(elapsed:number,total:number){return Math.max(0,total*1000+1000/30-elapsed)}
export function outputNameIssue(base:string){
 const s=base.trim()
 if(!s||s.length>200||/[<>:"/\\|?*\u0000-\u001f]/.test(s)||/[. ]$/.test(s)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s))return 'Nome inválido para arquivo. Evite caracteres especiais e nomes reservados.'
 return ''
}
export function outputFilename(base:string,extension:string){const issue=outputNameIssue(base);if(issue)throw Error(issue);return base.trim()+'.'+extension}
export async function measurePreview(blob:Blob):Promise<number|null>{
 const v=document.createElement('video'),url=URL.createObjectURL(blob)
 v.preload='metadata'
 try{return await new Promise<number|null>(resolve=>{
 let seeking=false
 const finish=(value:number|null)=>{clearTimeout(timer);v.onloadedmetadata=null;v.ondurationchange=null;v.onseeked=null;v.onerror=null;resolve(value)}
 const check=()=>{if(Number.isFinite(v.duration)&&v.duration>0){finish(v.duration);return}if(!seeking&&v.readyState>=1){seeking=true;try{v.currentTime=1e10}catch{finish(null)}}}
 const timer=setTimeout(()=>finish(null),5000)
 v.onloadedmetadata=check;v.ondurationchange=check;v.onseeked=check;v.onerror=()=>finish(null);v.src=url
 })}finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(url)}
}

export async function probe(file:File):Promise<Source>{
 const v=document.createElement('video'),url=URL.createObjectURL(file)
 v.preload='metadata';v.src=url
 try{await ready(v);if(!Number.isFinite(v.duration)||v.duration<=0||!v.videoWidth)throw Error('Formato ou duração não suportados.');return {file,duration:v.duration,width:v.videoWidth,height:v.videoHeight}}
 finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(url)}
}
function ready(v:HTMLVideoElement){return new Promise<void>((resolve,reject)=>{if(v.readyState>=2){resolve();return}const end=(err?:Error)=>{clearTimeout(t);v.removeEventListener('loadeddata',ok);v.removeEventListener('error',bad);err?reject(err):resolve()};const ok=()=>end(),bad=()=>end(Error('Não foi possível decodificar o vídeo. Use MP4 H.264/AAC.'));const t=setTimeout(()=>end(Error('Tempo limite ao abrir vídeo.')),15000);v.addEventListener('loadeddata',ok);v.addEventListener('error',bad);v.preload='auto'})}
export function chooseMime(){if(typeof MediaRecorder==='undefined')return '';return ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(s=>MediaRecorder.isTypeSupported(s))??''}
export async function renderPreview(source:Source,signature:Source,cut:number,total:number,ctx:AudioContext,signal:AbortSignal,progress:(v:number)=>void,fadeSeconds=0.35):Promise<Blob>{
 const issue=batchIssue([source.duration],signature.duration,cut,total);if(issue)throw Error(issue)
 if(signal.aborted||document.hidden)throw Error('Processamento cancelado ou aba inativa.')
 const mime=chooseMime();if(!mime)throw Error('Este navegador não suporta gravação de vídeo. Use Chrome ou Edge.')
 const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720
 const g=canvas.getContext('2d');if(!g)throw Error('Canvas indisponível.')
 const dest=ctx.createMediaStreamDestination();const stream=canvas.captureStream(30);dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t))
 const urls=[source,signature].map(s=>URL.createObjectURL(s.file))
 const videos=urls.map(url=>{const v=document.createElement('video');v.src=url;v.preload='auto';v.playsInline=true;return v})
 const gains=videos.map(()=>{const n=ctx.createGain();n.gain.value=0;n.connect(dest);return n})
 const nodes=videos.map((v,i)=>{const node=ctx.createMediaElementSource(v);node.connect(gains[i]);return node})
 const fade=Math.max(0,Math.min(2,Number.isFinite(fadeSeconds)?fadeSeconds:0))
 let rec:MediaRecorder|undefined;let raf=0;let timer=0
 const draw=(v:HTMLVideoElement)=>{const scale=Math.min(1280/v.videoWidth,720/v.videoHeight),w=v.videoWidth*scale,h=v.videoHeight*scale;g.fillStyle='#000';g.fillRect(0,0,1280,720);g.drawImage(v,(1280-w)/2,(720-h)/2,w,h)}
 try{
  await Promise.all(videos.map(ready));if(signal.aborted)throw Error('Cancelado.')
  const chunks:Blob[]=[];rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3500000,audioBitsPerSecond:128000})
  const recorder=rec;const recording=new Promise<Blob>((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType}));recorder.onerror=()=>reject(Error('Erro do codificador.'))});void recording.catch(()=>{})
  draw(videos[0]);recorder.start(250);const recordStart=performance.now()
  const play=async(v:HTMLVideoElement,length:number,offset:number,index:number)=>{
   const gain=gains[index].gain
   const direction=index===0?'out':'in'
   gain.cancelScheduledValues(ctx.currentTime);gain.setValueAtTime(audioGain(0,length,fade,direction),ctx.currentTime)
   if(signal.aborted)throw Error('Cancelado.')
   await v.play()
   await new Promise<void>((resolve,reject)=>{
    const started=performance.now();let last=0;let moved=started;let holdUntil:number|null=null
    const tick=()=>{if(signal.aborted||document.hidden){reject(Error('Cancelado: mantenha a aba aberta.'));return}if(v.error){reject(Error('Falha na decodificação.'));return}const now=performance.now();if(holdUntil!==null){if(now>=holdUntil){resolve();return}raf=requestAnimationFrame(tick);return}if(v.readyState>=2&&!v.ended)draw(v);gain.setTargetAtTime(audioGain(v.currentTime,length,fade,direction),ctx.currentTime,0.008);if(v.currentTime>last+0.001){last=v.currentTime;moved=now}progress(Math.min(1,(offset+v.currentTime)/total));if(v.ended){if(!durationFits(v.currentTime,length)){reject(Error('O vídeo terminou antes do limite de tolerância.'));return}const gap=paddingNeeded(v.currentTime,length);v.pause();if(gap>0.001){holdUntil=now+gap*1000;raf=requestAnimationFrame(tick);return}resolve();return}if(v.currentTime>=length){v.pause();resolve();return}if(now-moved>5000||now-started>(length+10)*1000){reject(Error('Reprodução interrompida.'));return}raf=requestAnimationFrame(tick)}
    timer=window.setTimeout(()=>reject(Error('Tempo limite.')), (length+12)*1000);tick()
   }).finally(()=>{clearTimeout(timer);cancelAnimationFrame(raf);gain.cancelScheduledValues(ctx.currentTime);gain.setValueAtTime(0,ctx.currentTime);v.pause()})
  }
  await play(videos[0],cut,0,0);draw(videos[1]);await play(videos[1],total-cut,cut,1);
  // Real-time MediaRecorder can round the terminal timestamp down. Keep emitting the last frame until the nominal clock and a frame guard have elapsed.
  await new Promise<void>((resolve,reject)=>{const deadline=performance.now()+previewHoldMs(performance.now()-recordStart,total);const tick=()=>{if(signal.aborted||document.hidden){reject(Error('Cancelado: mantenha a aba aberta.'));return}g.drawImage(canvas,0,0);if(performance.now()>=deadline){resolve();return}raf=requestAnimationFrame(tick)};timer=window.setTimeout(()=>reject(Error('Tempo limite na finalização.')),Math.max(5000,deadline-performance.now()+2000));tick()}).finally(()=>{clearTimeout(timer);cancelAnimationFrame(raf)})
  recorder.stop();const blob=await recording;if(!blob.size)throw Error('Arquivo vazio.');progress(1);return blob
 }finally{clearTimeout(timer);cancelAnimationFrame(raf);if(rec&&rec.state!=='inactive')rec.stop();videos.forEach(v=>{v.pause();v.removeAttribute('src');v.load()});nodes.forEach(n=>n.disconnect());gains.forEach(n=>n.disconnect());stream.getTracks().forEach(t=>t.stop());dest.stream.getTracks().forEach(t=>t.stop());urls.forEach(u=>URL.revokeObjectURL(u))}
}

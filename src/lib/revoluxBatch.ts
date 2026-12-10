// Local, real-time preview renderer. No upload or server API.
export type Source = {file:File;duration:number;width:number;height:number}
export async function probe(file:File):Promise<Source>{
 const v=document.createElement('video'),url=URL.createObjectURL(file)
 v.preload='metadata';v.src=url
 try{await ready(v);if(!Number.isFinite(v.duration)||v.duration<=0||!v.videoWidth)throw Error('Formato ou duração não suportados.');return {file,duration:v.duration,width:v.videoWidth,height:v.videoHeight}}
 finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(url)}
}
function ready(v:HTMLVideoElement){return new Promise<void>((resolve,reject)=>{if(v.readyState>=2){resolve();return}const end=(err?:Error)=>{clearTimeout(t);v.removeEventListener('loadeddata',ok);v.removeEventListener('error',bad);err?reject(err):resolve()};const ok=()=>end(),bad=()=>end(Error('Não foi possível decodificar o vídeo. Use MP4 H.264/AAC.'));const t=setTimeout(()=>end(Error('Tempo limite ao abrir vídeo.')),15000);v.addEventListener('loadeddata',ok);v.addEventListener('error',bad);v.preload='auto'})}
export function chooseMime(){if(typeof MediaRecorder==='undefined')return '';return ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(s=>MediaRecorder.isTypeSupported(s))??''}
export async function renderPreview(source:Source,signature:Source,cut:number,total:number,ctx:AudioContext,signal:AbortSignal,progress:(v:number)=>void):Promise<Blob>{
 if(!(cut>0&&total>cut&&source.duration+0.02>=cut&&signature.duration+0.02>=total-cut))throw Error('Duração insuficiente para o corte.')
 if(signal.aborted||document.hidden)throw Error('Processamento cancelado ou aba inativa.')
 const mime=chooseMime();if(!mime)throw Error('Este navegador não suporta gravação de vídeo. Use Chrome ou Edge.')
 const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720
 const g=canvas.getContext('2d');if(!g)throw Error('Canvas indisponível.')
 const dest=ctx.createMediaStreamDestination();const stream=canvas.captureStream(30);dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t))
 const urls=[source,signature].map(s=>URL.createObjectURL(s.file))
 const videos=urls.map(url=>{const v=document.createElement('video');v.src=url;v.preload='auto';v.playsInline=true;return v})
 const nodes=videos.map(v=>{const node=ctx.createMediaElementSource(v);node.connect(dest);return node})
 let rec:MediaRecorder|undefined;let raf=0;let timer=0
 const draw=(v:HTMLVideoElement)=>{const scale=Math.min(1280/v.videoWidth,720/v.videoHeight),w=v.videoWidth*scale,h=v.videoHeight*scale;g.fillStyle='#000';g.fillRect(0,0,1280,720);g.drawImage(v,(1280-w)/2,(720-h)/2,w,h)}
 try{
  await Promise.all(videos.map(ready));if(signal.aborted)throw Error('Cancelado.')
  const chunks:Blob[]=[];rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3500000,audioBitsPerSecond:128000})
  const recorder=rec;const recording=new Promise<Blob>((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType}));recorder.onerror=()=>reject(Error('Erro do codificador.'))});void recording.catch(()=>{})
  draw(videos[0]);recorder.start(250)
  const play=async(v:HTMLVideoElement,length:number,offset:number)=>{
   if(signal.aborted)throw Error('Cancelado.')
   await v.play()
   await new Promise<void>((resolve,reject)=>{
    const started=performance.now();let last=0;let moved=started
    const tick=()=>{if(signal.aborted||document.hidden){reject(Error('Cancelado: mantenha a aba aberta.'));return}if(v.error){reject(Error('Falha na decodificação.'));return}draw(v);const now=performance.now();if(v.currentTime>last+0.001){last=v.currentTime;moved=now}progress(Math.min(1,(offset+v.currentTime)/total));if(v.currentTime>=length-0.008||(v.ended&&v.currentTime>=length-0.06)){v.pause();resolve();return}if(v.ended||now-moved>5000||now-started>(length+10)*1000){reject(Error('Reprodução interrompida.'));return}raf=requestAnimationFrame(tick)}
    timer=window.setTimeout(()=>reject(Error('Tempo limite.')), (length+12)*1000);tick()
   }).finally(()=>{clearTimeout(timer);cancelAnimationFrame(raf);v.pause()})
  }
  await play(videos[0],cut,0);draw(videos[1]);await play(videos[1],total-cut,cut);recorder.stop();const blob=await recording;if(!blob.size)throw Error('Arquivo vazio.');progress(1);return blob
 }finally{clearTimeout(timer);cancelAnimationFrame(raf);if(rec&&rec.state!=='inactive')rec.stop();videos.forEach(v=>{v.pause();v.removeAttribute('src');v.load()});nodes.forEach(n=>n.disconnect());stream.getTracks().forEach(t=>t.stop());dest.stream.getTracks().forEach(t=>t.stop());urls.forEach(u=>URL.revokeObjectURL(u))}
}

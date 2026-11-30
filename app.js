let selectedModel="0", imageEl=null, corners=[];
const photo=document.getElementById("photo"), canvas=document.getElementById("cornerCanvas"), ctx=canvas.getContext("2d");
const panel=document.getElementById("cornerPanel"), statusEl=document.getElementById("cornerStatus");
const grade=document.getElementById("grade"), result=document.getElementById("result");
const undo=document.getElementById("undoCorner"), reset=document.getElementById("resetCorners");
const uploadError=document.getElementById("uploadError");
let naturalW=0,naturalH=0,scale=1;

let progressTimer=null;
function showProgress(percent,label,indeterminate=false){
 const safe=Math.max(0,Math.min(100,Math.round(percent)));
 result.innerHTML=`<div class="progressBox">
   <div class="progressTop"><strong>${label}</strong><span id="progressPercent">${safe}%</span></div>
   <div class="progressTrack ${indeterminate?"isIndeterminate":""}"><div class="progressFill" style="width:${safe}%"></div></div>
   <div class="progressNote">No cierres esta página mientras se procesa el examen.</div>
  </div>`;
}
function stopProgress(){if(progressTimer){clearInterval(progressTimer);progressTimer=null;}}
function startLoadingProgress(){
 let p=4;
 showProgress(p,"Preparando el lector de imágenes…",true);
 progressTimer=setInterval(()=>{
  // Indeterminate phase: show slow progress only up to 24% until OpenCV confirms ready.
  p=Math.min(24,p+1);
  const fill=result.querySelector(".progressFill"), pct=result.querySelector("#progressPercent");
  if(fill)fill.style.width=p+"%";
  if(pct)pct.textContent=p+"%";
 },900);
}
function setStage(p,label){
 stopProgress();showProgress(p,label,false);
}

document.querySelectorAll(".model").forEach(b=>b.addEventListener("click",()=>{
 selectedModel=b.dataset.model;document.querySelectorAll(".model").forEach(x=>x.classList.toggle("active",x===b));result.innerHTML="";
}));
function updateState(){
 const labels=["arriba izquierda","arriba derecha","abajo derecha","abajo izquierda"];
 statusEl.textContent=corners.length<4
  ? `Marca el punto ${corners.length+1} de 4: esquina ${labels[corners.length]}.`
  : "¡Perfecto! Ya están marcadas las cuatro esquinas. Pulsa «Enderezar y procesar examen».";
 undo.disabled=corners.length===0;
 grade.disabled=!(imageEl&&corners.length===4);
}
function redraw(){
 if(!imageEl)return;
 const available=Math.max(240,Math.min(panel.clientWidth-24,720));
 scale=Math.min(1,available/naturalW);
 canvas.width=Math.round(naturalW*scale);canvas.height=Math.round(naturalH*scale);
 canvas.style.width=canvas.width+"px";canvas.style.height=canvas.height+"px";
 ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(imageEl,0,0,canvas.width,canvas.height);
 if(corners.length>1){
  ctx.beginPath();corners.forEach((p,i)=>{const x=p.x*scale,y=p.y*scale;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
  ctx.strokeStyle="#f04432";ctx.lineWidth=3;ctx.stroke();
 }
 corners.forEach((p,i)=>{
  const x=p.x*scale,y=p.y*scale;
  ctx.beginPath();ctx.arc(x,y,Math.max(12,canvas.width/48),0,Math.PI*2);
  ctx.fillStyle="#e74432";ctx.fill();ctx.lineWidth=3;ctx.strokeStyle="#fff";ctx.stroke();
  ctx.fillStyle="#fff";ctx.font="bold 16px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(String(i+1),x,y);
 });
}
photo.addEventListener("change",()=>{
 const file=photo.files&&photo.files[0];imageEl=null;corners=[];grade.disabled=true;result.innerHTML="";uploadError.hidden=true;
 if(!file)return;
 if(!file.type.startsWith("image/")){uploadError.textContent="El archivo no parece ser una imagen. Elige un JPG, PNG o WEBP.";uploadError.hidden=false;return;}
 const reader=new FileReader();
 reader.onerror=()=>{uploadError.textContent="No se ha podido leer el archivo. Prueba a guardar la foto como JPG.";uploadError.hidden=false;};
 reader.onload=()=>{
  const img=new Image();
  img.onload=()=>{
   imageEl=img;naturalW=img.naturalWidth;naturalH=img.naturalHeight;
   panel.hidden=false;redraw();updateState();
   panel.scrollIntoView({behavior:"smooth",block:"start"});
  };
  img.onerror=()=>{uploadError.textContent="El móvil no ha podido abrir esta imagen. Prueba a subirla como JPG o PNG.";uploadError.hidden=false;};
  img.src=reader.result;
 };
 reader.readAsDataURL(file);
});
canvas.addEventListener("pointerdown",ev=>{
 if(!imageEl||corners.length>=4)return;
 ev.preventDefault();
 const rect=canvas.getBoundingClientRect();
 const x=(ev.clientX-rect.left)*(naturalW/rect.width);
 const y=(ev.clientY-rect.top)*(naturalH/rect.height);
 corners.push({x,y});redraw();updateState();
});
undo.addEventListener("click",()=>{corners.pop();redraw();updateState();});
reset.addEventListener("click",()=>{corners=[];redraw();updateState();});
window.addEventListener("resize",()=>{if(imageEl)redraw();});

let cvLoadPromise=null;
function waitCV(){
 if(cvLoadPromise) return cvLoadPromise;
 cvLoadPromise=new Promise((resolve,reject)=>{
  let settled=false, script=null, timer=null;
  const fail=(message)=>{
   if(settled)return; settled=true;
   if(timer)clearInterval(timer);
   reject(new Error(message));
  };
  const ready=(lib)=>{
   if(settled)return;
   if(lib && lib.Mat && lib.getPerspectiveTransform){
    window.cv=lib;settled=true;if(timer)clearInterval(timer);resolve(lib);
   }
  };
  const started=Date.now();
  const poll=()=>{
   let lib=window.cv;
   if(lib && typeof lib.then==="function"){
    // Newer OpenCV builds expose cv as a Promise. Attach only once.
    if(!window.__cvPromiseObserved){
     window.__cvPromiseObserved=true;
     Promise.resolve(lib).then(realCv=>{window.cv=realCv;ready(realCv);}).catch(()=>fail("OpenCV no ha podido inicializarse. Comprueba la conexión y vuelve a cargar la página."));
    }
   } else if(lib) {
    ready(lib);
   }
   if(!settled && Date.now()-started>45000){
    fail("El motor de lectura ha tardado demasiado en arrancar. Puede que el móvil o la conexión estén bloqueando OpenCV. Recarga la página y vuelve a intentarlo.");
   }
  };
  // Define the Emscripten callback before loading the library.
  window.Module=window.Module||{};
  const previous=window.Module.onRuntimeInitialized;
  window.Module.onRuntimeInitialized=function(){
   if(typeof previous==="function")previous();
   poll();
  };
  script=document.getElementById("opencv-loader");
  if(!script){
   script=document.createElement("script");script.id="opencv-loader";
   script.src="https://docs.opencv.org/4.x/opencv.js";script.async=true;
   script.onerror=()=>fail("No se pudo descargar OpenCV.js. Comprueba que el móvil tiene Internet y que no bloquea la descarga.");
   document.head.appendChild(script);
  }
  timer=setInterval(poll,250);
  poll();
 });
 return cvLoadPromise;
}
function warpUsingCorners(){
 // Reducir fotos enormes del móvil antes de pasarlas a OpenCV para ahorrar memoria y tiempo.
 const maxSide=1800, factor=Math.min(1,maxSide/Math.max(naturalW,naturalH));
 const small=document.createElement("canvas");
 small.width=Math.round(naturalW*factor);small.height=Math.round(naturalH*factor);
 small.getContext("2d",{willReadFrequently:true}).drawImage(imageEl,0,0,small.width,small.height);
 const src=cv.imread(small);
 const scaledCorners=corners.map(p=>({x:p.x*factor,y:p.y*factor}));
 const srcPts=cv.matFromArray(4,1,cv.CV_32FC2,scaledCorners.flatMap(p=>[p.x,p.y]));
 const dstPts=cv.matFromArray(4,1,cv.CV_32FC2,[0,0,510,0,510,756,0,756]);
 const M=cv.getPerspectiveTransform(srcPts,dstPts), warped=new cv.Mat();
 cv.warpPerspective(src,warped,M,new cv.Size(511,757),cv.INTER_CUBIC,cv.BORDER_REPLICATE);
 src.delete();srcPts.delete();dstPts.delete();M.delete();return warped;
}
function scoreRing(gray,cx,cy){
 let score=0;
 for(let y=Math.max(0,Math.floor(cy-8));y<=Math.min(756,Math.ceil(cy+8));y++){
  for(let x=Math.max(0,Math.floor(cx-8));x<=Math.min(510,Math.ceil(cx+8));x++){
   const dx=x-cx,dy=y-cy,r=Math.sqrt(dx*dx+dy*dy);
   if(r<4.2||r>8.2)continue;
   if(gray.ucharAt(y,x)<170)score++;
  }
 }
 return score;
}
async function readAnswers(warped){
 const gray=new cv.Mat();cv.cvtColor(warped,gray,cv.COLOR_RGBA2GRAY);
 const answers=[],blank=[],unclear=[];
 for(let q=0;q<20;q++){
  const scores=window.COORDENADAS_MODELO[q].map(([x,y])=>scoreRing(gray,x,y));
  const order=scores.map((s,i)=>({s,i})).sort((a,b)=>b.s-a.s);
  if(order[0].s<7){blank.push(q+1);answers.push(null);}
  else if(order[0].s-order[1].s<4){unclear.push(q+1);answers.push(null);}
  else answers.push(["A","B","E"][order[0].i]);
  showProgress(55+Math.round((q+1)/20*40),`Leyendo respuestas: ${q+1} de 20…`);
  // Yield so the progress bar can repaint on mobile Safari.
  await new Promise(resolve=>setTimeout(resolve,0));
 }
 gray.delete();return {answers,blank,unclear};
}
grade.addEventListener("click",async()=>{
 if(!imageEl){result.innerHTML='<div class="hintbox">Primero selecciona una fotografía.</div>';return;}
 if(corners.length!==4){result.innerHTML='<div class="hintbox">Marca las cuatro esquinas de la hoja antes de procesar.</div>';return;}
 grade.disabled=true;grade.textContent="Procesando…";
 let warped=null;
 try{
  startLoadingProgress();
  await waitCV();
  setStage(35,"Lector preparado. Enderezando la fotografía…");
  // Let the browser paint the stage before the CPU-heavy transform.
  await new Promise(resolve=>setTimeout(resolve,30));
  warped=warpUsingCorners();
  setStage(55,"Hoja enderezada. Comprobando las respuestas…");
  await new Promise(resolve=>setTimeout(resolve,30));
  const read=await readAnswers(warped);
  stopProgress();
  if(read.unclear.length){
   result.innerHTML=`<div class="hintbox"><strong>Examen no corregido, mala lectura de:</strong> ${read.unclear.join(", ")}.${read.blank.length?`<br>En blanco: ${read.blank.join(", ")}.`:""}<br>No se calcula la nota.</div>`;
   return;
  }
  const key=window.CLAVE_RESPUESTAS&&window.CLAVE_RESPUESTAS[selectedModel];
  if(!Array.isArray(key)||key.length!==20)throw new Error("No se encuentra la clave de este modelo.");
  let ok=0,bad=0;const wrong=[];
  read.answers.forEach((a,i)=>{if(a===null)return;if(a===key[i])ok++;else{bad++;wrong.push(i+1);}});
  result.innerHTML=`<div class="successbox"><strong>Examen corregido · Modelo ${selectedModel}</strong><div class="stats"><div class="stat"><b>${ok}</b>Correctas</div><div class="stat"><b>${bad}</b>Incorrectas</div><div class="stat"><b>${read.blank.length}</b>En blanco</div></div>${wrong.length?`<div class="detail">Incorrectas: ${wrong.join(", ")}</div>`:""}${read.blank.length?`<div class="detail">En blanco: ${read.blank.join(", ")}</div>`:""}</div>`;
 }catch(e){
  stopProgress();cvLoadPromise=null;window.__cvPromiseObserved=false;
  result.innerHTML=`<div class="hintbox"><strong>No se ha podido procesar el examen.</strong><br>${e.message||"Error al procesar la imagen."}</div>`;
 }finally{
  stopProgress();if(warped)warped.delete();
  grade.disabled=!(imageEl&&corners.length===4);grade.textContent="Enderezar y procesar examen";
 }
});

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

// Procesamiento nativo del navegador: no descarga OpenCV ni depende de WebAssembly.
function solveLinearSystem(A,b){
 const n=b.length;
 for(let i=0;i<n;i++){
  let max=i;
  for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[max][i]))max=r;
  [A[i],A[max]]=[A[max],A[i]];[b[i],b[max]]=[b[max],b[i]];
  const pivot=A[i][i];
  if(Math.abs(pivot)<1e-10)throw new Error("No se pueden usar esas cuatro esquinas. Vuelve a marcarlas más cerca de las esquinas del papel.");
  for(let c=i;c<n;c++)A[i][c]/=pivot;b[i]/=pivot;
  for(let r=0;r<n;r++)if(r!==i){
   const f=A[r][i];
   for(let c=i;c<n;c++)A[r][c]-=f*A[i][c];
   b[r]-=f*b[i];
  }
 }
 return b;
}
function makeHomography(srcPts,dstPts){
 const A=[],b=[];
 for(let i=0;i<4;i++){
  const {x,y}=srcPts[i],{x:u,y:v}=dstPts[i];
  A.push([x,y,1,0,0,0,-u*x,-u*y]);b.push(u);
  A.push([0,0,0,x,y,1,-v*x,-v*y]);b.push(v);
 }
 const h=solveLinearSystem(A,b);
 return [...h,1];
}
function warpWithBrowserCanvas(){
 const outW=511,outH=757;
 const source=document.createElement("canvas");
 source.width=naturalW;source.height=naturalH;
 const sctx=source.getContext("2d",{willReadFrequently:true});
 sctx.drawImage(imageEl,0,0,naturalW,naturalH);
 const sourceData=sctx.getImageData(0,0,naturalW,naturalH).data;
 const dstPts=[{x:0,y:0},{x:outW-1,y:0},{x:outW-1,y:outH-1},{x:0,y:outH-1}];
 const H=makeHomography(corners,dstPts);
 const out=document.createElement("canvas");out.width=outW;out.height=outH;
 const octx=out.getContext("2d",{willReadFrequently:true});
 const outImage=octx.createImageData(outW,outH),d=outImage.data;
 for(let y=0;y<outH;y++){
  for(let x=0;x<outW;x++){
   const den=H[6]*x+H[7]*y+1;
   const sx=(H[0]*x+H[1]*y+H[2])/den;
   const sy=(H[3]*x+H[4]*y+H[5])/den;
   const di=(y*outW+x)*4;
   if(sx>=0&&sy>=0&&sx<naturalW&&sy<naturalH){
    const si=(Math.round(sy)*naturalW+Math.round(sx))*4;
    d[di]=sourceData[si];d[di+1]=sourceData[si+1];d[di+2]=sourceData[si+2];d[di+3]=255;
   }else{d[di]=255;d[di+1]=255;d[di+2]=255;d[di+3]=255;}
  }
  if(y%80===0){
   showProgress(30+Math.round(y/outH*24),"Corrigiendo la perspectiva…");
   await new Promise(resolve=>setTimeout(resolve,0));
  }
 }
 octx.putImageData(outImage,0,0);
 return octx.getImageData(0,0,outW,outH);
}
function ringScore(imageData,cx,cy){
 const {data,width,height}=imageData;
 let score=0;
 for(let y=Math.max(0,Math.floor(cy-8));y<=Math.min(height-1,Math.ceil(cy+8));y++){
  for(let x=Math.max(0,Math.floor(cx-8));x<=Math.min(width-1,Math.ceil(cx+8));x++){
   const dx=x-cx,dy=y-cy,r=Math.sqrt(dx*dx+dy*dy);
   if(r<4.2||r>8.2)continue;
   const i=(y*width+x)*4;
   // Luminance: ink detection independent of blue/black/red hue.
   const lum=.299*data[i]+.587*data[i+1]+.114*data[i+2];
   if(lum<170)score++;
  }
 }
 return score;
}
async function readAnswers(imageData){
 const answers=[],blank=[],unclear=[];
 for(let q=0;q<20;q++){
  const scores=window.COORDENADAS_MODELO[q].map(([x,y])=>ringScore(imageData,x,y));
  const order=scores.map((s,i)=>({s,i})).sort((a,b)=>b.s-a.s);
  if(order[0].s<7){blank.push(q+1);answers.push(null);}
  else if(order[0].s-order[1].s<4){unclear.push(q+1);answers.push(null);}
  else answers.push(["A","B","E"][order[0].i]);
  showProgress(55+Math.round((q+1)/20*40),`Leyendo respuestas: ${q+1} de 20…`);
  await new Promise(resolve=>setTimeout(resolve,0));
 }
 return {answers,blank,unclear};
}
grade.addEventListener("click",async()=>{
 if(!imageEl){result.innerHTML='<div class="hintbox">Primero selecciona una fotografía.</div>';return;}
 if(corners.length!==4){result.innerHTML='<div class="hintbox">Marca las cuatro esquinas de la hoja antes de procesar.</div>';return;}
 grade.disabled=true;grade.textContent="Procesando…";
 let warpedData=null;
 try{
  startLoadingProgress();
  await new Promise(resolve=>setTimeout(resolve,80));
  setStage(18,"Preparando la fotografía…");
  await new Promise(resolve=>setTimeout(resolve,30));
  warpedData=await warpWithBrowserCanvas();
  setStage(55,"Hoja enderezada. Leyendo las 20 respuestas…");
  await new Promise(resolve=>setTimeout(resolve,30));
  const read=await readAnswers(warpedData);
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
  stopProgress();
  result.innerHTML=`<div class="hintbox"><strong>No se ha podido procesar el examen.</strong><br>${e.message||"Error al procesar la imagen."}</div>`;
 }finally{
  stopProgress();grade.disabled=!(imageEl&&corners.length===4);grade.textContent="Enderezar y procesar examen";
 }
});

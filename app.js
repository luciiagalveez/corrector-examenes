let selectedModel = "0";
let selectedImage = null;
let cvReady = false;
const photo = document.getElementById("photo");
const preview = document.getElementById("preview");
const previewWrap = document.getElementById("previewWrap");
const grade = document.getElementById("grade");
const result = document.getElementById("result");

function setMessage(html) { result.innerHTML = html; }

function waitForOpenCV() {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (window.cv && cv.Mat && cv.findContours) {
        clearInterval(timer); cvReady = true; resolve();
      } else if (Date.now() - started > 25000) {
        clearInterval(timer); reject(new Error("No se ha podido cargar el módulo de análisis. Comprueba la conexión a Internet y vuelve a intentarlo."));
      }
    }, 250);
  });
}

document.querySelectorAll(".model").forEach(button => button.addEventListener("click", () => {
  selectedModel = button.dataset.model;
  document.querySelectorAll(".model").forEach(b => b.classList.toggle("active", b === button));
  setMessage("");
}));

photo.addEventListener("change", () => {
  const file = photo.files && photo.files[0];
  selectedImage = null;
  grade.disabled = true;
  setMessage("");
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    setMessage('<div class="hintbox">Formato no válido. Selecciona una imagen JPG, PNG o WEBP.</div>');
    return;
  }
  const url = URL.createObjectURL(file);
  preview.src = url;
  previewWrap.hidden = false;
  const img = new Image();
  img.onload = () => { selectedImage = img; grade.disabled = false; };
  img.onerror = () => setMessage('<div class="hintbox">No se ha podido abrir la imagen.</div>');
  img.src = url;
});

document.getElementById("removePhoto").addEventListener("click", () => {
  photo.value = ""; selectedImage = null; grade.disabled = true;
  preview.removeAttribute("src"); previewWrap.hidden = true; setMessage("");
});

function orderCorners(points) {
  const pts = points.map(p => ({x:p.x, y:p.y}));
  const sum = pts.map(p => p.x+p.y);
  const diff = pts.map(p => p.x-p.y);
  return [
    pts[sum.indexOf(Math.min(...sum))], // top-left
    pts[diff.indexOf(Math.max(...diff))], // top-right
    pts[sum.indexOf(Math.max(...sum))], // bottom-right
    pts[diff.indexOf(Math.min(...diff))] // bottom-left
  ];
}

function findPageAndWarp(img) {
  const src = cv.imread(img);
  const gray = new cv.Mat(), blur = new cv.Mat(), edges = new cv.Mat();
  const contours = new cv.MatVector(), hierarchy = new cv.Mat();
  cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
  cv.GaussianBlur(gray, blur, new cv.Size(5,5), 0);
  cv.Canny(blur, edges, 35, 110);
  cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

  let best = null, bestArea = 0;
  for (let i=0; i<contours.size(); i++) {
    const c = contours.get(i);
    const area = cv.contourArea(c);
    if (area < src.cols*src.rows*0.22 || area < bestArea) { c.delete(); continue; }
    const peri = cv.arcLength(c, true);
    const approx = new cv.Mat();
    cv.approxPolyDP(c, approx, 0.025*peri, true);
    if (approx.rows === 4 && cv.isContourConvex(approx)) {
      bestArea = area;
      if (best) best.delete();
      best = approx.clone();
    }
    approx.delete(); c.delete();
  }
  if (!best) {
    src.delete(); gray.delete(); blur.delete(); edges.delete(); contours.delete(); hierarchy.delete();
    throw new Error("No he podido localizar los cuatro bordes de la hoja. Haz la foto desde arriba y deja un pequeño margen alrededor del papel.");
  }

  const pts = [];
  for (let i=0; i<4; i++) pts.push({x:best.intAt(i,0), y:best.intAt(i,1)});
  const ordered = orderCorners(pts);
  const srcPts = cv.matFromArray(4,1,cv.CV_32FC2,ordered.flatMap(p=>[p.x,p.y]));
  const dstPts = cv.matFromArray(4,1,cv.CV_32FC2,[0,0,510,0,510,756,0,756]);
  const M = cv.getPerspectiveTransform(srcPts,dstPts);
  const warped = new cv.Mat();
  cv.warpPerspective(src,warped,M,new cv.Size(511,757),cv.INTER_CUBIC,cv.BORDER_REPLICATE);

  best.delete(); srcPts.delete(); dstPts.delete(); M.delete();
  src.delete(); gray.delete(); blur.delete(); edges.delete(); contours.delete(); hierarchy.delete();
  return warped;
}

function inkScore(gray, cx, cy) {
  // Cuenta tinta en una corona alrededor del rótulo impreso. No depende del color.
  let score = 0;
  for (let y=Math.max(0,Math.floor(cy-8)); y<=Math.min(756,Math.ceil(cy+8)); y++) {
    for (let x=Math.max(0,Math.floor(cx-8)); x<=Math.min(510,Math.ceil(cx+8)); x++) {
      const dx=x-cx, dy=y-cy, r=Math.sqrt(dx*dx+dy*dy);
      if (r<4.2 || r>8.2) continue;
      const v=gray.ucharAt(y,x);
      if (v<155) score++;
    }
  }
  return score;
}

function readAnswers(warped) {
  const gray = new cv.Mat();
  cv.cvtColor(warped,gray,cv.COLOR_RGBA2GRAY);
  const detected=[], blank=[], unreadable=[];
  for(let q=0;q<20;q++){
    const scores=window.COORDENADAS_MODELO[q].map(([x,y])=>inkScore(gray,x,y));
    const ranked=scores.map((score,index)=>({score,index})).sort((a,b)=>b.score-a.score);
    const first=ranked[0], second=ranked[1];
    if(first.score<8){blank.push(q+1);detected.push(null);}
    else if(first.score-second.score<5){unreadable.push(q+1);detected.push(null);}
    else detected.push(["A","B","E"][first.index]);
  }
  gray.delete();
  return {detected,blank,unreadable};
}

grade.addEventListener("click", async () => {
  if(!selectedImage) return;
  grade.disabled=true;
  setMessage('<div class="hintbox">Analizando la hoja y las marcas…</div>');
  let warped=null;
  try {
    await waitForOpenCV();
    warped=findPageAndWarp(selectedImage);
    const read=readAnswers(warped);
    if(read.unreadable.length){
      setMessage(`<div class="hintbox"><strong>Examen no corregido, mala lectura de:</strong> ${read.unreadable.join(", ")}.${read.blank.length?`<br>Sin respuesta detectada: ${read.blank.join(", ")}.`:""}<br>No se calcula la nota.</div>`);
      return;
    }
    const key=window.CLAVE_RESPUESTAS && window.CLAVE_RESPUESTAS[selectedModel];
    if(!Array.isArray(key)||key.length!==20) throw new Error("No se encuentra la clave del modelo seleccionado.");
    let correct=0,incorrect=0; const wrong=[];
    read.detected.forEach((a,i)=>{if(a===null)return;if(a===key[i])correct++;else{incorrect++;wrong.push(i+1);}});
    setMessage(`<div class="successbox"><strong>Examen corregido · Modelo ${selectedModel}</strong><div class="stats"><div class="stat"><b>${correct}</b>Correctas</div><div class="stat"><b>${incorrect}</b>Incorrectas</div><div class="stat"><b>${read.blank.length}</b>En blanco</div></div>${wrong.length?`<div class="detail">Incorrectas: ${wrong.join(", ")}</div>`:""}${read.blank.length?`<div class="detail">En blanco: ${read.blank.join(", ")}</div>`:""}</div>`);
  } catch(e) {
    setMessage(`<div class="hintbox">${e.message || "No se ha podido procesar la imagen."}</div>`);
  } finally {
    if(warped) warped.delete();
    grade.disabled=false;
  }
});

let selectedModel = "0";
let imageBitmap = null;
const photo = document.getElementById("photo");
const preview = document.getElementById("preview");
const previewWrap = document.getElementById("previewWrap");
const grade = document.getElementById("grade");
const result = document.getElementById("result");

document.querySelectorAll(".model").forEach(button => button.addEventListener("click", () => {
  selectedModel = button.dataset.model;
  document.querySelectorAll(".model").forEach(b => b.classList.toggle("active", b === button));
  result.innerHTML = "";
}));

photo.addEventListener("change", async () => {
  const file = photo.files && photo.files[0];
  imageBitmap = null;
  result.innerHTML = "";
  if (!file) return;
  if (!["image/jpeg","image/png","image/webp"].includes(file.type)) {
    result.innerHTML = '<div class="hintbox">Formato no válido. Sube una imagen JPG, PNG o WEBP.</div>';
    return;
  }
  try {
    imageBitmap = await createImageBitmap(file);
    preview.src = URL.createObjectURL(file);
    previewWrap.hidden = false;
    grade.disabled = false;
  } catch (err) {
    result.innerHTML = '<div class="hintbox">No se ha podido abrir la imagen. Prueba con otro JPG o PNG.</div>';
  }
});

document.getElementById("removePhoto").addEventListener("click", () => {
  photo.value = "";
  imageBitmap = null;
  preview.removeAttribute("src");
  previewWrap.hidden = true;
  grade.disabled = true;
  result.innerHTML = "";
});

// Detecta tinta en el anillo exterior de cada rótulo a), b), e.
// El color no importa: cuenta tinta oscura negra o tinta cromática azul/roja.
// El centro se excluye para no confundir la tinta del círculo con la letra impresa.
function scoreOption(data, width, height, cxPt, cyPt, scale) {
  const cx = cxPt * scale, cy = cyPt * scale;
  const inner = 6.0 * scale, outer = 8.8 * scale;
  let score = 0;
  const x0 = Math.max(0, Math.floor(cx - outer));
  const x1 = Math.min(width - 1, Math.ceil(cx + outer));
  const y0 = Math.max(0, Math.floor(cy - outer));
  const y1 = Math.min(height - 1, Math.ceil(cy + outer));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx, dy = y - cy;
      const radius = Math.sqrt(dx * dx + dy * dy);
      if (radius < inner || radius > outer) continue;
      const i = (y * width + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (luminance < 155 || (chroma > 35 && luminance < 205)) score++;
    }
  }
  return score;
}

function analyzeImage() {
  if (!imageBitmap) throw new Error("Primero selecciona una imagen.");
  const w = imageBitmap.width, h = imageBitmap.height;
  const ratio = w / h;
  if (Math.abs(ratio - (511 / 757)) > 0.035) {
    throw new Error("La imagen debe mostrar la hoja completa en vertical, sin recortar. La foto debe incluir los cuatro bordes.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(imageBitmap, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const scaleX = w / 511, scaleY = h / 757;
  const detected = [], blank = [], unreadable = [], scoreDetails = [];

  for (let q = 0; q < 20; q++) {
    const candidates = window.COORDENADAS_MODELO[q].map(([x, y]) =>
      scoreOption(data, w, h, x, y, (scaleX + scaleY) / 2)
    );
    const sorted = candidates.map((score, index) => ({ score, index }))
      .sort((a, b) => b.score - a.score);
    const top = sorted[0], second = sorted[1];
    scoreDetails.push(candidates);

    // Sin trazo suficiente: pregunta en blanco.
    if (top.score < 72) {
      blank.push(q + 1);
      detected.push(null);
    // Si las dos opciones más probables están demasiado cerca, lectura dudosa.
    } else if (top.score - second.score < 32) {
      unreadable.push(q + 1);
      detected.push(null);
    } else {
      detected.push(["A", "B", "E"][top.index]);
    }
  }

  if (unreadable.length) {
    return { status: "unreadable", unreadable, blank, scoreDetails };
  }

  const key = window.CLAVE_RESPUESTAS && window.CLAVE_RESPUESTAS[selectedModel];
  if (!Array.isArray(key) || key.length !== 20) {
    throw new Error("No se encuentra la clave de respuestas del modelo seleccionado.");
  }

  let correct = 0, incorrect = 0;
  const wrong = [];
  detected.forEach((answer, i) => {
    if (answer === null) return;
    if (answer === key[i]) correct++;
    else { incorrect++; wrong.push(i + 1); }
  });

  return { status: "ok", correct, incorrect, blank: blank.length,
    wrong, blankQuestions: blank, detected };
}

grade.addEventListener("click", () => {
  result.innerHTML = '<div class="hintbox">Procesando imagen…</div>';
  try {
    const r = analyzeImage();
    if (r.status === "unreadable") {
      const parts = [];
      if (r.unreadable.length) parts.push("Mala lectura de: " + r.unreadable.join(", "));
      if (r.blank.length) parts.push("Sin respuesta detectada: " + r.blank.join(", "));
      result.innerHTML = `<div class="hintbox"><strong>Examen no corregido.</strong><br>${parts.join("<br>")}<br>No se calcula la nota.</div>`;
      return;
    }
    result.innerHTML = `<div class="successbox"><strong>Examen corregido · Modelo ${selectedModel}</strong>
      <div class="stats">
        <div class="stat"><b>${r.correct}</b>Correctas</div>
        <div class="stat"><b>${r.incorrect}</b>Incorrectas</div>
        <div class="stat"><b>${r.blank}</b>En blanco</div>
      </div>
      ${r.wrong.length ? `<div class="detail">Incorrectas: ${r.wrong.join(", ")}</div>` : ""}
      ${r.blankQuestions.length ? `<div class="detail">En blanco: ${r.blankQuestions.join(", ")}</div>` : ""}
    </div>`;
  } catch (error) {
    result.innerHTML = `<div class="hintbox">${error.message || "Ha ocurrido un error al procesar la imagen."}</div>`;
  }
});

import { formatRating, previewReviewScore } from "../utils/reviewSources";

// The same radio controls work before and after the web app mounts. All data is fictional.
export function previewSwitch(name: string, label: string, first: string, second: string): string {
  return `<form class="preview-switch" aria-label="${label}">${[first,second].map((option,i)=>
    `<label><input type="radio" name="${name}" value="${i}"${i===0?" checked":""}>${option}</label>`).join("")}</form>`;
}

const hera = { rating: 5, reviewCount: 3 };
const google = { rating: 4.8, reviewCount: 12 };

export function reviewExample() {
  const versions = [hera, previewReviewScore(hera, [google])];
  return `${previewSwitch("sources", "Fuentes de la valoración de Elena", "Solo HERA", "HERA + Google")}
    ${versions.map((score, i) => `<div class="example-body" data-example="${i ? "second" : "first"}">
      <div class="example-score"><svg class="rating-star" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3.1 6.4 7 1-5.1 4.9 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5.1-4.9 7-1z"/></svg><strong>${formatRating(score.rating)}</strong><span><b>${score.reviewCount} valoraciones</b>Media sobre 5</span></div>
      <div class="source-row"><span>HERA</span><strong>${formatRating(hera.rating)} · ${hera.reviewCount} opiniones</strong></div>
      <div class="source-row"><span>Google</span><strong>${i ? `${formatRating(google.rating)} · ${google.reviewCount} valoraciones` : "Sin incluir"}</strong></div>
      <p class="example-result">${i ? "La media incluye las cifras de Google declaradas por Elena." : "Selecciona HERA + Google para ver la media conjunta."}</p>
    </div>`).join("")}`;
}

function noteExample() {
  return `${previewSwitch("notes", "Comparar el texto de la nota", "Apuntes originales", "Borrador por apartados")}
    <div class="example-body">
      <div data-example="first"><b>Nota de la sesión</b>
        <p>Revisamos el registro de la semana. Comenta que le ha sido útil anotar las dudas al terminar el día. Queda por decidir si adelantamos la próxima cita.</p></div>
      <div data-example="second"><b>Trabajo en sesión</b>
        <p>Revisamos el registro de la semana. Comenta que le ha sido útil anotar las dudas al terminar el día.</p>
        <b>Pendiente</b><p>Decidir si adelantamos la próxima cita.</p></div>
      <p class="example-result">Ejemplo preparado con texto ficticio. Tú revisas el borrador antes de guardar.</p>
    </div>`;
}

export function referralExample() {
  return `<figure class="pro-preview pro-example"><div class="demo-window">
    <div class="pro-window-title">Derivación de Elena a Sara</div>
    ${previewSwitch("origin", "Procedencia del paciente", "Del directorio", "Paciente propio")}
    <ol class="example-body referral-steps">
      <li><b>Preparar la propuesta</b><span>Acuerdo vigente con Sara</span></li>
      <li data-example="first"><b>Esperar al paciente</b><span>Revisa la propuesta y decide si la autoriza.</span></li>
      <li data-example="second"><b>Confirmar la autorización previa</b><span>Elena confirma la mayoría de edad y que dispone de autorización.</span></li>
      <li><b>Respuesta de Sara</b><span>Puede aceptar o rechazar la derivación.</span></li>
    </ol>
    </div><figcaption>Datos de demostración</figcaption></figure>`;
}

export function professionalExample(id: "reviews" | "assistant") {
  const example = {
    reviews: { title: "Valoraciones de Elena García", body: reviewExample },
    assistant: { title: "Asistente HERA · Nota clínica", body: noteExample },
  }[id];
  return `<figure class="pro-preview pro-example"><div class="demo-window">
    <div class="pro-window-title">${example.title}</div>${example.body()}
    </div><figcaption>Datos de demostración</figcaption></figure>`;
}

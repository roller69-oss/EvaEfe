// Informes: arma los datos de uno o varios grupos con los MISMOS cálculos que el resto de la app.
// Sin dependencias de React: se puede probar con node.
import { notaContenido, configTest, fmt } from "./calc.js";
import { EVALS, notasAlumno, resumen } from "./notasGrupo.js";
import { compararCodigo, notasCompetencias, notasCriterios } from "./criterios.js";
import { PRUEBA } from "./baremos.js";

export const PERIODOS = [...EVALS, "final"];
export const nombrePeriodo = p => (p === "final" ? "Final" : `${p}.ª Ev.`);
export const nombrePeriodoLargo = p => (p === "final" ? "Nota final" : `${p}.ª evaluación`);

/** Calificación del boletín en palabras. */
export function calificacion(n) {
  if (n == null) return "";
  if (n < 5) return "Insuficiente";
  if (n < 6) return "Suficiente";
  if (n < 7) return "Bien";
  if (n < 9) return "Notable";
  return "Sobresaliente";
}

const MARCA = { exento: "E", np: "NP", compensatorio: "T" };

/** Texto corto de la nota de un contenido para tablas: "7,25", "E", "NP", "0*", "6,00 T". */
export function textoContenido(r, k) {
  const estado = k?.estado ?? "normal";
  if (estado === "exento") return "E";
  if (estado === "np") return "NP";
  if (r.ceroAuto) return "0*";
  if (r.nota == null) return "";
  return fmt(r.nota) + (estado === "compensatorio" ? " T" : "");
}

/**
 * Datos de un grupo para los informes.
 * d: lo que devuelve cargarDatosGrupo; periodos: ["1","2","3","final"] elegidos.
 * periodoCriterios: evaluación de la que se calculan criterios y competencias ("final" = todo el curso).
 */
export function modeloGrupo(d, periodos, periodoCriterios = "final") {
  const competencias = [...(d.competencias || [])].sort((a, b) => compararCodigo(a.codigo, b.codigo));
  const criterios = [...(d.criterios || [])].sort((a, b) => compararCodigo(a.codigo, b.codigo));
  const contPorEval = Object.fromEntries(EVALS.map(e => [e, d.contenidos.filter(c => String(c.evaluacion) === e)]));
  const csCrit = periodoCriterios === "final" ? d.contenidos : contPorEval[periodoCriterios] || [];
  const tests = d.contenidos.filter(c => c.tipo === "test");
  const bloques = competencias.map(ce => ({ ce, crs: criterios.filter(c => c.competencia_id === ce.id) })).filter(b => b.crs.length);
  const evaluados = new Set(csCrit.flatMap(c => (Array.isArray(c.criterios) ? c.criterios.map(e => e.criterio_id) : [])));

  const alumnos = d.alumnos.map((a, i) => {
    const n = notasAlumno(d, a.id);
    const cal = n.cal;
    const contenidos = {};
    for (const e of EVALS) contenidos[e] = contPorEval[e].map(c => { const k = cal[c.id]; const r = notaContenido(c, k); return { c, k, r, texto: textoContenido(r, k) }; });
    const ncr = notasCriterios(criterios, csCrit, cal);
    const nce = notasCompetencias(competencias, criterios, ncr);
    const pruebas = tests.map(c => ({ c, k: cal[c.id], r: notaContenido(c, cal[c.id]) }));
    return { a, num: i + 1, n, exenta: Boolean(n.exenta), contenidos, ncr, nce, pruebas };
  });

  return { grupo: d.grupo, curso: d.curso, periodos, periodoCriterios, contPorEval, criterios, competencias, bloques, evaluados, tests, alumnos };
}

/** Nota de un periodo de un alumno: { real, boletin, ajustada }. */
export const notaPeriodo = (al, p) => (p === "final" ? al.n.final : al.n.porEval[p]);

/** Tramos de calificación (sobre la nota de boletín, entera), como los piden los centros. */
export const BANDAS = [
  { k: "md", nombre: "Muy deficiente", rango: "0, 1, 2", desde: 0 },
  { k: "ins", nombre: "Insuficiente", rango: "3, 4", desde: 3 },
  { k: "suf", nombre: "Suficiente", rango: "5", desde: 5 },
  { k: "bien", nombre: "Bien", rango: "6", desde: 6 },
  { k: "not", nombre: "Notable", rango: "7, 8", desde: 7 },
  { k: "sob", nombre: "Sobresaliente", rango: "9, 10", desde: 9 },
];
const banda = n => [...BANDAS].reverse().find(b => n >= b.desde)?.k ?? "md";
const bandasVacias = () => Object.fromEntries(BANDAS.map(b => [b.k, 0]));
const media = v => { const x = v.filter(n => n != null); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };

/** Estadísticas de un grupo en un periodo, sobre la nota de boletín (media real aparte). */
export function estadisticas(m, p) {
  const notas = m.alumnos.map(al => notaPeriodo(al, p).boletin);
  const r = resumen(notas);
  const bandas = bandasVacias();
  for (const x of notas) if (x != null) bandas[banda(x)]++;
  const mediaReal = media(m.alumnos.map(al => notaPeriodo(al, p).real));
  return { total: m.alumnos.length, evaluados: r.n, media: r.media, mediaReal, aprobados: r.n - r.suspensos, suspensos: r.suspensos, pct: r.n ? (r.n - r.suspensos) / r.n * 100 : null, bandas };
}

/** Suma de estadísticas de varios grupos (para el total de un curso). */
export function sumarEstadisticas(lista) {
  const t = { total: 0, evaluados: 0, aprobados: 0, suspensos: 0, suma: 0, sumaReal: 0, nReal: 0, bandas: bandasVacias() };
  for (const s of lista) {
    t.total += s.total; t.evaluados += s.evaluados; t.aprobados += s.aprobados; t.suspensos += s.suspensos;
    t.suma += (s.media ?? 0) * s.evaluados;
    if (s.mediaReal != null) { t.sumaReal += s.mediaReal * s.evaluados; t.nReal += s.evaluados; }
    for (const k in t.bandas) t.bandas[k] += s.bandas[k];
  }
  return { ...t, media: t.evaluados ? t.suma / t.evaluados : null, mediaReal: t.nReal ? t.sumaReal / t.nReal : null, pct: t.evaluados ? t.aprobados / t.evaluados * 100 : null };
}

/**
 * Columnas de «Notas medias» de un curso en un periodo.
 * Evaluación: la media de cada contenido (0-10) y lo que aporta a la nota (media × peso).
 * Final: la media real de cada evaluación.
 */
export function columnasMedias(m, p) {
  if (p === "final") return EVALS.map(e => ({ id: e, nombre: nombrePeriodo(e), peso: null, valor: mg => ({ media: media(mg.alumnos.map(al => al.n.porEval[e].real)), aporta: null }) }));
  return m.contPorEval[p].map(c => ({
    id: c.id, nombre: c.nombre, peso: Number(c.peso),
    valor: mg => {
      const notas = mg.alumnos.map(al => { const x = al.contenidos[p].find(y => y.c.id === c.id); return x && x.r.cuenta ? x.r.nota : null; });
      const mm = media(notas);
      return { media: mm, aporta: mm == null ? null : mm * Number(c.peso) / 100 };
    },
  }));
}

/** "28 (96,4 %)" */
export const nPct = (n, total) => `${n} (${total ? fmt(n / total * 100, 1).replace(/,0$/, "") : "0"} %)`;

/** Texto de los test físicos de un alumno: "Salto 167 → 6,50 · …". */
export function textoPruebas(r) {
  return (r.detalle || []).map(x => {
    const n = PRUEBA[x.id]?.corto || x.id;
    if (x.exenta) return `${n} EX`;
    if (x.nota == null) return null;
    return `${n} ${x.resultado == null ? "—" : String(x.resultado).replace(".", ",")} → ${fmt(x.nota)}`;
  }).filter(Boolean).join(" · ");
}

/** Redondeo a 2 decimales como número (para Excel). */
const num2 = v => (v == null || Number.isNaN(v) ? null : Math.round(v * 100) / 100);

/**
 * Filas de Excel de un grupo: [cabecera, ...filas], con números como números.
 * datos: { notas, real, contenidos, criterios, competencias, tests, observaciones }
 */
export function filasExcel(m, datos) {
  const cab = ["Nº", "Alumno"];
  const cols = [];
  for (const p of m.periodos) {
    if (datos.contenidos && p !== "final") for (const c of m.contPorEval[p]) cols.push({ cab: `${nombrePeriodo(p)} · ${c.nombre} (${fmt(Number(c.peso), 0)}%)`, v: al => { const x = al.contenidos[p].find(y => y.c.id === c.id); return x.r.nota != null && !/^(E|NP)$/.test(x.texto) ? num2(x.r.nota) : x.texto; } });
    if (datos.notas) {
      if (datos.real) cols.push({ cab: `${nombrePeriodo(p)} real`, v: al => num2(notaPeriodo(al, p).real) });
      cols.push({ cab: `${nombrePeriodo(p)} boletín`, v: al => (al.exenta ? "Exenta" : notaPeriodo(al, p).boletin ?? null) });
    }
  }
  if (datos.criterios) for (const cr of m.criterios) cols.push({ cab: `Criterio ${cr.codigo}`, v: al => num2(al.ncr[cr.id]) });
  if (datos.competencias) for (const ce of m.competencias) cols.push({ cab: ce.codigo, v: al => num2(al.nce[ce.id]) });
  if (datos.tests) for (const t of m.tests) {
    for (const id of configTest(t).pruebas) {
      cols.push({ cab: `${t.nombre} · ${PRUEBA[id]?.corto || id} resultado`, v: al => { const d = al.pruebas.find(x => x.c.id === t.id)?.r.detalle?.find(x => x.id === id); return d?.exenta ? "EX" : d?.resultado ?? null; } });
      cols.push({ cab: `${t.nombre} · ${PRUEBA[id]?.corto || id} nota`, v: al => { const d = al.pruebas.find(x => x.c.id === t.id)?.r.detalle?.find(x => x.id === id); return d?.exenta ? null : num2(d?.nota); } });
    }
    cols.push({ cab: `${t.nombre} · nota`, v: al => num2(al.pruebas.find(x => x.c.id === t.id)?.r.nota) });
  }
  if (datos.observaciones) cols.push({ cab: "Observaciones", v: al => al.a.observaciones || "" });
  cab.push(...cols.map(c => c.cab));
  const filas = m.alumnos.map(al => [al.num, al.a.nombre, ...cols.map(c => c.v(al))]);
  return [cab, ...filas];
}

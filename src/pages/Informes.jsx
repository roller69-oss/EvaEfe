import { useEffect, useMemo, useState } from "react";
import { supabase, q, mensajeError } from "../lib/supabase.js";
import { cargarDatosGrupo } from "../lib/useGrupo.js";
import { fmt, configTest } from "../lib/calc.js";
import { PRUEBA } from "../lib/baremos.js";
import {
  PERIODOS, nombrePeriodo, nombrePeriodoLargo, calificacion, modeloGrupo, notaPeriodo,
  estadisticas, sumarEstadisticas, filasExcel, BANDAS, columnasMedias, nPct,
} from "../lib/informes.js";
import { Aviso, Cargando } from "../components/ui.jsx";

const CENTRO = "IES El Espinillo";
const TIPOS = [
  ["listado", "Listado de notas por grupo"],
  ["alumno", "Informe individual por alumno"],
  ["estadistico", "Resumen estadístico"],
];
const DATOS = [
  ["notas", "Notas de evaluación y final"],
  ["real", "Nota real con decimales (además de la de boletín)"],
  ["contenidos", "Nota de cada contenido"],
  ["criterios", "Criterios de evaluación"],
  ["competencias", "Competencias específicas"],
  ["tests", "Test físicos (cada prueba)"],
  ["observaciones", "Observaciones del alumno"],
];
const DATOS_DEFECTO = { notas: true, real: true, contenidos: false, criterios: false, competencias: false, tests: false, observaciones: false };

function leer(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } }
function escribir(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* nada */ } }
const hoy = () => new Date().toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
const cursoEscolar = () => { const d = new Date(), y = d.getFullYear(); return d.getMonth() >= 8 ? `${y}-${String(y + 1).slice(2)}` : `${y - 1}-${String(y).slice(2)}`; };
const cursoEscolarLargo = () => { const [a, b] = cursoEscolar().split("-"); return `${a}/20${b}`; };
const nombreArchivo = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");

export default function Informes() {
  const [cursos, setCursos] = useState(null);
  const [error, setError] = useState("");
  const [sel, setSel] = useState(() => leer("evaefe-inf-grupos", []));
  const [tipo, setTipo] = useState(() => leer("evaefe-inf-tipo", "listado"));
  const [periodos, setPeriodos] = useState(() => leer("evaefe-inf-periodos", PERIODOS));
  const [datos, setDatos] = useState(() => ({ ...DATOS_DEFECTO, ...leer("evaefe-inf-datos", {}) }));
  const [profesor, setProfesor] = useState(() => leer("evaefe-inf-profesor", ""));
  const [notasCurso, setNotasCurso] = useState(() => leer("evaefe-inf-notas-curso", {}));
  const [cache, setCache] = useState({});
  const [cargando, setCargando] = useState(false);

  useEffect(() => { escribir("evaefe-inf-grupos", sel); }, [sel]);
  useEffect(() => { escribir("evaefe-inf-tipo", tipo); }, [tipo]);
  useEffect(() => { escribir("evaefe-inf-periodos", periodos); }, [periodos]);
  useEffect(() => { escribir("evaefe-inf-datos", datos); }, [datos]);
  useEffect(() => { escribir("evaefe-inf-profesor", profesor); }, [profesor]);
  useEffect(() => { escribir("evaefe-inf-notas-curso", notasCurso); }, [notasCurso]);

  // Cursos y grupos
  useEffect(() => {
    (async () => {
      try {
        const [cs, gs] = await Promise.all([
          q(supabase.from("cursos").select("*").order("orden").order("created_at")),
          q(supabase.from("grupos").select("*").order("orden").order("created_at")),
        ]);
        const lista = cs.map(c => ({ ...c, grupos: gs.filter(g => g.curso_id === c.id) }));
        setCursos(lista);
        const validos = new Set(gs.map(g => g.id));
        setSel(s => s.filter(id => validos.has(id)));
      } catch (e) { setError(mensajeError(e)); }
    })();
  }, []);

  // Datos de los grupos elegidos (se guardan para no volver a pedirlos)
  useEffect(() => {
    const faltan = sel.filter(id => !cache[id]);
    if (!faltan.length) return;
    let vivo = true;
    setCargando(true);
    Promise.all(faltan.map(id => cargarDatosGrupo(id).then(d => [id, d])))
      .then(pares => { if (vivo) setCache(c => ({ ...c, ...Object.fromEntries(pares) })); })
      .catch(e => vivo && setError(mensajeError(e)))
      .finally(() => vivo && setCargando(false));
    return () => { vivo = false; };
  }, [sel, cache]);

  const orden = useMemo(() => (cursos || []).flatMap(c => c.grupos.map(g => g.id)), [cursos]);
  const pers = PERIODOS.filter(p => periodos.includes(p));
  const periodoCrit = pers.includes("final") ? "final" : pers[pers.length - 1] || "final";
  const modelos = useMemo(
    () => orden.filter(id => sel.includes(id) && cache[id]).map(id => modeloGrupo(cache[id], pers, periodoCrit)),
    [orden, sel, cache, pers.join(","), periodoCrit], // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (!cursos) return <><Aviso error={error} /><Cargando /></>;

  const alternarGrupo = id => setSel(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  const alternarCurso = c => {
    const ids = c.grupos.map(g => g.id), todos = ids.every(id => sel.includes(id));
    setSel(s => (todos ? s.filter(id => !ids.includes(id)) : [...new Set([...s, ...ids])]));
  };
  const alternarPeriodo = p => setPeriodos(ps => (ps.includes(p) ? ps.filter(x => x !== p) : [...ps, p]));
  const titulo = { listado: "Informe de notas", alumno: "Informe de evaluación", estadistico: "Análisis de resultados" }[tipo];
  const listo = modelos.length > 0 && pers.length > 0;
  const nAlumnos = modelos.reduce((a, m) => a + m.alumnos.length, 0);

  function descargarExcel() {
    import("xlsx").then(XLSX => {
      const wb = XLSX.utils.book_new();
      const usados = new Set();
      const nombreHoja = base => { let n = base.replace(/[\\/?*[\]:]/g, "").slice(0, 31) || "Hoja", i = 2; while (usados.has(n)) n = `${base.slice(0, 28)} ${i++}`; usados.add(n); return n; };
      const cabecera = sub => [[`${CENTRO} · Educación Física`], [`${titulo} · ${sub}`], [`Curso ${cursoEscolar()} · ${hoy()}${profesor ? " · " + profesor : ""}`], []];
      // Resumen
      const r2 = v => (v == null ? null : Math.round(v * 100) / 100);
      const res = [["Curso", "Grupo", "Periodo", "Alumnos", "Evaluados", "Nota media (real)", "Media boletín", "Aprobados", "Suspensos", "% aprobados", ...BANDAS.map(b => `${b.nombre} (${b.rango})`)]];
      for (const p of pers) for (const m of modelos) {
        const s = estadisticas(m, p);
        res.push([m.curso.nombre, m.grupo.nombre, nombrePeriodo(p), s.total, s.evaluados, r2(s.mediaReal), r2(s.media), s.aprobados, s.suspensos, s.pct == null ? null : Math.round(s.pct * 10) / 10, ...BANDAS.map(b => s.bandas[b.k])]);
      }
      const hr = XLSX.utils.aoa_to_sheet([...cabecera("Resumen"), ...res]);
      hr["!cols"] = res[0].map((h, i) => ({ wch: i < 2 ? 18 : 11 }));
      XLSX.utils.book_append_sheet(wb, hr, nombreHoja("Resumen"));
      if (tipo === "estadistico") {
        const an = hojaAnalisis(modelos, pers, notasCurso);
        const ha = XLSX.utils.aoa_to_sheet([...cabecera("Análisis por evaluación"), ...an]);
        ha["!cols"] = [{ wch: 22 }, ...Array.from({ length: 16 }, () => ({ wch: 13 }))];
        XLSX.utils.book_append_sheet(wb, ha, nombreHoja("Análisis"));
      }
      if (tipo !== "estadistico") {
        for (const m of modelos) {
          const filas = filasExcel(m, datos);
          const h = XLSX.utils.aoa_to_sheet([...cabecera(`${m.curso.nombre} · ${m.grupo.nombre}`), ...filas]);
          h["!cols"] = filas[0].map((c, i) => ({ wch: i === 0 ? 4 : i === 1 ? 34 : c === "Observaciones" ? 50 : Math.min(Math.max(String(c).length, 9), 26) }));
          XLSX.utils.book_append_sheet(wb, h, nombreHoja(m.grupo.nombre));
        }
      }
      XLSX.writeFile(wb, `${nombreArchivo(titulo)}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    }).catch(e => setError(mensajeError(e)));
  }

  return (
    <div className="informes">
      <div className="bloque no-imprimir">
        <h2 style={{ margin: 0 }}>Informes</h2>
        <Aviso error={error} />

        <div className="inf-opciones">
          <section className="panel">
            <h3>Grupos</h3>
            {cursos.map(c => (
              <div key={c.id} className="inf-curso">
                <label className="check"><input type="checkbox" checked={c.grupos.length > 0 && c.grupos.every(g => sel.includes(g.id))} onChange={() => alternarCurso(c)} /> <b>{c.nombre}</b></label>
                <div className="inf-grupos">
                  {c.grupos.map(g => (
                    <label key={g.id} className="check pequeno"><input type="checkbox" checked={sel.includes(g.id)} onChange={() => alternarGrupo(g.id)} /> {g.nombre}</label>
                  ))}
                  {!c.grupos.length && <span className="muted small">Sin grupos</span>}
                </div>
              </div>
            ))}
          </section>

          <section className="panel">
            <h3>Tipo de informe</h3>
            <div className="inf-radios" role="radiogroup" aria-label="Tipo de informe">
              {TIPOS.map(([k, l]) => (
                <label key={k} className="check"><input type="radio" name="tipo" checked={tipo === k} onChange={() => setTipo(k)} /> {l}</label>
              ))}
            </div>
            <h3>Evaluaciones</h3>
            <div className="seg" role="group" aria-label="Evaluaciones">
              {PERIODOS.map(p => <button key={p} type="button" aria-pressed={periodos.includes(p)} onClick={() => alternarPeriodo(p)}>{nombrePeriodo(p)}</button>)}
            </div>
            <label className="f">Profesor/a (sale en el informe)
              <input className="in" value={profesor} onChange={e => setProfesor(e.target.value)} placeholder="Nombre y apellidos" />
            </label>
          </section>

          {tipo === "estadistico" && (
            <section className="panel">
              <h3>Notas por curso</h3>
              <p className="pista" style={{ margin: 0 }}>Opcional: un comentario que sale debajo de cada curso (por ejemplo, por qué hay muchos suspensos).</p>
              {cursos.filter(c => c.grupos.some(g => sel.includes(g.id))).flatMap(c => pers.map(p => (
                <label key={c.id + p} className="f">{c.nombre} · {nombrePeriodo(p)}
                  <textarea className="in" rows={2} value={notasCurso[`${c.id}-${p}`] || ""} onChange={e => setNotasCurso(x => ({ ...x, [`${c.id}-${p}`]: e.target.value }))} />
                </label>
              )))}
            </section>
          )}

          {tipo !== "estadistico" && (
            <section className="panel">
              <h3>Qué sale</h3>
              {DATOS.map(([k, l]) => (
                <label key={k} className={`check pequeno ${k === "real" && !datos.notas ? "muted" : ""}`}>
                  <input type="checkbox" checked={datos[k]} disabled={k === "real" && !datos.notas} onChange={e => setDatos(x => ({ ...x, [k]: e.target.checked }))} /> {l}
                </label>
              ))}
              {(datos.criterios || datos.competencias) && <p className="pista" style={{ margin: 0 }}>Criterios y competencias: {periodoCrit === "final" ? "de todo el curso" : `de la ${nombrePeriodoLargo(periodoCrit)}`}.</p>}
            </section>
          )}
        </div>

        <div className="panel inf-acciones">
          <span className="small">{cargando ? "Cargando notas…" : listo ? <><b>{modelos.length}</b> grupo(s) · <b>{nAlumnos}</b> alumnos</> : "Elige al menos un grupo y una evaluación."}</span>
          <span className="espacio" />
          <button className="btn" disabled={!listo} onClick={descargarExcel}>Descargar Excel</button>
          <button className="btn primario" disabled={!listo} onClick={() => window.print()}>Descargar PDF</button>
        </div>
        <p className="pista" style={{ margin: 0 }}>PDF: en el cuadro de impresión elige «Guardar como PDF» y activa «Gráficos de fondo». Si la impresora imprime a doble cara, pon «Una cara». Debajo tienes la vista previa.</p>
      </div>

      {listo && (
        <div className="inf-hojas">
          {tipo === "listado" && modelos.map(m => <Listado key={m.grupo.id} m={m} datos={datos} titulo={titulo} profesor={profesor} />)}
          {tipo === "alumno" && modelos.flatMap(m => m.alumnos.map(al => <Individual key={al.a.id} m={m} al={al} datos={datos} titulo={titulo} profesor={profesor} />))}
          {tipo === "estadistico" && <Estadistico modelos={modelos} pers={pers} titulo={titulo} profesor={profesor} notasCurso={notasCurso} />}
        </div>
      )}
    </div>
  );
}

function Cabecera({ titulo, badge, meta }) {
  return (
    <header className="inf-cab">
      <div>
        <span className="inf-centro">{CENTRO} · Educación Física</span>
        <h1>{titulo}</h1>
      </div>
      {badge && <span className="inf-badge">{badge}</span>}
      {meta && <div className="inf-meta">{meta.filter(Boolean).map((x, i) => <span key={i}>{x}</span>)}</div>}
    </header>
  );
}

const claseNota = n => (n == null ? "" : n < 5 ? "susp" : "");

/* ---------- Listado por grupo ---------- */
function Listado({ m, datos, titulo, profesor }) {
  const cols = 2 + m.periodos.reduce((a, p) => a + (datos.contenidos && p !== "final" ? m.contPorEval[p].length : 0) + (datos.notas ? 1 : 0), 0) + (datos.observaciones ? 2 : 0);
  const apaisada = cols > 9;
  const crit = m.criterios.filter(c => m.evaluados.has(c.id));
  const pie = p => estadisticas(m, p);
  return (
    <section className={`inf-hoja ${apaisada ? "apaisada" : ""}`}>
      <Cabecera titulo={titulo} badge={`${m.curso.nombre} · ${m.grupo.nombre}`}
        meta={[`Curso ${cursoEscolar()}`, m.periodos.map(nombrePeriodo).join(", "), `${m.alumnos.length} alumnos`, profesor && `Profesor/a: ${profesor}`, hoy()]} />
      <table className="inf-tabla">
        <thead>
          <tr>
            <th rowSpan={2} className="n">Nº</th>
            <th rowSpan={2} className="izq">Alumno</th>
            {m.periodos.map(p => {
              const span = (datos.contenidos && p !== "final" ? m.contPorEval[p].length : 0) + (datos.notas ? 1 : 0);
              return span ? <th key={p} colSpan={span} className={`per ${p === "final" ? "fin" : ""}`}>{nombrePeriodoLargo(p)}</th> : null;
            })}
            {datos.observaciones && <th rowSpan={2} className="izq obs">Observaciones</th>}
          </tr>
          <tr>
            {m.periodos.flatMap(p => [
              ...(datos.contenidos && p !== "final" ? m.contPorEval[p].map(c => <th key={c.id} className="cont" title={c.nombre}><span>{c.nombre}</span><small>{fmt(Number(c.peso), 0)} %</small></th>) : []),
              ...(datos.notas ? [<th key={p + "n"} className="nota">Nota</th>] : []),
            ])}
          </tr>
        </thead>
        <tbody>
          {m.alumnos.map(al => al.exenta ? (
            <tr key={al.a.id}>
              <td className="n">{al.num}</td>
              <td className="izq nombre">{al.a.nombre}</td>
              <td colSpan={m.periodos.reduce((a, p) => a + (datos.contenidos && p !== "final" ? m.contPorEval[p].length : 0) + (datos.notas ? 1 : 0), 0)} className="exenta">Exenta de la asignatura</td>
              {datos.observaciones && <td className="izq obs">{al.a.observaciones}</td>}
            </tr>
          ) : (
            <tr key={al.a.id}>
              <td className="n">{al.num}</td>
              <td className="izq nombre">{al.a.nombre}</td>
              {m.periodos.flatMap(p => [
                ...(datos.contenidos && p !== "final" ? al.contenidos[p].map(x => <td key={x.c.id} className={claseNota(x.r.nota)}>{x.texto}</td>) : []),
                ...(datos.notas ? [<td key={p + "n"} className={`nota ${claseNota(notaPeriodo(al, p).boletin)}`}>
                  <b>{notaPeriodo(al, p).boletin ?? "—"}</b>{notaPeriodo(al, p).ajustada && <sup>✎</sup>}
                  {datos.real && notaPeriodo(al, p).real != null && <small>{fmt(notaPeriodo(al, p).real)}</small>}
                </td>] : []),
              ])}
              {datos.observaciones && <td className="izq obs">{al.a.observaciones}</td>}
            </tr>
          ))}
        </tbody>
        {datos.notas && (
          <tfoot>
            <tr>
              <td colSpan={2} className="izq">Media del grupo · aprobados</td>
              {m.periodos.flatMap(p => [
                ...(datos.contenidos && p !== "final" ? m.contPorEval[p].map(c => <td key={c.id} />) : []),
                <td key={p + "n"} className="nota"><b>{fmt(pie(p).media)}</b><small>{pie(p).aprobados}/{pie(p).evaluados}</small></td>,
              ])}
              {datos.observaciones && <td />}
            </tr>
          </tfoot>
        )}
      </table>

      {(datos.criterios || datos.competencias) && (crit.length > 0 || m.competencias.length > 0) && (
        <>
          <h2 className="inf-h2">{datos.criterios ? "Criterios de evaluación" : "Competencias específicas"} <small>{m.periodoCriterios === "final" ? "todo el curso" : nombrePeriodoLargo(m.periodoCriterios)}</small></h2>
          <table className="inf-tabla compacta">
            <thead>
              <tr>
                <th className="n">Nº</th><th className="izq">Alumno</th>
                {m.bloques.flatMap(({ ce, crs }) => [
                  ...(datos.criterios ? crs.filter(c => m.evaluados.has(c.id)).map(c => <th key={c.id}>{c.codigo}</th>) : []),
                  ...(datos.competencias ? [<th key={ce.id} className="ce">{ce.codigo}</th>] : []),
                ])}
              </tr>
            </thead>
            <tbody>
              {m.alumnos.map(al => (
                <tr key={al.a.id}>
                  <td className="n">{al.num}</td><td className="izq nombre">{al.a.nombre}</td>
                  {m.bloques.flatMap(({ ce, crs }) => [
                    ...(datos.criterios ? crs.filter(c => m.evaluados.has(c.id)).map(c => <td key={c.id} className={claseNota(al.ncr[c.id])}>{fmt(al.ncr[c.id])}</td>) : []),
                    ...(datos.competencias ? [<td key={ce.id} className={`ce ${claseNota(al.nce[ce.id])}`}><b>{fmt(al.nce[ce.id])}</b></td>] : []),
                  ])}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {datos.tests && m.tests.map(t => {
        const ps = configTest(t).pruebas;
        return (
          <div key={t.id}>
            <h2 className="inf-h2">{t.nombre} <small>{nombrePeriodoLargo(String(t.evaluacion))} · resultado y nota</small></h2>
            <table className="inf-tabla compacta">
              <thead><tr><th className="n">Nº</th><th className="izq">Alumno</th>{ps.map(id => <th key={id}>{PRUEBA[id]?.corto}</th>)}<th className="ce">Test</th></tr></thead>
              <tbody>
                {m.alumnos.map(al => {
                  const r = al.pruebas.find(x => x.c.id === t.id)?.r;
                  return (
                    <tr key={al.a.id}>
                      <td className="n">{al.num}</td><td className="izq nombre">{al.a.nombre}</td>
                      {ps.map(id => { const d = r?.detalle?.find(x => x.id === id); return <td key={id} className={claseNota(d?.nota)}>{d?.exenta ? "EX" : d?.nota == null ? "—" : <>{fmt(d.nota)}{d.resultado != null && <small>{String(d.resultado).replace(".", ",")}</small>}</>}</td>; })}
                      <td className={`ce ${claseNota(r?.nota)}`}><b>{fmt(r?.nota)}</b></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}
      <p className="inf-leyenda">Nota de boletín redondeada{datos.real ? "; debajo, la nota real con decimales" : ""}. ✎ = ajustada a mano · E = exento · NP = no presentado · T = trabajo compensatorio · 0* = no realizado · EX = exento de esa prueba.</p>
    </section>
  );
}

/* ---------- Informe individual ---------- */
function Individual({ m, al, datos, titulo, profesor }) {
  const crit = m.criterios.filter(c => m.evaluados.has(c.id));
  return (
    <section className="inf-hoja">
      <Cabecera titulo={titulo} badge={m.curso.nombre} />
      <div className="inf-alumno">
        <div><span>Alumno/a</span><b>{al.a.nombre}</b></div>
        <div><span>Grupo</span><b>{m.grupo.nombre}</b></div>
        <div><span>Curso escolar</span><b>{cursoEscolar()}</b></div>
      </div>

      {al.exenta && <p className="inf-nota"><b>Exenta de la asignatura</b> durante todo el curso: no tiene calificación.</p>}
      {datos.notas && !al.exenta && (
        <div className="inf-tarjetas">
          {m.periodos.map(p => {
            const n = notaPeriodo(al, p);
            return (
              <div key={p} className={`inf-tarjeta ${p === "final" ? "fin" : ""} ${claseNota(n.boletin)}`}>
                <span className="per">{nombrePeriodoLargo(p)}</span>
                <b className="big">{n.boletin ?? "—"}</b>
                <span className="cal">{calificacion(n.boletin)}</span>
                {datos.real && n.real != null && <span className="real">Nota real {fmt(n.real)}{n.ajustada ? " · ajustada" : ""}</span>}
              </div>
            );
          })}
        </div>
      )}

      {datos.contenidos && (() => {
        const evs = m.periodos.filter(p => p !== "final" && m.contPorEval[p].length);
        if (!evs.length) return null;
        const nombres = [...new Set(evs.flatMap(p => m.contPorEval[p].map(c => c.nombre)))];
        return (
          <div>
            <h2 className="inf-h2">Contenidos <small>nota y peso en cada evaluación</small></h2>
            <table className="inf-tabla lista">
              <thead><tr><th className="izq">Contenido</th>{evs.map(p => <th key={p}>{nombrePeriodo(p)}</th>)}</tr></thead>
              <tbody>
                {nombres.map(nombre => (
                  <tr key={nombre}>
                    <td className="izq">{nombre}</td>
                    {evs.map(p => {
                      const x = al.contenidos[p].find(y => y.c.nombre === nombre);
                      return <td key={p} className={`nota ${x ? claseNota(x.r.nota) : ""}`}>{x ? <><b>{x.texto || "—"}</b><small>{fmt(Number(x.c.peso), 0)} %</small></> : ""}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })()}

      {(datos.criterios || datos.competencias) && m.bloques.length > 0 && (
        <div>
          <h2 className="inf-h2">{datos.criterios ? "Criterios de evaluación" : "Competencias específicas"} <small>{m.periodoCriterios === "final" ? "todo el curso" : nombrePeriodoLargo(m.periodoCriterios)}</small></h2>
          <table className="inf-tabla lista">
            <tbody>
              {m.bloques.map(({ ce, crs }) => {
                const filas = datos.criterios ? crs.filter(c => crit.includes(c)) : [];
                if (!filas.length && (!datos.competencias || al.nce[ce.id] == null)) return null;
                return [
                  datos.competencias || filas.length ? (
                    <tr key={ce.id} className="ce-fila">
                      <td className="izq"><b>{ce.codigo}</b> <span className="desc">{ce.descripcion}</span></td>
                      <td className="barra-celda">{datos.competencias && <Barra n={al.nce[ce.id]} />}</td>
                      <td className={`nota ${claseNota(al.nce[ce.id])}`}>{datos.competencias && <b>{fmt(al.nce[ce.id]) || "—"}</b>}</td>
                    </tr>
                  ) : null,
                  ...filas.map(c => (
                    <tr key={c.id}>
                      <td className="izq crit"><b>{c.codigo}</b> <span className="desc">{c.descripcion}</span></td>
                      <td className="barra-celda"><Barra n={al.ncr[c.id]} /></td>
                      <td className={`nota ${claseNota(al.ncr[c.id])}`}>{fmt(al.ncr[c.id]) || "—"}</td>
                    </tr>
                  )),
                ];
              })}
            </tbody>
          </table>
        </div>
      )}

      {datos.tests && al.pruebas.length > 0 && (
        <div className="inf-tests">
          {al.pruebas.map(({ c, r, k }) => (
            <div key={c.id}>
              <h2 className="inf-h2">{c.nombre} <small>{nombrePeriodoLargo(String(c.evaluacion))}</small></h2>
              {k?.estado === "exento" ? <p className="small">Exento.</p> : (
                <table className="inf-tabla lista">
                  <thead><tr><th className="izq">Prueba</th><th>Resultado</th><th>Nota</th></tr></thead>
                  <tbody>
                    {(r.detalle || []).map(d => (
                      <tr key={d.id}><td className="izq">{PRUEBA[d.id]?.nombre}</td><td>{d.exenta ? "Exento" : d.resultado == null ? "—" : String(d.resultado).replace(".", ",")}</td><td className={`nota ${claseNota(d.nota)}`}>{d.exenta ? "" : fmt(d.nota) || "—"}</td></tr>
                    ))}
                    <tr className="ce-fila"><td className="izq"><b>Nota del test</b></td><td /><td className={`nota ${claseNota(r.nota)}`}><b>{fmt(r.nota) || "—"}</b></td></tr>
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>
      )}

      {datos.observaciones && (
        <div className="inf-obs"><span>Observaciones</span><p>{al.a.observaciones || " "}</p></div>
      )}

      <footer className="inf-firma">
        <span>{hoy()}</span>
        <span className="linea">{profesor ? `Profesor/a: ${profesor}` : "Firma del profesor/a"}</span>
      </footer>
    </section>
  );
}

const Barra = ({ n }) => (n == null ? null : <span className="inf-barra"><i className={n < 5 ? "susp" : ""} style={{ width: `${Math.max(0, Math.min(10, n)) * 10}%` }} /></span>);

/* ---------- Estadístico (formato de análisis de resultados de los centros) ---------- */
function porCurso(modelos) {
  const cursos = [];
  for (const m of modelos) {
    let c = cursos.find(x => x.curso.id === m.curso.id);
    if (!c) cursos.push((c = { curso: m.curso, ms: [] }));
    c.ms.push(m);
  }
  return cursos;
}

function Estadistico({ modelos, pers, titulo, profesor, notasCurso }) {
  const cursos = porCurso(modelos);
  const ancho = cursos.some(c => c.ms.length > 5);
  return pers.map((p, ip) => {
    const global = sumarEstadisticas(modelos.map(m => estadisticas(m, p)));
    return (
      <section key={p} className={`inf-hoja ${ancho ? "apaisada" : ""}`}>
        <Cabecera titulo={`${titulo} · ${nombrePeriodoLargo(p)}`} badge={`Curso ${cursoEscolarLargo()}`}
          meta={[cursos.map(c => c.curso.nombre).join(" · "), `${modelos.length} grupos`, profesor && `Profesor/a: ${profesor}`, hoy()]} />
        <div className="inf-kpis">
          <div><span>Alumnos evaluados</span><b>{global.evaluados}</b><small>de {global.total}</small></div>
          <div><span>Nota media</span><b>{fmt(global.mediaReal)}</b><small>boletín {fmt(global.media)}</small></div>
          <div><span>Aprobados</span><b>{global.pct == null ? "—" : `${fmt(global.pct, 1).replace(/,0$/, "")} %`}</b><small>{global.aprobados} alumnos</small></div>
          <div><span>Suspensos</span><b className={global.suspensos ? "susp" : ""}>{global.suspensos}</b><small>{global.evaluados ? `${fmt(global.suspensos / global.evaluados * 100, 1).replace(/,0$/, "")} %` : ""}</small></div>
        </div>

        <h2 className="inf-h2">Resultados académicos generales <small>alumnos aprobados y suspensos</small></h2>
        <table className="inf-tabla estad">
          <thead><tr><th className="izq">Grupo</th><th>Nº alumnos evaluados</th><th>Aprobados</th><th>Suspensos</th><th>Nota media</th></tr></thead>
          <tbody>
            {cursos.flatMap(({ curso, ms }) => {
              const filas = ms.map(m => ({ m, s: estadisticas(m, p) }));
              const t = sumarEstadisticas(filas.map(f => f.s));
              return [
                <tr key={curso.id} className="curso-fila"><td colSpan={5} className="izq">{curso.nombre}</td></tr>,
                ...filas.map(({ m, s }) => (
                  <tr key={m.grupo.id}><td className="izq"><b>{m.grupo.nombre}</b></td><td>{s.evaluados}</td><td>{nPct(s.aprobados, s.evaluados)}</td><td className={s.suspensos ? "susp" : ""}>{nPct(s.suspensos, s.evaluados)}</td><td>{fmt(s.mediaReal)}</td></tr>
                )),
                ...(ms.length > 1 ? [<tr key={curso.id + "t"} className="total"><td className="izq">Total {curso.nombre}</td><td>{t.evaluados}</td><td>{nPct(t.aprobados, t.evaluados)}</td><td>{nPct(t.suspensos, t.evaluados)}</td><td>{fmt(t.mediaReal)}</td></tr>] : []),
              ];
            })}
          </tbody>
        </table>

        <h2 className="inf-h2">Notas comparativas por cursos</h2>
        {cursos.map(({ curso, ms }) => {
          const cols = columnasMedias(ms[0], p);
          const nota = notasCurso[`${curso.id}-${p}`];
          const tot = sumarEstadisticas(ms.map(m => estadisticas(m, p)));
          return (
            <div key={curso.id} className="inf-bloque-curso">
              <h3 className="inf-h3">{curso.nombre}</h3>
              <p className="inf-sub">Notas medias</p>
              <table className="inf-tabla estad">
                <thead>
                  <tr>
                    <th className="izq">Grupo</th>
                    {cols.map(c => <th key={c.id}>{c.nombre}{c.peso != null && <small>{fmt(c.peso, 0)} %</small>}</th>)}
                    <th className="ce">Nota final{p !== "final" && <small>trimestre</small>}</th>
                  </tr>
                </thead>
                <tbody>
                  {ms.map(m => {
                    const st = estadisticas(m, p);
                    return (
                      <tr key={m.grupo.id}>
                        <td className="izq"><b>{m.grupo.nombre}</b></td>
                        {cols.map(c => { const v = c.valor(m); return <td key={c.id} className={v.media != null && v.media < 5 ? "susp" : ""}>{fmt(v.media)}{v.aporta != null && <small>aporta {fmt(v.aporta)}</small>}</td>; })}
                        <td className={`ce ${st.mediaReal != null && st.mediaReal < 5 ? "susp" : ""}`}><b>{fmt(st.mediaReal)}</b></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <p className="inf-sub">Calificaciones agrupadas por notas</p>
              <table className="inf-tabla estad bandas">
                <thead>
                  <tr><th className="izq" rowSpan={2}>Calificación</th>{ms.map(m => <th key={m.grupo.id} colSpan={2}>{m.grupo.nombre}</th>)}{ms.length > 1 && <th colSpan={2} className="ce">Total</th>}</tr>
                  <tr>{ms.flatMap(m => [<th key={m.grupo.id + "n"}>Nº</th>, <th key={m.grupo.id + "p"}>%</th>])}{ms.length > 1 && [<th key="tn" className="ce">Nº</th>, <th key="tp" className="ce">%</th>]}</tr>
                </thead>
                <tbody>
                  {BANDAS.map(b => (
                    <tr key={b.k}>
                      <td className="izq"><b>{b.nombre}</b> <small className="en-linea">({b.rango})</small></td>
                      {ms.flatMap(m => { const st = estadisticas(m, p), n = st.bandas[b.k]; return [<td key={m.grupo.id + "n"}>{n}</td>, <td key={m.grupo.id + "p"} className="pct-celda">{st.evaluados ? `${fmt(n / st.evaluados * 100, 1).replace(/,0$/, "")} %` : "—"}</td>]; })}
                      {ms.length > 1 && [<td key="tn" className="ce">{tot.bandas[b.k]}</td>, <td key="tp" className="ce">{tot.evaluados ? `${fmt(tot.bandas[b.k] / tot.evaluados * 100, 1).replace(/,0$/, "")} %` : "—"}</td>]}
                    </tr>
                  ))}
                </tbody>
              </table>
              {nota && <p className="inf-nota"><b>Nota:</b> {nota}</p>}
            </div>
          );
        })}
        <p className="inf-leyenda">Aprobados, suspensos y tramos sobre la nota de boletín. Notas medias sobre la nota real con decimales{p !== "final" ? "; «aporta» = media del contenido × su peso" : ""}. Solo cuentan los alumnos con nota.{ip === 0 ? "" : ""}</p>
      </section>
    );
  });
}

/** Hoja «Análisis» del Excel con el mismo orden que el informe. */
function hojaAnalisis(modelos, pers, notasCurso) {
  const cursos = porCurso(modelos);
  const r2 = v => (v == null ? null : Math.round(v * 100) / 100);
  const pc = (n, t) => (t ? Math.round(n / t * 1000) / 10 : null);
  const filas = [];
  for (const p of pers) {
    filas.push([`ANÁLISIS DE RESULTADOS · ${nombrePeriodoLargo(p).toUpperCase()}`], []);
    filas.push(["RESULTADOS ACADÉMICOS GENERALES"], ["Grupo", "Nº alumnos evaluados", "Aprobados", "% aprobados", "Suspensos", "% suspensos", "Nota media"]);
    for (const { curso, ms } of cursos) {
      filas.push([curso.nombre]);
      for (const m of ms) { const s = estadisticas(m, p); filas.push([m.grupo.nombre, s.evaluados, s.aprobados, pc(s.aprobados, s.evaluados), s.suspensos, pc(s.suspensos, s.evaluados), r2(s.mediaReal)]); }
    }
    filas.push([], ["NOTAS COMPARATIVAS POR CURSOS"]);
    for (const { curso, ms } of cursos) {
      const cols = columnasMedias(ms[0], p);
      filas.push([], [curso.nombre], ["Notas medias"]);
      filas.push(["Grupo", ...cols.map(c => (c.peso != null ? `${c.nombre} (${fmt(c.peso, 0)}%)` : c.nombre)), ...(p !== "final" ? cols.map(c => `Aporta ${c.nombre}`) : []), "Nota final"]);
      for (const m of ms) {
        const vs = cols.map(c => c.valor(m));
        filas.push([m.grupo.nombre, ...vs.map(v => r2(v.media)), ...(p !== "final" ? vs.map(v => r2(v.aporta)) : []), r2(estadisticas(m, p).mediaReal)]);
      }
      filas.push(["Calificaciones agrupadas por notas"]);
      filas.push(["Calificación", ...ms.flatMap(m => [`${m.grupo.nombre} Nº`, `${m.grupo.nombre} %`])]);
      for (const b of BANDAS) filas.push([`${b.nombre} (${b.rango})`, ...ms.flatMap(m => { const s = estadisticas(m, p); return [s.bandas[b.k], pc(s.bandas[b.k], s.evaluados)]; })]);
      const nota = notasCurso[`${curso.id}-${p}`];
      if (nota) filas.push([`Nota: ${nota}`]);
    }
    filas.push([], []);
  }
  return filas;
}

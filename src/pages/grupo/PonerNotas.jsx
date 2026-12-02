import { useEffect, useMemo, useState } from "react";
import { notaContenido, detalleRubrica, derechoRepetir, repeticion, asistenciaExamen, fmt } from "../../lib/calc.js";
import { BotonBorrar, CampoEditable, NombreLista, numero } from "../../components/ui.jsx";
import Diario from "./Diario.jsx";
import ImportarNotas from "./ImportarNotas.jsx";
import TestFisicos from "./TestFisicos.jsx";
import { exentoMateria } from "../../lib/notasGrupo.js";
import { useFotos } from "../../lib/fotos.js";
import { Avatar, VisorFoto } from "../../components/Foto.jsx";
import { colorDe, varColor } from "../../lib/colores.js";

const ESTADOS = [["normal", "Normal"], ["compensatorio", "Trabajo"], ["exento", "Exento"], ["np", "NP"]];

function leer(k) { try { return localStorage.getItem(k); } catch { return null; } }
function escribir(k, v) { try { localStorage.setItem(k, v); } catch { /* nada */ } }

export default function PonerNotas({ g }) {
  const { alumnos, contenidos, grupo } = g.d;
  const conContenido = ["1", "2", "3"].filter(e => contenidos.some(c => String(c.evaluacion) === e));
  const [ev, setEv] = useState(() => {
    const guardado = leer("evaefe-ev-" + grupo.curso_id);
    return conContenido.includes(guardado) ? guardado : conContenido[conContenido.length - 1];
  });
  const deEval = contenidos.filter(c => String(c.evaluacion) === ev);
  const [cid, setCid] = useState(() => leer("evaefe-cont-" + grupo.curso_id));
  const cont = deEval.find(c => c.id === cid) || deEval[0];
  useEffect(() => { if (cont) escribir("evaefe-cont-" + grupo.curso_id, cont.id); }, [cont, grupo.curso_id]);

  const [filtro, setFiltro] = useState("todos"); // todos | pendientes | terminados
  const [busqueda, setBusqueda] = useState("");
  const [abierto, setAbierto] = useState(null);
  const [importando, setImportando] = useState(false);
  const cal = g.d.cal;
  // Terminado = marcado a mano como finalizado, o exento (no tiene nada que hacer)
  const terminado = a => { const c = cal[a.id]?.[cont?.id]; return Boolean(c?.extra?.finalizado) || c?.estado === "exento"; };
  const activos = alumnos.filter(a => !exentoMateria(a));
  const fotos = useFotos(alumnos);
  const exentos = alumnos.filter(exentoMateria);
  const progreso = useMemo(() => (cont ? activos.filter(terminado).length : 0), [alumnos, cal, cont]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = sinTildes(busqueda.trim());
  const lista = activos.filter(a => {
    if (filtro === "pendientes" && terminado(a)) return false;
    if (filtro === "terminados" && !terminado(a)) return false;
    if (q && !sinTildes(a.nombre).includes(q) && !sinTildes(ordenLista(a.nombre)).includes(q)) return false;
    return true;
  });
  const finalizar = (a, valor) => {
    const c = cal[a.id]?.[cont.id];
    g.guardarCalif(a.id, cont.id, { extra: { ...(c?.extra || {}), finalizado: valor } });
    if (valor) setAbierto(null);
  };

  return (
    <div className="bloque">
      <div className="selector-notas">
        <div className="seg" role="group" aria-label="Evaluación">
          {["1", "2", "3"].map(e => (
            <button key={e} type="button" aria-pressed={ev === e} disabled={!conContenido.includes(e)}
              onClick={() => { setEv(e); escribir("evaefe-ev-" + grupo.curso_id, e); }}>{e}ª Ev.</button>
          ))}
        </div>
        <div className="elegir-contenido">
          {cont && <span className="muestra" style={{ "--col": varColor(colorDe(cont, contenidos)) }} aria-hidden="true" />}
          <select className="in" value={cont?.id || ""} onChange={e => setCid(e.target.value)} aria-label="Contenido">
            {deEval.map(c => <option key={c.id} value={c.id}>{c.nombre} · {fmt(Number(c.peso), 0)}%</option>)}
          </select>
        </div>
      </div>

      {cont && (
        <div className={`terminar ${cont.terminado ? "hecho" : ""}`}>
          <span>{cont.terminado
            ? (cont.tipo === "test" ? <><b>Terminado</b> en este grupo: las pruebas sin hacer (y no exentas) cuentan 0.</> : <><b>Terminado</b> en este grupo: quien no tenga nota cuenta 0.</>)
            : (cont.tipo === "test" ? <><b>En curso:</b> las pruebas sin hacer aún no cuentan en la media.</> : <><b>En curso:</b> quien aún no tiene nota no cuenta en la media.</>)}</span>
          <span className="espacio" />
          <button type="button" className={`btn sm ${cont.terminado ? "fantasma" : "primario"}`} onClick={() => g.alternarTerminado(cont.id)}>
            {cont.terminado ? "Reabrir" : "Dar por terminado"}
          </button>
        </div>
      )}

      {cont && cont.tipo !== "diario" && cont.tipo !== "test" && <PasarLista key={"pl" + cont.id} g={g} cont={cont} />}

      {cont?.tipo === "nota" && (importando
        ? <ImportarNotas key={"imp" + cont.id} g={g} cont={cont} onCerrar={() => setImportando(false)} />
        : <div><button type="button" className="btn sm" onClick={() => setImportando(true)}>Importar notas del aula virtual</button></div>)}

      {cont?.tipo === "diario" && <Diario key={cont.id} g={g} cont={cont} />}

      {cont?.tipo === "test" && <TestFisicos key={cont.id} g={g} cont={cont} />}

      {cont && cont.tipo !== "diario" && cont.tipo !== "test" && (
        <>
          <div className="fila small">
            <span className="muted">{cont.tipo === "nota" ? "Nota directa de 0 a 10" : `Rúbrica de ${cont.items.length} ítems, de 0 a ${fmt(Number(cont.escala_max), 0)}`}</span>
            <span className="espacio" />
            <span><b>{progreso}</b>/{activos.length} terminados</span>
          </div>
          <div className="buscar-filtrar">
            <input type="search" className="in buscador" value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar alumno (nombre o apellido)" aria-label="Buscar alumno" />
            <div className="seg" role="group" aria-label="Mostrar">
              {[["todos", "Todos"], ["pendientes", "Pendientes"], ["terminados", "Terminados"]].map(([k, l]) => (
                <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{l}</button>
              ))}
            </div>
          </div>
          {cont.tipo === "rubrica" && !cont.items.length && (
            <div className="vacio"><p>Esta rúbrica no tiene ítems todavía. Añádelos en el curso para poder puntuar.</p></div>
          )}
          <div className="tarjetas-alumnos">
            {lista.map(a => (
              <TarjetaAlumno key={a.id + cont.id} alumno={a} foto={fotos[a.id]} n={alumnos.indexOf(a) + 1} cont={cont}
                calif={cal[a.id]?.[cont.id]} guardar={cambios => g.guardarCalif(a.id, cont.id, cambios)}
                abierto={abierto === a.id} onAlternar={() => setAbierto(abierto === a.id ? null : a.id)}
                finalizado={Boolean(cal[a.id]?.[cont.id]?.extra?.finalizado)} onFinalizar={v => finalizar(a, v)} />
            ))}
            {!lista.length && <div className="vacio"><p>{q ? `Ningún alumno coincide con “${busqueda.trim()}”.` : filtro === "pendientes" ? `Todos los alumnos están terminados en ${cont.nombre}.` : "Aún no has marcado a ningún alumno como terminado."}</p></div>}
          </div>
          {exentos.length > 0 && <p className="small muted exentos-materia">Exenta de la asignatura (sin nota): {exentos.map(a => a.nombre).join(" · ")}</p>}
        </>
      )}
    </div>
  );
}

const sinTildes = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const ordenLista = nombre => { const i = nombre.lastIndexOf(","); return i < 0 ? nombre : nombre.slice(i + 1).trim() + " " + nombre.slice(0, i).trim(); };

function TarjetaAlumno({ alumno, foto, n, cont, calif, guardar, abierto, onAlternar, finalizado, onFinalizar }) {
  const [grande, setGrande] = useState(false);
  const estado = calif?.estado || "normal";
  const r = notaContenido(cont, calif);
  const max = Math.floor(Number(cont.escala_max) || 5);
  const niveles = Array.from({ length: max + 1 }, (_, i) => i);
  const anot = Array.isArray(cont.anotaciones) ? cont.anotaciones : [];
  const extraIntentos = Array.isArray(calif?.intentos) ? calif.intentos : [];
  const [idx, setIdx] = useState(extraIntentos.length);
  const i = Math.min(idx, extraIntentos.length);
  const intento = i === 0 ? calif : extraIntentos[i - 1];
  const valores = intento?.valores || {};
  const notaActual = intento?.nota ?? null;
  const guardarIntento = cambios => (i === 0
    ? guardar(cambios)
    : guardar({ intentos: extraIntentos.map((x, j) => (j === i - 1 ? { ...x, ...cambios } : x)) }));
  const rep = repeticion(cont);
  const der = derechoRepetir(cont, calif);
  // Repetir solo cuando ya hizo el 1.er intento (o se le dio derecho a mano, p. ej. faltó con justificante)
  const hizoPrimero = r.intentos?.[0] != null;
  const puedeOtro = der.derecho && (hizoPrimero || der.manual) && extraIntentos.length < rep.intentos;
  const [editDerecho, setEditDerecho] = useState(false);
  const anotV = calif?.anotaciones || {};
  const comp = calif?.compensatorio || {};

  const chip = (
    <span className={`nota-chip ${r.nota != null && r.nota < 5 ? "suspenso" : ""}`}>
      {estado === "exento" ? "Exento" : r.nota == null ? "—" : fmt(r.nota)}
      {r.repitio && <sup className="marca rep" title="Ha repetido">R</sup>}
    </span>
  );
  const aeCerrada = asistenciaExamen(cont, calif);

  if (!abierto) {
    // Nota directa: se escribe aquí mismo; la tarjeta solo se abre para algo distinto (trabajo, exento, repetir…)
    const rapida = cont.tipo === "nota" && estado === "normal" && extraIntentos.length === 0;
    return (
      <div className={`tarjeta-plegada estado-${estado} ${finalizado ? "finalizada" : ""}`}>
        <button type="button" className="abrir-tarjeta" onClick={onAlternar} aria-expanded="false" aria-label={`Abrir ${alumno.nombre}`}>
          <span className="num">{n}</span>
          {foto && <Avatar alumno={alumno} url={foto} tam={28} />}
          <span className="nombre"><NombreLista nombre={alumno.nombre} /></span>
          {aeCerrada === "pendiente" && <span className="punto pendiente" title="Vino, pendiente de evaluar" />}
          {aeCerrada === "falta" && <span className="punto falta" title="Faltó al examen" />}
          {!rapida && chip}
        </button>
        {rapida && <NotaRapida valor={calif?.nota ?? null} nombre={alumno.nombre} onGuardar={x => guardar({ nota: x })} />}
        <span className={`check-fin ${finalizado ? "si" : ""}`} aria-label={finalizado ? "Terminado" : "Sin terminar"}>{finalizado ? "✓" : ""}</span>
      </div>
    );
  }

  return (
    <article className={`tarjeta-alumno abierta estado-${estado}`}>
      <header className="cab-abierta" onClick={onAlternar} role="button" tabIndex={0} aria-expanded="true"
        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onAlternar(); } }}>
        <span className="num">{n}</span>
        <span className="nombre"><NombreLista nombre={alumno.nombre} /></span>
        {chip}
        <span className="plegar" aria-hidden="true">▴</span>
      </header>
      {foto && (
        <div className="foto-en-tarjeta">
          <Avatar alumno={alumno} url={foto} tam={64} onClick={() => setGrande(true)} />
          <span className="small muted">Toca la foto para verla en grande</span>
        </div>
      )}
      {grande && <VisorFoto alumno={alumno} url={foto} onCerrar={() => setGrande(false)} />}
      {alumno.observaciones && <p className="obs-alumno">{alumno.observaciones}</p>}
      {(() => {
        const ae = asistenciaExamen(cont, calif);
        const f = calif?.extra?.asistencia?.fecha;
        const fc = f ? ` (${f.split("-").reverse().slice(0, 2).join("/")})` : "";
        if (ae === "pendiente") return <span className="chip asis pendiente">Vino{fc} · pendiente de evaluar</span>;
        if (ae === "falta") return <span className="chip asis falta">Faltó al examen{fc}</span>;
        return null;
      })()}

      <div className="estados" role="group" aria-label="Situación">
        {ESTADOS.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={estado === k} onClick={() => guardar({ estado: k })}>{l}</button>
        ))}
      </div>

      {estado === "normal" && (rep.modo !== "no" || extraIntentos.length > 0) && (
        <div className="intentos">
          {extraIntentos.length > 0 && (
            <div className="intentos-tabs" role="group" aria-label="Intento">
              {[calif, ...extraIntentos].map((_, j) => (
                <button key={j} type="button" aria-pressed={i === j} onClick={() => setIdx(j)}>
                  {j + 1}.º <b>{r.intentos?.[j] == null ? "—" : fmt(r.intentos[j])}</b>{r.elegido === j && <span className="cuenta"> ✓</span>}
                </button>
              ))}
            </div>
          )}
          <div className="fila small">
            {puedeOtro && <button type="button" className="btn sm" onClick={() => { const hoy = new Date().toISOString().slice(0, 10); guardar({ intentos: [...extraIntentos, { valores: {}, nota: null, fecha: hoy }] }); setIdx(extraIntentos.length + 1); }}>Repetir ({extraIntentos.length + 2}.º intento)</button>}
            {!der.derecho && rep.modo !== "no" && <span className="chip sin-derecho">Sin derecho a repetir</span>}
            {der.manual && <span className="muted" title={der.motivo}>{der.derecho ? "Derecho dado a mano" : "Derecho quitado a mano"}{der.motivo ? `: ${der.motivo}` : ""}</span>}
            <span className="espacio" />
            <button type="button" className="btn sm fantasma" onClick={() => setEditDerecho(!editDerecho)}>{der.derecho ? "Quitar derecho" : "Dar derecho"}</button>
          </div>
          {editDerecho && (
            <div className="fila">
              <CampoEditable valor={der.motivo || ""} placeholder="Motivo (p. ej. justificante médico)" autoFocus style={{ flex: "1 1 200px" }}
                onGuardar={m => { guardar({ extra: { ...(calif?.extra || {}), derecho_repetir: { valor: !der.derecho, motivo: m.trim() } } }); setEditDerecho(false); }} />
              {der.manual && <button type="button" className="btn sm fantasma" onClick={() => { guardar({ extra: { ...(calif?.extra || {}), derecho_repetir: null } }); setEditDerecho(false); }}>Volver a la regla</button>}
            </div>
          )}
          {extraIntentos.length > 0 && (
            <div className="fila small">
              <label className="f en-linea">Cuenta
                <select className="in" style={{ width: "auto", minHeight: 34 }} value={calif?.extra?.intento_elegido ?? ""}
                  onChange={e => guardar({ extra: { ...(calif?.extra || {}), intento_elegido: e.target.value === "" ? null : Number(e.target.value) } })}>
                  <option value="">{{ mejor: "La mejor", ultima: "El último", media: "La media" }[rep.cuenta]} (regla)</option>
                  {[calif, ...extraIntentos].map((_, j) => <option key={j} value={j}>{j + 1}.º intento</option>)}
                </select>
              </label>
              <span className="espacio" />
              {i > 0 && <BotonBorrar texto={`Borrar ${i + 1}.º intento`} confirmar="¿Borrar este intento?" onConfirmar={() => {
                const resto = extraIntentos.filter((_, j) => j !== i - 1);
                const ex = { ...(calif?.extra || {}) };
                if (ex.intento_elegido != null && ex.intento_elegido >= i) ex.intento_elegido = null;
                guardar({ intentos: resto, extra: ex }); setIdx(Math.max(0, i - 1));
              }} />}
            </div>
          )}
          {extraIntentos[i - 1]?.fecha && <p className="pista" style={{ margin: 0 }}>{i + 1}.º intento · {extraIntentos[i - 1].fecha.split("-").reverse().join("/")}</p>}
        </div>
      )}

      {estado === "normal" && cont.tipo === "rubrica" && cont.items.map(it => (it.tipo === "suma" || it.tipo === "resta") ? (
        <div className={`item-nota contador ${it.tipo}`} key={it.id}>
          <span className="item-nombre">{it.nombre} <span className="muted">({it.tipo === "suma" ? "+" : "−"}{fmt(Number(it.puntos ?? 0.5), 2)} por vez)</span></span>
          <div className="contador-ctrl">
            <button type="button" aria-label={`Quitar una vez: ${it.nombre}`} disabled={!valores[it.id]}
              onClick={() => { const nv = { ...valores }; const n = (nv[it.id] || 0) - 1; if (n > 0) nv[it.id] = n; else delete nv[it.id]; guardarIntento({ valores: nv }); }}>−</button>
            <span className="veces" aria-live="polite">{valores[it.id] || 0}</span>
            <button type="button" aria-label={`Añadir una vez: ${it.nombre}`}
              onClick={() => guardarIntento({ valores: { ...valores, [it.id]: (valores[it.id] || 0) + 1 } })}>+</button>
            {valores[it.id] > 0 && <span className={`efecto ${it.tipo}`}>{it.tipo === "suma" ? "+" : "−"}{fmt(valores[it.id] * Number(it.puntos ?? 0.5), 2)}</span>}
          </div>
        </div>
      ) : (
        <div className="item-nota" key={it.id}>
          <span className="item-nombre">{it.nombre}</span>
          <div className="niveles" role="group" aria-label={it.nombre}>
            {niveles.map(v => (
              <button key={v} type="button" aria-pressed={valores[it.id] === v}
                onClick={() => {
                  const nv = { ...valores };
                  if (nv[it.id] === v) delete nv[it.id]; else nv[it.id] = v;
                  guardarIntento({ valores: nv });
                }}>{v}</button>
            ))}
          </div>
        </div>
      ))}

      {estado === "normal" && cont.tipo === "rubrica" && (() => {
        const dr = detalleRubrica(cont.items, valores, Number(cont.escala_max ?? 5));
        if (dr.base == null || !dr.ajuste) return null;
        return <p className="pista" style={{ margin: 0 }}>Rúbrica {fmt(dr.base)} {dr.ajuste > 0 ? "+" : "−"} {fmt(Math.abs(dr.ajuste))} = {fmt(dr.sinTope)}{(dr.sinTope > 10 || dr.sinTope < 0) && ` → se queda en ${fmt(dr.nota)}`}</p>;
      })()}

      {estado === "normal" && cont.tipo === "nota" && (
        <label className="f en-linea nota-directa">Nota
          <CampoEditable valor={notaActual == null ? "" : String(notaActual).replace(".", ",")} inputMode="decimal" placeholder="0–10"
            onGuardar={v => { const x = numero(v); if (x == null || (x >= 0 && x <= 10)) guardarIntento({ nota: x }); }} />
        </label>
      )}

      {estado === "compensatorio" && (
        <div className="compensatorio">
          <div className="fila">
            <label className="f" style={{ flex: "0 1 100px" }}>Nota del trabajo
              <CampoEditable valor={comp.nota == null ? "" : String(comp.nota).replace(".", ",")} inputMode="decimal" placeholder="0–10"
                onGuardar={v => { const x = numero(v); if (x == null || (x >= 0 && x <= 10)) guardar({ compensatorio: { ...comp, nota: x } }); }} />
            </label>
            <label className="f" style={{ flex: "0 1 150px" }}>Fecha
              <CampoEditable tipo="date" valor={comp.fecha || ""} onGuardar={v => guardar({ compensatorio: { ...comp, fecha: v } })} />
            </label>
          </div>
          <label className="f">Motivo
            <CampoEditable valor={comp.motivo || ""} placeholder="Lesión de tobillo" onGuardar={v => guardar({ compensatorio: { ...comp, motivo: v.trim() } })} />
          </label>
          <label className="f">Trabajo
            <CampoEditable valor={comp.descripcion || ""} placeholder="Trabajo escrito sobre el reglamento" onGuardar={v => guardar({ compensatorio: { ...comp, descripcion: v.trim() } })} />
          </label>
        </div>
      )}

      {estado === "exento" && <p className="muted small" style={{ margin: 0 }}>Este contenido no cuenta para su nota; su peso se reparte entre los demás.</p>}
      {estado === "np" && <p className="muted small" style={{ margin: 0 }}>No presentado: cuenta como 0.</p>}

      {anot.length > 0 && estado !== "exento" && (
        <div className="anotaciones">
          {anot.map(a => (
            <div className="anot" key={a.id}>
              <span className="muted small">{a.nombre}</span>
              {a.opciones?.length ? (
                <div className="opciones">
                  {a.opciones.map(o => (
                    <button key={o} type="button" aria-pressed={anotV[a.id] === o}
                      onClick={() => guardar({ anotaciones: { ...anotV, [a.id]: anotV[a.id] === o ? undefined : o } })}>{o}</button>
                  ))}
                </div>
              ) : (
                <CampoEditable valor={anotV[a.id] || ""} onGuardar={v => guardar({ anotaciones: { ...anotV, [a.id]: v.trim() } })} />
              )}
            </div>
          ))}
        </div>
      )}

      <div className="pie-tarjeta">
        {finalizado
          ? <button type="button" className="btn sm fantasma" onClick={() => onFinalizar(false)}>Quitar “terminado”</button>
          : <button type="button" className="btn primario" onClick={() => onFinalizar(true)}>✓ Terminado</button>}
        <span className="espacio" />
        <button type="button" className="btn sm fantasma" onClick={onAlternar}>Plegar</button>
      </div>
    </article>
  );
}

const hoyISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };

/** Lista del día del examen: quién vino (aunque no dé tiempo a evaluarlo) y quién faltó. */
function PasarLista({ g, cont }) {
  const { cal } = g.d;
  const alumnos = g.d.alumnos.filter(a => !exentoMateria(a));
  const [abierta, setAbierta] = useState(false);
  const [fecha, setFecha] = useState(hoyISO());
  const marca = a => cal[a.id]?.[cont.id]?.extra?.asistencia;
  const poner = (a, valor, alternar = true) => {
    const c = cal[a.id]?.[cont.id];
    const extra = { ...(c?.extra || {}) };
    if (alternar && extra.asistencia?.valor === valor) extra.asistencia = null; else extra.asistencia = { valor, fecha };
    g.guardarCalif(a.id, cont.id, { extra });
  };
  const n = { vino: 0, falta: 0, pendiente: 0 };
  for (const a of alumnos) {
    const v = marca(a)?.valor; if (v) n[v]++;
    if (asistenciaExamen(cont, cal[a.id]?.[cont.id]) === "pendiente") n.pendiente++;
  }
  // Para marcar a todos de golpe: todos menos exentos y los que ya tienen nota
  const marcables = alumnos.filter(a => cal[a.id]?.[cont.id]?.estado !== "exento" && asistenciaExamen(cont, cal[a.id]?.[cont.id]) !== "evaluado");
  const todos = valor => marcables.forEach(a => { if (marca(a)?.valor !== valor || marca(a)?.fecha !== fecha) poner(a, valor, false); });

  return (
    <div className="pasar-lista">
      <div className="fila">
        <button type="button" className="btn sm" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>{abierta ? "Cerrar lista" : "Pasar lista del examen"}</button>
        <span className="small muted">{n.vino} vinieron · {n.falta} faltaron{n.pendiente ? <> · <b className="ambar">{n.pendiente} pendientes de evaluar</b></> : ""}</span>
      </div>
      {abierta && (
        <div className="lista-examen">
          <div className="fila">
            <label className="f en-linea">Día<input type="date" className="in" style={{ width: "auto" }} value={fecha} onChange={e => setFecha(e.target.value || hoyISO())} /></label>
            <span className="espacio" />
            {marcables.length > 0 && <>
              <button type="button" className="btn sm primario" onClick={() => todos("vino")}>Todos vinieron</button>
              <button type="button" className="btn sm" onClick={() => todos("falta")}>Nadie vino</button>
            </>}
          </div>
          {alumnos.map(a => {
            const m = marca(a)?.valor;
            return (
              <div className="fila-lista" key={a.id}>
                <span className="nombre"><NombreLista nombre={a.nombre} /></span>
                <div className="vino-falta" role="group" aria-label={a.nombre}>
                  <button type="button" aria-pressed={m === "vino"} className="vino" onClick={() => poner(a, "vino")}>Vino</button>
                  <button type="button" aria-pressed={m === "falta"} className="falta" onClick={() => poner(a, "falta")}>No vino</button>
                </div>
              </div>
            );
          })}
          <p className="pista" style={{ margin: 0 }}>Marca a todos de golpe y luego toca a quien sea distinto. Quien ya tiene nota no se toca. Quien vino y aún no tiene nota queda como pendiente de evaluar y conserva su derecho a repetir. Quien no vino no tiene derecho (salvo que se lo des a mano) y cuenta 0 al dar el contenido por terminado.</p>
        </div>
      )}
    </div>
  );
}

/** Casilla de nota directa en la línea plegada. Intro guarda y salta al siguiente alumno. */
function NotaRapida({ valor, nombre, onGuardar }) {
  const texto = valor == null ? "" : String(valor).replace(".", ",");
  const [v, setV] = useState(texto);
  const [mal, setMal] = useState(false);
  useEffect(() => { setV(texto); }, [texto]);
  const guardarSiCambia = () => {
    if (v.trim() === texto) { setMal(false); return true; }
    const x = numero(v);
    if (v.trim() !== "" && (x == null || x < 0 || x > 10)) { setMal(true); return false; }
    setMal(false); onGuardar(v.trim() === "" ? null : x); return true;
  };
  return (
    <input className={`in nota-rapida ${mal ? "mal" : ""} ${valor != null && valor < 5 ? "suspenso" : ""}`} inputMode="decimal" enterKeyHint="next"
      value={v} placeholder="—" aria-label={`Nota de ${nombre}`} title={mal ? "La nota debe estar entre 0 y 10" : undefined}
      onChange={e => setV(e.target.value)} onFocus={e => e.target.select()} onBlur={guardarSiCambia}
      onKeyDown={e => {
        if (e.key === "Escape") { setV(texto); setMal(false); }
        if (e.key === "Enter") {
          e.preventDefault();
          if (!guardarSiCambia()) return;
          const todas = [...document.querySelectorAll(".nota-rapida")];
          const sig = todas[todas.indexOf(e.currentTarget) + 1];
          if (sig) sig.focus(); else e.currentTarget.blur();
        }
      }} />
  );
}

import { exentoMateria } from "../../lib/notasGrupo.js";
import { useEffect, useState } from "react";
import { configTest, notaContenido, fmt } from "../../lib/calc.js";
import { BAREMOS, PRUEBA } from "../../lib/baremos.js";
import { CampoEditable, NombreLista, numero } from "../../components/ui.jsx";
import { useFotos } from "../../lib/fotos.js";
import { Avatar, VisorFoto } from "../../components/Foto.jsx";

function leer(k) { try { return localStorage.getItem(k); } catch { return null; } }
function escribir(k, v) { try { localStorage.setItem(k, v); } catch { /* nada */ } }

const conComa = n => (n == null ? "" : String(n).replace(".", ","));

/** Botones Chico / Chica (también se usan en la lista de alumnos). */
export function SexoBotones({ sexo, onCambiar, nombre }) {
  return (
    <div className="sexo-botones" role="group" aria-label={`Chico o chica: ${nombre}`}>
      {[["chica", "Chica"], ["chico", "Chico"]].map(([k, l]) => (
        <button key={k} type="button" aria-pressed={sexo === k} onClick={() => onCambiar(sexo === k ? null : k)}>{l}</button>
      ))}
    </div>
  );
}

/** Pantalla de un test físico: resultados prueba a prueba, exentos y ajustes a mano. */
export default function TestFisicos({ g, cont }) {
  const todosAlumnos = g.d.alumnos;
  const alumnos = todosAlumnos.filter(a => !exentoMateria(a));
  const exentos = todosAlumnos.filter(exentoMateria);
  const fotos = useFotos(todosAlumnos);
  const cfg = configTest(cont);
  const [vista, setVista] = useState("prueba"); // prueba | tabla
  const [pid, setPid] = useState(() => leer("evaefe-prueba-" + cont.id));
  const prueba = cfg.pruebas.includes(pid) ? pid : cfg.pruebas[0];
  useEffect(() => { if (prueba) escribir("evaefe-prueba-" + cont.id, prueba); }, [prueba, cont.id]);
  const [abierto, setAbierto] = useState(null);

  const cal = a => g.d.cal[a.id]?.[cont.id];
  const sinSexo = alumnos.filter(a => !a.sexo && cal(a)?.estado !== "exento");
  const guardar = (a, cambios) => g.guardarCalif(a.id, cont.id, cambios);
  const ponerValor = (a, id, v) => {
    const valores = { ...(cal(a)?.valores || {}) };
    if (v == null || v === "") delete valores[id]; else valores[id] = v;
    guardar(a, { valores });
  };
  const hechos = alumnos.filter(a => { const v = cal(a)?.valores?.[prueba]; return cal(a)?.estado === "exento" || (v != null && v !== ""); }).length;
  const p = PRUEBA[prueba];

  return (
    <div className="bloque">
      {!cfg.baremo && <div className="aviso">Este test no tiene baremo. Elígelo en el curso (contenido «{cont.nombre}»).</div>}
      {cfg.baremo && <p className="small muted" style={{ margin: 0 }}>Baremo de <b>{BAREMOS[cfg.baremo].nombre}</b> · interpolando entre notas · media de las pruebas no exentas</p>}

      {sinSexo.length > 0 && (
        <div className="sin-sexo">
          <p className="small" style={{ margin: 0 }}><b className="atencion">{sinSexo.length} sin indicar chico o chica.</b> Hace falta para elegir la columna del baremo; también se puede poner en Alumnos.</p>
          {sinSexo.map(a => (
            <div className="fila-sexo" key={a.id}>
              <span className="nombre"><NombreLista nombre={a.nombre} /></span>
              <SexoBotones sexo={a.sexo} nombre={a.nombre} onCambiar={s => g.guardarAlumno(a.id, { sexo: s })} />
            </div>
          ))}
        </div>
      )}

      <div className="fila">
        <div className="seg" role="group" aria-label="Vista">
          <button type="button" aria-pressed={vista === "prueba"} onClick={() => setVista("prueba")}>Por prueba</button>
          <button type="button" aria-pressed={vista === "tabla"} onClick={() => setVista("tabla")}>Todas</button>
        </div>
      </div>

      {vista === "prueba" && (
        <>
          <div className="chips-dias chips-pruebas" role="group" aria-label="Prueba">
            {cfg.pruebas.map(id => (
              <button key={id} type="button" aria-pressed={prueba === id} onClick={() => setPid(id)}>{PRUEBA[id].corto}</button>
            ))}
          </div>
          <div className="fila small">
            <b>{p.nombre}</b>
            {(p.unidad || p.pista) && <span className="muted">{[p.unidad, p.pista].filter(Boolean).join(" · ")}</span>}
            {p.menosEsMejor && <span className="muted">· menos es mejor</span>}
            <span className="espacio" />
            <span><b>{hechos}</b>/{alumnos.length} hechos</span>
          </div>

          <div className="lista-test">
            {alumnos.map((a, i) => {
              const c = cal(a);
              const r = notaContenido(cont, c ? c : { alumno_id: a.id });
              const d = r.detalle?.find(x => x.id === prueba);
              const v = c?.valores?.[prueba];
              const exentoTodo = c?.estado === "exento";
              const otroEstado = c?.estado === "np" || c?.estado === "compensatorio";
              return (
                <div className={`fila-test ${abierto === a.id ? "abierta" : ""}`} key={a.id}>
                  <button type="button" className="quien" onClick={() => setAbierto(abierto === a.id ? null : a.id)} aria-expanded={abierto === a.id}>
                    <span className="num">{i + 1}</span>
                    {fotos[a.id] && <Avatar alumno={a} url={fotos[a.id]} tam={30} />}
                    <span className="nombre"><NombreLista nombre={a.nombre} /></span>
                    <span className={`sexo-mini ${a.sexo ? "" : "falta"}`} title={a.sexo ? (a.sexo === "chica" ? "Chica" : "Chico") : "Sin indicar chico o chica"}>{a.sexo === "chica" ? "♀" : a.sexo === "chico" ? "♂" : "?"}</span>
                  </button>
                  {exentoTodo ? <span className="muted small">Exento del test</span>
                    : otroEstado ? <span className="muted small">{c.estado === "np" ? "NP" : "Trabajo"}</span>
                    : <>
                      {v === "EX"
                        ? <span className="ex-texto">Exento</span>
                        : <ResultadoRapido valor={v} nombre={a.nombre} onGuardar={x => ponerValor(a, prueba, x)} />}
                      <span className={`nota-prueba ${d?.nota != null && d.nota < 5 ? "suspenso" : ""}`} title={d?.manual ? `Puesta a mano (baremo: ${d.auto == null ? "—" : fmt(d.auto)})` : undefined}>
                        {d?.exenta ? "" : d?.nota == null ? (v != null && v !== "" && !a.sexo ? "?" : "—") : d.ceroAuto ? "0*" : fmt(d.nota)}{d?.manual && "✎"}
                      </span>
                      <button type="button" className="btn-ex" aria-pressed={v === "EX"} title="Exento de esta prueba"
                        onClick={() => ponerValor(a, prueba, v === "EX" ? null : "EX")}>EX</button>
                    </>}
                  <span className={`nota-chip ${r.nota != null && r.nota < 5 ? "suspenso" : ""}`} title="Nota del test">
                    {exentoTodo ? "—" : r.nota == null ? "—" : fmt(r.nota)}{r.manual && "✎"}
                  </span>
                  {abierto === a.id && <DetalleAlumno a={a} foto={fotos[a.id]} c={c} r={r} cfg={cfg} guardar={cambios => guardar(a, cambios)} ponerValor={(id, x) => ponerValor(a, id, x)} g={g} />}
                </div>
              );
            })}
          </div>
          <p className="pista" style={{ margin: 0 }}>Escribe el resultado y pulsa Intro para pasar al siguiente. <b>EX</b> = exento de esa prueba (no cuenta en su media). Toca el nombre para ver todas sus pruebas y ajustar notas a mano. 0* = prueba sin hacer con el test terminado.</p>
        </>
      )}

      {vista === "tabla" && (
        <div className="hoja">
          <table>
            <thead>
              <tr>
                <th className="fija">Alumno</th>
                {cfg.pruebas.map(id => <th key={id}>{PRUEBA[id].corto}</th>)}
                <th className="calc">Test</th>
              </tr>
            </thead>
            <tbody>
              {alumnos.map((a, i) => {
                const c = cal(a);
                const r = notaContenido(cont, c ? c : { alumno_id: a.id });
                const exentoTodo = c?.estado === "exento";
                return (
                  <tr key={a.id}>
                    <th className="fija" scope="row"><button type="button" className="enlace-alumno" onClick={() => { setVista("prueba"); setAbierto(a.id); }}><span className="num">{i + 1}</span> {a.nombre}</button></th>
                    {cfg.pruebas.map(id => {
                      const d = r.detalle?.find(x => x.id === id);
                      if (exentoTodo || !d) return <td key={id} className="muted">—</td>;
                      if (d.exenta) return <td key={id} className="muted">EX</td>;
                      return (
                        <td key={id} className={d.nota != null && d.nota < 5 ? "suspenso" : ""}>
                          {d.nota == null ? "—" : d.ceroAuto ? "0*" : fmt(d.nota)}{d.manual && "✎"}
                          {d.resultado != null && <span className="asist">{conComa(d.resultado)}</span>}
                        </td>
                      );
                    })}
                    <td className={`calc ${r.nota != null && r.nota < 5 ? "suspenso" : ""}`}><b>{exentoTodo ? "Exento" : r.nota == null ? (r.sinSexo ? "¿sexo?" : "—") : fmt(r.nota)}{r.manual && "✎"}</b></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {exentos.length > 0 && <p className="small muted exentos-materia">Exenta de la asignatura (sin nota): {exentos.map(a => a.nombre).join(" · ")}</p>}
    </div>
  );
}

/** Todas las pruebas de un alumno, con exentos, notas a mano y nota del test a mano. */
function DetalleAlumno({ a, foto, c, r, cfg, guardar, ponerValor, g }) {
  const [grande, setGrande] = useState(false);
  const estado = c?.estado || "normal";
  const aj = c?.extra?.ajustes_prueba || {};
  const ponerAjuste = (id, x) => {
    const n = { ...aj };
    if (x == null) delete n[id]; else n[id] = x;
    guardar({ extra: { ...(c?.extra || {}), ajustes_prueba: n } });
  };
  const nota010 = (v, f) => { const x = numero(v); if (x == null || (x >= 0 && x <= 10)) f(x); };
  return (
    <div className="detalle-test">
      {foto && (
        <div className="foto-en-tarjeta">
          <Avatar alumno={a} url={foto} tam={72} onClick={() => setGrande(true)} />
          <span className="small muted">Toca la foto para verla en grande</span>
        </div>
      )}
      {grande && <VisorFoto alumno={a} url={foto} onCerrar={() => setGrande(false)} />}
      {a.observaciones && <p className="obs-alumno">{a.observaciones}</p>}
      <div className="fila">
        <SexoBotones sexo={a.sexo} nombre={a.nombre} onCambiar={s => g.guardarAlumno(a.id, { sexo: s })} />
        <span className="espacio" />
        <div className="estados" role="group" aria-label="Situación en el test">
          {[["normal", "Normal"], ["exento", "Exento del test"], ["np", "NP"]].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={estado === k} onClick={() => guardar({ estado: k })}>{l}</button>
          ))}
        </div>
      </div>
      {estado === "exento" && <p className="muted small" style={{ margin: 0 }}>El test no cuenta para su nota; su peso se reparte entre los demás contenidos.</p>}
      {estado === "np" && <p className="muted small" style={{ margin: 0 }}>No presentado: el test cuenta como 0.</p>}
      {estado === "normal" && (
        <>
          <div className="tabla-pruebas">
            <span className="cab">Prueba</span><span className="cab">Resultado</span><span className="cab">Baremo</span><span className="cab">A mano</span><span className="cab" />
            {cfg.pruebas.map(id => {
              const d = r.detalle?.find(x => x.id === id);
              const v = c?.valores?.[id];
              return (
                <div className="fila-prueba" key={id}>
                  <span className="nombre-prueba">{PRUEBA[id].nombre}</span>
                  {v === "EX" ? <span className="ex-texto">Exento</span>
                    : <CampoEditable valor={conComa(v)} inputMode="decimal" placeholder="—" aria-label={`Resultado de ${PRUEBA[id].nombre}`}
                        onGuardar={t => { const x = numero(t); if (t.trim() === "" || (x != null && x >= 0)) ponerValor(id, t.trim() === "" ? null : x); }} />}
                  <span className="nota-prueba">{d?.exenta ? "" : d?.auto == null ? (d?.ceroAuto ? "0*" : "—") : fmt(d.auto)}</span>
                  {v === "EX" ? <span /> : <CampoEditable valor={conComa(aj[id])} inputMode="decimal" placeholder="—" aria-label={`Nota a mano de ${PRUEBA[id].nombre}`}
                    onGuardar={t => nota010(t, x => ponerAjuste(id, x))} />}
                  <button type="button" className="btn-ex" aria-pressed={v === "EX"} title="Exento de esta prueba" onClick={() => ponerValor(id, v === "EX" ? null : "EX")}>EX</button>
                </div>
              );
            })}
          </div>
          <div className="fila">
            <span className="small">Media de las pruebas: <b>{r.media == null ? "—" : fmt(r.media)}</b></span>
            <span className="espacio" />
            <label className="f en-linea nota-directa">Nota del test a mano
              <CampoEditable valor={conComa(c?.nota)} inputMode="decimal" placeholder="—" onGuardar={t => nota010(t, x => guardar({ nota: x }))} />
            </label>
          </div>
          {r.sinSexo && <p className="small atencion" style={{ margin: 0 }}>Falta indicar chico o chica: hasta entonces el test no tiene nota.</p>}
          <p className="pista" style={{ margin: 0 }}>Una nota a mano sustituye a la del baremo en esa prueba. La nota del test a mano sustituye a la media. Déjalas vacías para volver al cálculo.</p>
        </>
      )}
    </div>
  );
}

/** Casilla de resultado en la lista. Intro guarda y salta al siguiente alumno. */
function ResultadoRapido({ valor, nombre, onGuardar }) {
  const texto = conComa(valor);
  const [v, setV] = useState(texto);
  const [mal, setMal] = useState(false);
  useEffect(() => { setV(texto); }, [texto]);
  const guardarSiCambia = () => {
    if (v.trim() === texto) { setMal(false); return true; }
    const x = numero(v);
    if (v.trim() !== "" && (x == null || x < 0)) { setMal(true); return false; }
    setMal(false); onGuardar(v.trim() === "" ? null : x); return true;
  };
  return (
    <input className={`in res-rapido ${mal ? "mal" : ""}`} inputMode="decimal" enterKeyHint="next"
      value={v} placeholder="—" aria-label={`Resultado de ${nombre}`} title={mal ? "Escribe un número (p. ej. 5,5)" : undefined}
      onChange={e => setV(e.target.value)} onFocus={e => e.target.select()} onBlur={guardarSiCambia}
      onKeyDown={e => {
        if (e.key === "Escape") { setV(texto); setMal(false); }
        if (e.key === "Enter") {
          e.preventDefault();
          if (!guardarSiCambia()) return;
          const todas = [...document.querySelectorAll(".res-rapido")];
          const sig = todas[todas.indexOf(e.currentTarget) + 1];
          if (sig) sig.focus(); else e.currentTarget.blur();
        }
      }} />
  );
}

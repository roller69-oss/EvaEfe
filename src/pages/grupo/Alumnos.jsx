import { useState } from "react";
import { supabase, q, mensajeError } from "../../lib/supabase.js";
import { BotonBorrar, CampoEditable, TextoEditable } from "../../components/ui.jsx";
import { leerListado, nombresDeColumna, normalizar } from "../../lib/importar.js";
import { SexoBotones } from "./TestFisicos.jsx";
import { adivinarSexo } from "../../lib/sexoNombre.js";
import { useFotos, subirFoto, quitarFoto, imagenesDe, alumnoDeArchivo } from "../../lib/fotos.js";
import { Avatar, VisorFoto } from "../../components/Foto.jsx";

export default function Alumnos({ g }) {
  const { alumnos, grupo } = g.d;
  const [nuevo, setNuevo] = useState("");
  const [lista, setLista] = useState("");
  const [ok, setOk] = useState("");
  const [sugeridos, setSugeridos] = useState(() => new Set());
  const sinSexo = alumnos.filter(a => !a.sexo);
  const fotos = useFotos(alumnos);
  const [verFoto, setVerFoto] = useState(null); // id del alumno
  const [subiendo, setSubiendo] = useState("");

  const errorFoto = e => g.setError(/foto|bucket|not found|row-level/i.test(e?.message || "") ? "Falta ejecutar supabase/13_fotos.sql en Supabase." : mensajeError(e));

  async function ponerFoto(al, archivo) {
    if (!archivo) return;
    try { setSubiendo(al.nombre); const v = await subirFoto(al, archivo); g.setAlumnos(as => as.map(a => (a.id === al.id ? { ...a, foto: v } : a))); }
    catch (e) { errorFoto(e); } finally { setSubiendo(""); }
  }

  // Varias fotos o un ZIP: cada archivo va al alumno que tiene su nombre
  async function subirVarias(archivos) {
    try {
      const imgs = await imagenesDe([...archivos]);
      const pares = imgs.map(f => [f, alumnoDeArchivo(f.name, alumnos)]);
      const sin = pares.filter(([, a]) => !a).map(([f]) => f.name);
      let hechas = 0;
      for (const [f, al] of pares.filter(([, a]) => a)) {
        setSubiendo(`${hechas + 1} de ${pares.length - sin.length}: ${al.nombre}`);
        const v = await subirFoto(al, f);
        g.setAlumnos(as => as.map(a => (a.id === al.id ? { ...a, foto: v } : a)));
        hechas++;
      }
      setOk(`${hechas} foto(s) asignadas.${sin.length ? ` Sin alumno con ese nombre: ${sin.join(", ")}.` : ""}`);
    } catch (e) { errorFoto(e); } finally { setSubiendo(""); }
  }

  // Marca chico/chica por el nombre solo a quien no lo tiene; los dudosos se quedan sin marcar
  async function adivinarTodos() {
    const propuestas = sinSexo.map(a => [a, adivinarSexo(a.nombre)]).filter(([, s]) => s);
    await Promise.all(propuestas.map(([a, s]) => g.guardarAlumno(a.id, { sexo: s })));
    setSugeridos(x => new Set([...x, ...propuestas.map(([a]) => a.id)]));
    const dudosos = sinSexo.length - propuestas.length;
    setOk(`${propuestas.length} marcados según el nombre (llevan la etiqueta «según el nombre»: revísalos).${dudosos ? ` ${dudosos} sin marcar porque el nombre es dudoso.` : ""}`);
  }

  async function anadir(nombres) {
    const base = alumnos.reduce((m, a) => Math.max(m, a.orden), -1) + 1;
    const filas = nombres.map((n, i) => ({ grupo_id: grupo.id, nombre: n, orden: base + i }));
    try {
      const creados = await q(supabase.from("alumnos").insert(filas).select());
      g.setAlumnos(a => [...a, ...creados]);
      return true;
    } catch (e) { g.setError(mensajeError(e)); return false; }
  }

  async function guardar(al, cambios) {
    try { await q(supabase.from("alumnos").update(cambios).eq("id", al.id)); g.setAlumnos(as => as.map(a => a.id === al.id ? { ...a, ...cambios } : a)); }
    catch (e) { g.setError(mensajeError(e)); }
  }

  async function ordenarAZ() {
    const ord = [...alumnos].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map((a, i) => ({ ...a, orden: i }));
    try {
      await Promise.all(ord.map(a => q(supabase.from("alumnos").update({ orden: a.orden }).eq("id", a.id))));
      g.setAlumnos(ord); setOk("Lista ordenada");
    } catch (e) { g.setError(mensajeError(e)); }
  }

  return (
    <div className="rejilla">
      <section className="panel" style={{ gridColumn: "span 2" }}>
        <div className="fila">
          <h3>Alumnos <span className="muted">· {alumnos.length}</span></h3>
          <span className="espacio" />
          {sinSexo.length > 0 && <button className="btn sm" onClick={adivinarTodos} title="Solo a quien aún no tiene chico o chica">Poner chico/chica según el nombre ({sinSexo.length})</button>}
          {alumnos.length > 1 && <button className="btn sm" onClick={ordenarAZ}>Ordenar A–Z</button>}
        </div>
        {ok && <p className="ok small" style={{ margin: 0 }}>{ok}</p>}
        {alumnos.length > 0 && <p className="pista" style={{ margin: 0 }}>Chica / Chico: elige la columna del baremo en los test físicos. «Exenta de la asignatura»: todo el curso, sin nota y fuera de medias y estadísticas.</p>}
        {!alumnos.length && <p className="muted" style={{ margin: 0 }}>Aún no hay alumnos. Pega la lista desde Rayuela o añádelos uno a uno.</p>}
        <div className="alumnos">
          {alumnos.map((a, i) => (
            <div className="alumno" key={a.id}>
              <span className="num">{i + 1}</span>
              <Avatar alumno={a} url={fotos[a.id]} tam={38} onClick={() => setVerFoto(a.id)} />
              <TextoEditable valor={a.nombre} className="in texto-largo nombre-alumno" aria-label="Nombre" onGuardar={v => guardar(a, { nombre: v.replace(/\s+/g, " ").trim() || a.nombre })} />
              <CampoEditable valor={a.observaciones} className="in obs" placeholder="Observaciones" aria-label="Observaciones" onGuardar={v => guardar(a, { observaciones: v.trim() })} />
              <div className="sexo-con-aviso">
                <SexoBotones sexo={a.sexo} nombre={a.nombre} onCambiar={s => { g.guardarAlumno(a.id, { sexo: s }); setSugeridos(x => { const n = new Set(x); n.delete(a.id); return n; }); }} />
                {sugeridos.has(a.id) && a.sexo && <span className="sugerido" title="Puesto automáticamente: cámbialo si no es correcto">según el nombre</span>}
              </div>
              <label className={`check pequeno exenta-materia ${a.exenta_materia ? "activa" : ""}`} title="Exento/a de Educación Física todo el curso: sin nota y fuera de medias">
                <input type="checkbox" checked={Boolean(a.exenta_materia)} onChange={e => g.guardarAlumno(a.id, { exenta_materia: e.target.checked })} /> Exenta de la asignatura
              </label>
              <BotonBorrar texto="Quitar" confirmar="Borra sus notas" onConfirmar={async () => {
                try { await q(supabase.from("alumnos").delete().eq("id", a.id)); g.setAlumnos(as => as.filter(x => x.id !== a.id)); } catch (e) { g.setError(mensajeError(e)); }
              }} />
            </div>
          ))}
        </div>
      </section>

      {verFoto && (() => {
        const a = alumnos.find(x => x.id === verFoto);
        if (!a) return null;
        return (
          <VisorFoto alumno={a} url={fotos[a.id]} onCerrar={() => setVerFoto(null)}>
            <label className="btn primario">
              {a.foto ? "Cambiar foto" : "Poner foto"}
              <input type="file" accept="image/*" hidden onChange={e => { ponerFoto(a, e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {a.foto && <button type="button" className="btn" onClick={async () => {
              try { await quitarFoto(a); g.setAlumnos(as => as.map(x => (x.id === a.id ? { ...x, foto: null } : x))); } catch (e) { errorFoto(e); }
            }}>Quitar foto</button>}
            {subiendo && <p className="small muted" style={{ margin: 0 }}>Subiendo…</p>}
          </VisorFoto>
        );
      })()}

      <div className="columna">
        <section className="panel">
          <h3>Fotos</h3>
          <p className="small" style={{ margin: 0 }}>Elige varias fotos o un ZIP: cada una va al alumno cuyo nombre coincide con el del archivo («Apellidos, Nombre.jpg»). Para una sola, toca el círculo del alumno.</p>
          <label className={`btn ${subiendo ? "" : "primario"}`} aria-disabled={Boolean(subiendo)}>
            {subiendo ? `Subiendo ${subiendo}…` : "Subir fotos"}
            <input type="file" accept="image/*,.zip" multiple hidden disabled={Boolean(subiendo)} onChange={e => { subirVarias(e.target.files || []); e.target.value = ""; }} />
          </label>
          <p className="pista" style={{ margin: 0 }}>Se guardan en un almacén privado de tu Supabase: solo tú puedes verlas. Se reducen antes de subirlas.</p>
        </section>
        <Importar alumnos={alumnos} grupo={grupo} anadir={anadir} onHecho={t => setOk(t)} />
        <form className="panel" onSubmit={async e => { e.preventDefault(); if (nuevo.trim() && await anadir([nuevo.trim()])) setNuevo(""); }}>
          <h3>Añadir alumno</h3>
          <div className="fila">
            <input className="in" style={{ flex: "1 1 160px" }} value={nuevo} onChange={e => setNuevo(e.target.value)} placeholder="Apellidos, Nombre" aria-label="Nombre del alumno" />
            <button className="btn primario" type="submit">Añadir</button>
          </div>
        </form>
        <form className="panel" onSubmit={async e => {
          e.preventDefault();
          const nombres = lista.split(/\r?\n/).map(l => l.split("\t")[0].trim()).filter(Boolean);
          if (nombres.length && await anadir(nombres)) { setLista(""); setOk(`${nombres.length} alumno(s) añadidos`); }
        }}>
          <h3>Pegar lista</h3>
          <p className="pista" style={{ margin: 0 }}>Un alumno por línea. Puedes copiar la columna de nombres desde Rayuela o Excel; si copias varias columnas se usa la primera.</p>
          <textarea className="in" value={lista} onChange={e => setLista(e.target.value)} placeholder={"Benítez Soto, Lucía\nCano Díaz, Bruno\n…"} aria-label="Lista de alumnos" />
          <div><button className="btn primario" type="submit">Añadir lista</button></div>
        </form>
      </div>
    </div>
  );
}

function Importar({ alumnos, grupo, anadir, onHecho }) {
  const [datos, setDatos] = useState(null); // { nombre, filas, columnas, col }
  const [marcados, setMarcados] = useState({});
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const existentes = new Set(alumnos.map(a => normalizar(a.nombre)));

  async function elegir(e) {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    setError(""); setCargando(true);
    try {
      const r = await leerListado(f);
      if (!r.columnas.length) throw new Error("vacío");
      prepararColumna({ nombre: f.name, filas: r.filas, columnas: r.columnas }, r.sugerida);
    } catch {
      setError("No he podido leer ese archivo. Exporta desde Rayuela como “Hoja Microsoft Excel” o “Fichero CSV” y vuelve a probar.");
      setDatos(null);
    } finally { setCargando(false); }
  }

  function prepararColumna(d, col) {
    const nombres = nombresDeColumna(d.filas, col);
    setDatos({ ...d, col, nombres });
    setMarcados(Object.fromEntries(nombres.map(n => [n, !existentes.has(normalizar(n))])));
  }

  const elegidos = datos ? datos.nombres.filter(n => marcados[n]) : [];

  async function importar() {
    if (!elegidos.length) return;
    setCargando(true);
    if (await anadir(elegidos)) { onHecho(`${elegidos.length} alumno(s) importados de ${datos.nombre}`); setDatos(null); }
    setCargando(false);
  }

  return (
    <section className="panel">
      <h3>Importar desde Rayuela</h3>
      {!datos && (
        <>
          <p className="pista" style={{ margin: 0 }}>En Rayuela, exporta “Mis alumnos y alumnas” de este grupo como <b>Hoja Microsoft Excel</b> (o CSV) y elige aquí el archivo. Se lee en tu navegador y antes de guardar ves la lista.</p>
          <label className="btn primario" style={{ alignSelf: "flex-start" }}>
            {cargando ? "Leyendo…" : "Elegir archivo"}
            <input type="file" accept=".xls,.xlsx,.ods,.csv,.txt" onChange={elegir} hidden />
          </label>
        </>
      )}
      {error && <p className="error small" style={{ margin: 0 }}>{error}</p>}
      {datos && (
        <>
          <p className="small" style={{ margin: 0 }}>Archivo <b>{datos.nombre}</b> → grupo <b>{grupo.nombre}</b></p>
          {datos.columnas.length > 1 && (
            <label className="f">Columna con los nombres
              <select className="in" value={datos.col} onChange={e => prepararColumna(datos, Number(e.target.value))}>
                {datos.columnas.map(c => <option key={c.indice} value={c.indice}>{c.titulo} — p. ej. {c.muestra}</option>)}
              </select>
            </label>
          )}
          <div className="fila small">
            <span><b>{elegidos.length}</b> de {datos.nombres.length} marcados</span>
            <span className="espacio" />
            <button type="button" className="btn sm fantasma" onClick={() => setMarcados(Object.fromEntries(datos.nombres.map(n => [n, true])))}>Todos</button>
            <button type="button" className="btn sm fantasma" onClick={() => setMarcados({})}>Ninguno</button>
          </div>
          <div className="vista-import">
            {datos.nombres.map(n => {
              const ya = existentes.has(normalizar(n));
              return (
                <label key={n} className={`check pequeno ${ya ? "ya" : ""}`}>
                  <input type="checkbox" checked={!!marcados[n]} onChange={e => setMarcados(m => ({ ...m, [n]: e.target.checked }))} />
                  <span>{n}</span>{ya && <span className="muted"> · ya está</span>}
                </label>
              );
            })}
            {!datos.nombres.length && <p className="muted small" style={{ margin: 0 }}>No hay nombres en esa columna. Prueba con otra.</p>}
          </div>
          <div className="fila">
            <button type="button" className="btn primario" disabled={!elegidos.length || cargando} onClick={importar}>
              {cargando ? "Guardando…" : `Importar ${elegidos.length} alumno(s)`}
            </button>
            <button type="button" className="btn" onClick={() => setDatos(null)}>Cancelar</button>
          </div>
        </>
      )}
    </section>
  );
}

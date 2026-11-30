import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase, q, mensajeError } from "../lib/supabase.js";
import { configTest } from "../lib/calc.js";
import { BAREMOS, PRUEBA } from "../lib/baremos.js";
import { Aviso, Cargando } from "../components/ui.jsx";

const CENTRO = "IES El Espinillo";
const UNIDAD = { lanz: "m", core: "s", salto: "cm", veloc: "s, menos es mejor", pitidos: "niveles" };
const numero = v => String(v).replace(".", ",");

/** Fichas de test físicos para imprimir: una por alumno, con su nombre y grupo, de los grupos que se elijan. */
export default function FichasTest() {
  const { id, cid } = useParams();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [elegidos, setElegidos] = useState({});
  const [marcarSexo, setMarcarSexo] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [curso, grupos, cont] = await Promise.all([
          q(supabase.from("cursos").select("*").eq("id", id).single()),
          q(supabase.from("grupos").select("*").eq("curso_id", id).order("orden").order("created_at")),
          q(supabase.from("contenidos").select("*").eq("id", cid).single()),
        ]);
        const alumnos = grupos.length
          ? await q(supabase.from("alumnos").select("*").in("grupo_id", grupos.map(g => g.id)).order("orden").order("created_at"))
          : [];
        setDatos({ curso, grupos, cont, alumnos });
        setElegidos(Object.fromEntries(grupos.map(g => [g.id, true])));
      } catch (e) { setError(mensajeError(e)); }
    })();
  }, [id, cid]);

  if (!datos) return <><Aviso error={error} /><Cargando /></>;
  const { curso, grupos, cont, alumnos } = datos;
  const cfg = configTest(cont);
  const fichas = grupos.filter(g => elegidos[g.id]).flatMap(g => alumnos.filter(a => a.grupo_id === g.id).map(a => ({ a, g })));

  return (
    <div className="fichas-pagina">
      <div className="bloque no-imprimir">
        <Link to={`/curso/${id}`} className="volver">‹ {curso.nombre}</Link>
        <h2 style={{ margin: 0 }}>Fichas de test físicos</h2>
        {!cfg.baremo && <div className="aviso">«{cont.nombre}» no tiene baremo: la ficha saldrá sin tabla de baremo.</div>}
        <div className="panel">
          <div className="fila">
            {grupos.map(g => (
              <label key={g.id} className="check pequeno">
                <input type="checkbox" checked={Boolean(elegidos[g.id])} onChange={e => setElegidos(x => ({ ...x, [g.id]: e.target.checked }))} />
                {g.nombre} <span className="muted">({alumnos.filter(a => a.grupo_id === g.id).length})</span>
              </label>
            ))}
          </div>
          <label className="check pequeno">
            <input type="checkbox" checked={marcarSexo} onChange={e => setMarcarSexo(e.target.checked)} /> Marcar chica/chico según la ficha del alumno
          </label>
          <div className="fila">
            <button className="btn primario" disabled={!fichas.length} onClick={() => window.print()}>Imprimir o guardar en PDF ({fichas.length} fichas)</button>
          </div>
          <p className="pista" style={{ margin: 0 }}>En el cuadro de impresión elige «Guardar como PDF», tamaño A4, márgenes «Ninguno» y activa «Gráficos de fondo» para que salgan los colores. Cada alumno sale en su propia hoja, ordenados por grupo.</p>
        </div>
      </div>

      <div className="fichas">
        {fichas.map(({ a, g }) => <Ficha key={a.id} alumno={a} grupo={g} curso={curso} cfg={cfg} marcarSexo={marcarSexo} />)}
        {!fichas.length && <div className="vacio no-imprimir"><p>No hay alumnos en los grupos elegidos.</p></div>}
      </div>
    </div>
  );
}

/** "Apellidos, Nombre" → "Nombre Apellidos" para la ficha. */
const nombreFicha = n => { const i = n.lastIndexOf(","); return i < 0 ? n : `${n.slice(0, i).trim()}, ${n.slice(i + 1).trim()}`; };

export function Ficha({ alumno, grupo, curso, cfg, marcarSexo }) {
  const b = BAREMOS[cfg.baremo];
  const sexo = marcarSexo ? alumno.sexo : null;
  return (
    <article className="ficha">
      <header className="ficha-cab">
        <div>
          <span className="ficha-centro">{CENTRO} · Educación Física</span>
          <h1>Test de condición física</h1>
        </div>
        <span className="ficha-curso">{curso.nombre}</span>
      </header>

      <div className="ficha-datos">
        <div className="ficha-campo ancho"><span>Apellidos y nombre</span><b>{nombreFicha(alumno.nombre)}</b></div>
        <div className="ficha-campo"><span>Grupo</span><b>{grupo.nombre}</b></div>
        <div className="ficha-sexo">
          <span><i className={sexo === "chica" ? "x" : ""} />Chica</span>
          <span><i className={sexo === "chico" ? "x" : ""} />Chico</span>
        </div>
      </div>

      <table className="ficha-tabla">
        <colgroup><col style={{ width: "46%" }} /><col /><col /><col /><col /></colgroup>
        <thead>
          <tr>
            <th rowSpan={2} className="izq">Prueba</th>
            <th colSpan={2} className="ini">Test inicial<small>Fecha: ____ / ____</small></th>
            <th colSpan={2} className="fin">Test final<small>Fecha: ____ / ____</small></th>
          </tr>
          <tr><th>Resultado</th><th>Nota</th><th>Resultado</th><th>Nota</th></tr>
        </thead>
        <tbody>
          {cfg.pruebas.map(p => (
            <tr key={p}>
              <td className="izq"><b>{PRUEBA[p].nombre}</b>{UNIDAD[p] && <span> · {UNIDAD[p]}</span>}</td>
              <td /><td /><td /><td />
            </tr>
          ))}
          <tr className="media">
            <td className="izq"><b>NOTA DEL TEST</b> <span>(media de las pruebas)</span></td>
            <td className="gris" /><td className="caja" /><td className="gris" /><td className="caja" />
          </tr>
        </tbody>
      </table>

      {b && (
        <section className="ficha-baremo">
          <div className="ficha-baremo-cab">
            <h2>Baremo {b.nombre}</h2>
            <span>Marca mínima para cada nota. Entre dos notas, la parte proporcional.</span>
          </div>
          <div className="ficha-baremo-tablas">
            {[["chica", "Chicas", "lanz. 2 kg"], ["chico", "Chicos", "lanz. 3 kg"]].map(([s, t, sub]) => (
              <div key={s} className={sexo && sexo !== s ? "atenuada" : ""}>
                <div className="ficha-baremo-tit"><b>{t}</b> <span>{sub}</span></div>
                <table>
                  <thead><tr><th>Nota</th>{cfg.pruebas.map(p => <th key={p}>{PRUEBA[p].corto.replace("Pitidos", "Pit.")}</th>)}</tr></thead>
                  <tbody>
                    {Array.from({ length: 11 }, (_, n) => (
                      <tr key={n} className={n === 5 ? "cinco" : ""}>
                        <td className="n">{n}</td>
                        {cfg.pruebas.map(p => <td key={p}>{numero(b[s][p][n])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </section>
      )}

      <p className="ficha-pie">Velocidad: menos tiempo, más nota. Pitidos en niveles (5,5 = nivel 5 y medio). Por debajo del 0 la nota es 0 y por encima del 10 es 10. Si estás exento de una prueba, escribe EX: no cuenta en la media.</p>
    </article>
  );
}

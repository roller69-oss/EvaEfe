import { useEffect, useRef } from "react";

const iniciales = nombre => {
  const i = nombre.lastIndexOf(",");
  const pila = i < 0 ? nombre : nombre.slice(i + 1);
  const ape = i < 0 ? "" : nombre.slice(0, i);
  return ((pila.trim()[0] || "") + (ape.trim()[0] || "")).toUpperCase();
};

/** Foto pequeña (o iniciales si no hay). Si recibe onClick es un botón. */
export function Avatar({ alumno, url, tam = 36, onClick }) {
  const contenido = url
    ? <img src={url} alt="" loading="lazy" />
    : <span aria-hidden="true">{iniciales(alumno.nombre)}</span>;
  const estilo = { width: tam, height: tam, fontSize: Math.round(tam * 0.36) };
  if (!onClick) return <span className={`avatar ${url ? "" : "sin"}`} style={estilo}>{contenido}</span>;
  return (
    <button type="button" className={`avatar ${url ? "" : "sin"}`} style={estilo} onClick={onClick}
      aria-label={url ? `Ver la foto de ${alumno.nombre}` : `Poner foto a ${alumno.nombre}`}>
      {contenido}
    </button>
  );
}

/** Foto en grande sobre la pantalla. children = botones (cambiar, quitar…). */
export function VisorFoto({ alumno, url, onCerrar, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className="visor-foto" onClose={onCerrar} onClick={e => { if (e.target === ref.current) ref.current.close(); }}
      aria-label={`Foto de ${alumno.nombre}`}>
      <div className="visor-caja">
        {url ? <img src={url} alt={`Foto de ${alumno.nombre}`} /> : <div className="visor-sin">Sin foto</div>}
        <p className="visor-nombre">{alumno.nombre}</p>
        {children && <div className="visor-botones">{children}</div>}
        <button type="button" className="btn" onClick={() => ref.current?.close()}>Cerrar</button>
      </div>
    </dialog>
  );
}

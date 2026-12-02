// Fotos de los alumnos en el almacén privado de Supabase («fotos»).
// Ruta: <id del profesor>/<id del alumno>.jpg · alumnos.foto guarda la ruta + ?v= para refrescar.
import { useEffect, useState } from "react";
import { supabase, q } from "./supabase.js";
import { normalizar } from "./importar.js";

const CUBO = "fotos";
const DURACION = 3600; // segundos que vale cada enlace temporal
const cache = new Map(); // valor de alumnos.foto → { url, hasta }

const ruta = valor => String(valor).split("?")[0];

/** Reduce una imagen a JPEG de como mucho `lado` px (las fotos de móvil pesan varios MB). */
export async function reducirImagen(archivo, lado = 480) {
  const bmp = await createImageBitmap(archivo);
  const k = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(bmp.width * k); lienzo.height = Math.round(bmp.height * k);
  const ctx = lienzo.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(bmp, 0, 0, lienzo.width, lienzo.height);
  bmp.close?.();
  return await new Promise((ok, mal) => lienzo.toBlob(b => (b ? ok(b) : mal(new Error("No se pudo leer la imagen"))), "image/jpeg", 0.85));
}

/** Sube (o cambia) la foto de un alumno y devuelve el nuevo valor de alumnos.foto. */
export async function subirFoto(alumno, archivo) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Vuelve a iniciar sesión.");
  const camino = `${user.id}/${alumno.id}.jpg`;
  const blob = await reducirImagen(archivo);
  const { error } = await supabase.storage.from(CUBO).upload(camino, blob, { upsert: true, contentType: "image/jpeg", cacheControl: "3600" });
  if (error) throw error;
  const valor = `${camino}?v=${Date.now()}`;
  await q(supabase.from("alumnos").update({ foto: valor }).eq("id", alumno.id));
  return valor;
}

/** Quita la foto de un alumno. */
export async function quitarFoto(alumno) {
  if (alumno.foto) await supabase.storage.from(CUBO).remove([ruta(alumno.foto)]);
  await q(supabase.from("alumnos").update({ foto: null }).eq("id", alumno.id));
}

/** Enlaces temporales de varias fotos: { valor: url }. */
async function enlaces(valores) {
  const ahora = Date.now();
  const faltan = [...new Set(valores)].filter(v => !(cache.get(v)?.hasta > ahora + 60000));
  if (faltan.length) {
    const { data, error } = await supabase.storage.from(CUBO).createSignedUrls(faltan.map(ruta), DURACION);
    if (error) throw error;
    faltan.forEach((v, i) => { const u = data?.[i]?.signedUrl; if (u) cache.set(v, { url: u, hasta: ahora + DURACION * 1000 }); });
  }
  return Object.fromEntries(valores.map(v => [v, cache.get(v)?.url]).filter(([, u]) => u));
}

/** { id del alumno: url } de los alumnos con foto. */
export function useFotos(alumnos) {
  const [urls, setUrls] = useState({});
  const clave = alumnos.map(a => a.foto || "").join("|");
  useEffect(() => {
    const con = alumnos.filter(a => a.foto);
    if (!con.length) { setUrls({}); return; }
    let vivo = true;
    enlaces(con.map(a => a.foto))
      .then(m => { if (vivo) setUrls(Object.fromEntries(con.map(a => [a.id, m[a.foto]]).filter(([, u]) => u))); })
      .catch(() => { /* sin fotos si falla: no estorba al resto */ });
    return () => { vivo = false; };
  }, [clave]); // eslint-disable-line react-hooks/exhaustive-deps
  return urls;
}

/** Busca el alumno de un archivo por su nombre ("Apellidos, Nombre.jpg" o "Nombre Apellidos.jpg"). */
export function alumnoDeArchivo(nombreArchivo, alumnos) {
  const base = normalizar(nombreArchivo.split("/").pop().replace(/\.[a-z0-9]+$/i, "").replace(/_/g, " ")).replace(/\s*,\s*/g, ", ");
  const clave = s => normalizar(s).replace(/\s*,\s*/g, ", ");
  const invertido = s => { const i = s.lastIndexOf(","); return i < 0 ? s : `${s.slice(i + 1).trim()} ${s.slice(0, i).trim()}`; };
  const sinComa = s => s.replace(/,/g, "").replace(/\s+/g, " ").trim();
  return alumnos.find(a => clave(a.nombre) === base)
    || alumnos.find(a => sinComa(clave(invertido(a.nombre))) === sinComa(base))
    || alumnos.find(a => sinComa(clave(a.nombre)) === sinComa(base))
    || null;
}

/** Saca las imágenes de una lista de archivos (fotos sueltas o ZIP). */
export async function imagenesDe(archivos) {
  const fuera = [];
  for (const f of archivos) {
    if (/\.zip$/i.test(f.name)) {
      const { unzipSync } = await import("fflate");
      const datos = unzipSync(new Uint8Array(await f.arrayBuffer()));
      for (const [nombre, bytes] of Object.entries(datos)) {
        if (!/\.(jpe?g|png|webp)$/i.test(nombre) || nombre.includes("__MACOSX")) continue;
        const tipo = /\.png$/i.test(nombre) ? "image/png" : /\.webp$/i.test(nombre) ? "image/webp" : "image/jpeg";
        fuera.push(new File([bytes], nombre.split("/").pop(), { type: tipo }));
      }
    } else if (/^image\//.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name)) fuera.push(f);
  }
  return fuera;
}

# EvaEfe

Cuaderno de evaluación de Educación Física: cursos → grupos → alumnos, contenidos con rúbricas o nota directa, notas por evaluación y final con redondeo de boletín.

- **Web:** GitHub Pages (gratis, despliegue automático en cada `git push`).
- **Datos:** Supabase (Postgres), región UE, con Row Level Security: cada usuario solo ve lo suyo.
- **Acceso:** con tu cuenta de Google.

> Los datos de alumnos **nunca** van en el repositorio. Solo están en Supabase.

---

## Puesta en marcha (unos 20 minutos, una sola vez)

### 1. Supabase

1. En [supabase.com](https://supabase.com) → **New project**.
   - Nombre: `evaefe`.
   - **Region: Central EU (Frankfurt)** o cualquier región de la UE.
   - Guarda la contraseña de la base de datos en un sitio seguro.
2. **SQL Editor → New query**: pega todo `supabase/schema.sql` y pulsa **Run**. Debe terminar sin errores.
3. **Project Settings → API**: copia
   - `Project URL` → será `VITE_SUPABASE_URL`
   - la clave `anon` / `public` → será `VITE_SUPABASE_ANON_KEY`
   - ⚠️ La clave `service_role` **no la uses nunca** en este proyecto.

### 2. Acceso con Google

1. En [console.cloud.google.com](https://console.cloud.google.com) crea un proyecto (`EvaEfe`).
2. **APIs y servicios → Pantalla de consentimiento de OAuth**: tipo *Externo*, nombre `EvaEfe`, tu correo como soporte y contacto. En *Usuarios de prueba* añade tu correo (o publica la app: con los permisos básicos no hace falta verificación).
3. **Credenciales → Crear credenciales → ID de cliente de OAuth → Aplicación web**.
   - *URI de redireccionamiento autorizados*: `https://TU-PROYECTO.supabase.co/auth/v1/callback`
     (la URL exacta aparece en Supabase → Authentication → Providers → Google).
4. Copia el *ID de cliente* y el *Secreto* en **Supabase → Authentication → Providers → Google** y actívalo.
5. **Supabase → Authentication → URL Configuration**:
   - *Site URL*: `https://TU-USUARIO.github.io/EvaEfe/`
   - *Redirect URLs*: añade `https://TU-USUARIO.github.io/EvaEfe/` y `http://localhost:5173/`

### 3. GitHub

1. Crea el repositorio **EvaEfe** (público) y sube este proyecto:
   ```bash
   git init && git add . && git commit -m "EvaEfe: base"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO/EvaEfe.git
   git push -u origin main
   ```
2. **Settings → Secrets and variables → Actions → New repository secret**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. **Actions → Publicar en GitHub Pages → Run workflow** (o haz cualquier `push`). En un par de minutos estará en `https://TU-USUARIO.github.io/EvaEfe/`.

### 4. Cerrar la puerta

1. Entra en la web con tu cuenta de Google una vez (así se crea tu usuario).
2. **Supabase → Authentication → Sign In / Providers → desactiva "Allow new users to sign up"**. Desde ese momento nadie más puede crearse una cuenta en tu proyecto.
3. Comprueba la seguridad: abre la web en una ventana de incógnito sin iniciar sesión → no debe verse nada. Y desde un terminal:
   ```bash
   curl "https://TU-PROYECTO.supabase.co/rest/v1/alumnos?select=*" -H "apikey: TU_CLAVE_ANON"
   ```
   Debe devolver un error de permisos o `[]`, **nunca** datos.

### 5. Que no se pause en vacaciones

El plan gratuito de Supabase pausa el proyecto tras 7 días sin actividad. El workflow `keepalive.yml` hace una consulta mínima cada 3 días usando los mismos secrets. Si alguna vez se pausara, se reactiva desde el panel de Supabase con los datos intactos.

---

## Trabajar en local

```bash
cp .env.example .env     # y rellena la URL y la clave anon
npm install
npm run dev              # http://localhost:5173
```

## Cómo calcula las notas

| Qué | Regla |
|---|---|
| Rúbrica | media ponderada de los ítems ÷ escala × 10 (con escala 0–5, todo a 3 = 6) |
| Nota directa | el número de 0 a 10 |
| Trabajo compensatorio | su nota sustituye a la del contenido y queda registrado con motivo y descripción |
| Exento | el contenido no cuenta y su peso se reparte entre los demás |
| Test físicos | cada prueba de 0 a 10 con el baremo del curso elegido (columna chico/chica), interpolando entre notas; nota = media de las pruebas no exentas; vacías no cuentan hasta dar el test por terminado (entonces 0); nota a mano por prueba o del test entero |
| NP | cuenta como 0 |
| Nota de evaluación | contenidos de esa evaluación × su peso (en proporción, no hace falta que sumen 100) |
| Nota final | media de las notas **reales** de las evaluaciones |
| Boletín | desde ,5 se sube; en Bachillerato además desde 9,25 es 10 (editable por curso) y se puede cambiar a mano por alumno |

## Estado

- [x] Acceso con Google, base de datos y seguridad
- [x] Cursos, grupos y alumnos (pegar lista desde Rayuela)
- [x] Contenidos por evaluación: rúbricas con ítems y pesos, nota directa, datos que solo se anotan, redondeo por curso
- [x] Poner notas desde el móvil (botones 0–5, trabajo compensatorio, exento, NP, datos anotados)
- [x] Tablas de 1ª, 2ª, 3ª y final con nota real y de boletín, ajustes manuales
- [x] Exportar a Excel (CSV)
- [x] Criterios de evaluación y competencias (supabase/02_criterios.sql)
- [x] Contenido tipo Diario con caras 1–5, asistencia mínima, trabajo y excepciones (supabase/03_diario.sql)
- [x] Ítems de rúbrica que suman o restan puntos por vez, con tope de 10 (supabase/04_items_puntos.sql)
- [x] Repetir pruebas: derecho por regla o a mano, varios intentos, cuenta la mejor/última/media (supabase/05_repeticion.sql)
- [x] Dar por terminado un contenido en cada grupo: los vacíos cuentan 0 (supabase/06_terminados.sql)
- [x] Pasar lista del examen: vino (pendiente de evaluar) / no vino
- [x] Colores por contenido (supabase/07_colores.sql), buscador, tarjetas plegadas y alumnos terminados
- [x] Colores por grupo (supabase/08_color_grupos.sql), portada con resumen y cambio rápido entre grupos del curso
- [x] Importar notas de un cuestionario del aula virtual (Excel de resultados) en contenidos de nota directa
- [x] Diario: días sin cara = 0 opcional, mínimo de asistencia opcional, falta justificada J (supabase/09_diario_opciones.sql)
- [x] Mapa de evaluación por curso y contenidos previstos (supabase/10_previstos.sql)
- [x] Nota directa sin abrir la tarjeta, nombres largos visibles en el móvil y menú «Cursos y grupos» en la cabecera
- [x] Test físicos con baremos de 1.º ESO a 1.º Bach (src/lib/baremos.js), chico/chica en la ficha del alumno, exento por prueba (supabase/11_test_fisicos.sql)
- [x] Informes (pestaña Informes): listado de notas por grupo, informe individual por alumno y resumen estadístico, de varios grupos y cursos a la vez; se elige qué sale (notas, contenidos, criterios, competencias, test físicos, observaciones) y se descarga en PDF (A4) o Excel (una hoja por grupo + resumen). Usa los mismos cálculos que el resto de la app
- [x] Alumno exento de toda la asignatura (Alumnos → «Exenta de la asignatura»): sin nota en ninguna evaluación y fuera de medias, aprobados y estadísticas (supabase/12_exenta_materia.sql)
- [x] Fotos de los alumnos en un almacén privado de Supabase (supabase/13_fotos.sql): una a una (cámara o archivo) o varias/ZIP asignadas por el nombre del archivo; se ven en Alumnos, Poner notas, test y diario
- [ ] Estadísticas por grupo y curso

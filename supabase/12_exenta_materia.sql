-- =====================================================================
-- EvaEfe · alumnos exentos de toda la asignatura
-- Ejecutar UNA vez en Supabase → SQL Editor. Se puede repetir sin problema.
-- No crea tablas: la política RLS "solo lo mio" de alumnos ya lo cubre.
-- =====================================================================

-- true = exento/a de Educación Física todo el curso: sin nota y fuera de medias y estadísticas
alter table public.alumnos add column if not exists exenta_materia boolean not null default false;

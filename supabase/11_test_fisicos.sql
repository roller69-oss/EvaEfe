-- =====================================================================
-- EvaEfe · test físicos
-- Ejecutar UNA vez en Supabase → SQL Editor. Se puede repetir sin problema.
-- No crea tablas: las políticas RLS "solo lo mio" de alumnos y contenidos ya lo cubren.
-- =====================================================================

-- Chico o chica: elige la columna del baremo (vacío = sin indicar)
alter table public.alumnos add column if not exists sexo text check (sexo in ('chico','chica'));

-- Nuevo tipo de contenido
alter table public.contenidos drop constraint if exists contenidos_tipo_check;
alter table public.contenidos add constraint contenidos_tipo_check check (tipo in ('nota','rubrica','diario','test'));

-- Configuración del test: {"baremo": "3ESO", "pruebas": ["lanz","core",...]}
alter table public.contenidos add column if not exists test jsonb not null default '{}';

-- Resultados de cada alumno: calificaciones.valores = {"salto": 167, "pitidos": 5.5, "core": "EX"}
--   "EX" = exento de esa prueba
-- Nota de una prueba puesta a mano: calificaciones.extra.ajustes_prueba = {"salto": 7}
-- Nota del test entero puesta a mano: calificaciones.nota

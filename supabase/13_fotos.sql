-- =====================================================================
-- EvaEfe · fotos de los alumnos
-- Ejecutar UNA vez en Supabase → SQL Editor. Se puede repetir sin problema.
-- Las fotos van a un almacén PRIVADO («fotos»): cada profesor solo puede ver,
-- subir o borrar las de su carpeta (su id de usuario). Nunca hay enlaces públicos:
-- la app pide enlaces temporales que caducan en una hora.
-- =====================================================================

-- Ruta de la foto en el almacén (vacío = sin foto)
alter table public.alumnos add column if not exists foto text;

-- Almacén privado, solo JPEG de hasta 1 MB (la app las reduce antes de subirlas)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

-- Solo lo mío: la primera carpeta de la ruta tiene que ser mi id de usuario
drop policy if exists "fotos: solo lo mio" on storage.objects;
create policy "fotos: solo lo mio" on storage.objects
  for all to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);

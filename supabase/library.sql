-- The library's content: one row per entry on the page. How to edit it: docs/usage.md.
--
-- Run once, whole file, in the Supabase project's SQL Editor. Everything is called library_..., so it
-- can share a project with other tables. No ids, tokens or keys in here: this file is public.
--
-- Afterwards:
--  1. Storage: a PUBLIC bucket called "signs" for the hand-sign images. It needs no policies: files in a
--     public bucket open by address, while listing and uploading stay blocked.
--  2. A long random token for the sync (apps-script/library-sync.js). Only its hash is stored here:
--     insert into library_sync_secret values (encode(sha256(convert_to('THE TOKEN', 'UTF8')), 'hex'));

begin;  -- all or nothing: an error halfway leaves nothing behind

-- the names are the section ids in site/index.html
create type library_type as enum ('setlist', 'break', 'desenho', 'samba_enredo', 'show', 'other');
create type library_status as enum ('draft', 'published', 'hidden');

create table library_schools (name text primary key);  -- a rename here renames it on all entries

create table library_entries (
  id                uuid primary key default gen_random_uuid(),
  -- From YouTube: the sync overwrites these. A row without a video has none of them.
  youtube_id        text unique check (youtube_id ~ '^[A-Za-z0-9_-]{11,}$'),  -- the id, not a link. 11 characters: a video, longer: a playlist
  youtube_kind      text default 'none' check (youtube_kind in ('video', 'playlist', 'unknown', 'none')),  -- as YouTube says, not guessed from the id. unknown: the last sync did not find the id, none: no id. Only for the maintainer
  youtube_title     text,
  youtube_published timestamptz,
  on_youtube        boolean not null default true,  -- seen by the last sync. Only a hint for the maintainer: the page ignores it
  -- From the maintainer: the sync never touches these.
  status            library_status not null default 'draft',
  type              library_type,
  school            text references library_schools (name) on update cascade,
  year              smallint check (year between 1950 and 2100),
  instruments       text[] not null default '{}' check (instruments <@ array[  -- empty: the whole bateria
    'Tamborim', 'Caixa', 'Repinique', 'Surdo 1a', 'Surdo 2a', 'Surdo 3a',
    'Agogô', 'Chocalho', 'Cuíca', 'Timbal', 'Leiten']),  -- same list as INSTRUMENTS in the events app's app.js
  display_name      text,  -- shown instead of the YouTube title
  display_name_en   text,
  display_name_pt   text,  -- Brazilian Portuguese
  sign              text,  -- file name in the bucket "signs", upper/lower case counts
  notes_url         text check (notes_url ~ '^(https://\S+)?$'),
  audio_url         text check (audio_url ~ '^(https://drive\.google\.com/file/d/[A-Za-z0-9_-]{10,}(/\S*)?)?$'),  -- MP3 in Google Drive
  lyrics_url        text check (lyrics_url ~ '^(https://\S+)?$'),  -- PDF. Only on a samba enredo's own entry, not on its breaks
  -- coalesce/'': a cleared cell may be saved as empty text instead of null
  constraint needs_a_name check (coalesce(display_name, '') <> '' or coalesce(youtube_title, '') <> ''),
  constraint needs_type_to_publish check (status <> 'published' or type is not null),
  constraint needs_content_to_publish check (status <> 'published'
    or youtube_id is not null or coalesce(sign, '') <> '' or coalesce(notes_url, '') <> ''
    or coalesce(audio_url, '') <> '' or coalesce(lyrics_url, '') <> '')
);

create table library_sync_secret (token_hash text primary key);  -- sha256, never the token itself

-- Visitors (the role "anon": anyone with the page's public key) may read published entries, nothing else.
alter table library_schools     enable row level security;  -- no policy: no access
alter table library_sync_secret enable row level security;  -- same
alter table library_entries     enable row level security;
revoke all on library_schools, library_sync_secret, library_entries from anon, authenticated;
grant select on library_entries to anon;
-- not on_youtube: YouTube's list can come back short, so only the maintainer takes an entry off the page
create policy "published entries are readable by anyone" on library_entries
  for select to anon using (status = 'published');

-- Called by apps-script/library-sync.js. p_items: every public or unlisted video and playlist of the
-- channel, [{id, kind, title, published}]. New ones become drafts, missing ones only get on_youtube = false
-- and youtube_kind = 'unknown'.
-- Returns the whole table as one JSON list, for the backup (one value: the API's row limit can't cut it off).
-- A token instead of the project's secret key: that key can read and write everything in the project.
create function library_sync(p_token text, p_items jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from library_sync_secret
                 where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')) then
    raise exception 'invalid token';
  end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then
    raise exception 'no items';  -- an empty list would mark the whole library as missing
  end if;
  insert into library_entries (youtube_id, youtube_kind, youtube_title, youtube_published)
  -- distinct: YouTube can repeat an item on two pages of its list. coalesce: an item without an id is refused
  select distinct on (i->>'id') coalesce(i->>'id', ''), coalesce(i->>'kind', 'unknown'), i->>'title', (i->>'published')::timestamptz
  from jsonb_array_elements(p_items) i
  on conflict (youtube_id) do update set
    youtube_kind = excluded.youtube_kind,
    youtube_title = excluded.youtube_title,
    youtube_published = excluded.youtube_published,
    on_youtube = true;
  update library_entries set on_youtube = false, youtube_kind = 'unknown'
  where (on_youtube or youtube_kind is distinct from 'unknown')
    and youtube_id not in (select i->>'id' from jsonb_array_elements(p_items) i);
  update library_entries set youtube_kind = 'none'  -- the maintainer removed the id
  where youtube_id is null and youtube_kind is distinct from 'none';
  return (select jsonb_agg(to_jsonb(e) order by e.id) from library_entries e);
end $$;
revoke execute on function library_sync(text, jsonb) from public, authenticated;
grant execute on function library_sync(text, jsonb) to anon;

commit;

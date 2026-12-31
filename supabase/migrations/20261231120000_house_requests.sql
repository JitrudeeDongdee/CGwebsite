-- "Send us a photo of the house you like": requests from /design, queued for
-- the team to build by hand.
--
-- The photos may show somebody's home, so unlike `catalog` this bucket is
-- PRIVATE: a visitor may add to it, and only staff may look (through short-lived
-- signed links). Safe to re-run; adds only.

create table if not exists public.house_requests (
  -- Made in the browser, because the photos are stored under it first and a
  -- visitor cannot read the row back to learn it.
  id         uuid primary key,
  name       text not null check (char_length(name) between 1 and 120),
  phone      text not null check (char_length(phone) between 6 and 40),
  line_id    text check (char_length(line_id) <= 80),
  storeys    text check (char_length(storeys) <= 20),
  bedrooms   text check (char_length(bedrooms) <= 20),
  bathrooms  text check (char_length(bathrooms) <= 20),
  size       text check (char_length(size) <= 120),
  budget     text check (char_length(budget) <= 120),
  note       text check (char_length(note) <= 2000),
  photos     text[] not null check (cardinality(photos) between 1 and 3),
  status     text not null default 'new' check (status in ('new', 'building', 'done', 'declined')),
  -- The finished house, to send back to the customer.
  house_url  text check (char_length(house_url) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists house_requests_created_at on public.house_requests (created_at desc);

alter table public.house_requests enable row level security;

-- Anyone may ask, but only as a new request with photos of its own.
drop policy if exists house_requests_public_insert on public.house_requests;
create policy house_requests_public_insert on public.house_requests
  for insert to anon, authenticated
  with check (
    status = 'new'
    and house_url is null
    and array_to_string(photos, ',') ~ ('^' || id::text || '/[1-3]\.jpg(,' || id::text || '/[1-3]\.jpg)*$')
  );

drop policy if exists house_requests_staff_read on public.house_requests;
create policy house_requests_staff_read on public.house_requests
  for select to authenticated using (public.is_staff());

drop policy if exists house_requests_staff_update on public.house_requests;
create policy house_requests_staff_update on public.house_requests
  for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- Somebody may ask for their data to be removed (PDPA).
drop policy if exists house_requests_staff_delete on public.house_requests;
create policy house_requests_staff_delete on public.house_requests
  for delete to authenticated using (public.is_staff());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('house-requests', 'house-requests', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "anyone sends house request photos" on storage.objects;
create policy "anyone sends house request photos"
  on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'house-requests'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[1-3]\.jpg$'
  );

drop policy if exists "staff read house request photos" on storage.objects;
create policy "staff read house request photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'house-requests' and public.is_staff());

drop policy if exists "staff delete house request photos" on storage.objects;
create policy "staff delete house request photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'house-requests' and public.is_staff());

-- =====================================================================
-- Farm Tracker - Supabase schema (PostgreSQL), indexes, constraints, RLS
-- Run once in the Supabase SQL Editor (Project > SQL Editor > New query).
-- Safe to re-run: objects use "if not exists" / "create or replace".
-- Mapping to the spec's table list:
--   treatments            = activities (type 'treatment') + activity_animals   (view: treatments)
--   birth_records         = breeding_records (kind 'birth')
--   animal_relationships  = animals.mother_id / father_id                       (view: animal_relationships)
--   farm_staff            = farm_members
--   sync_metadata         = sync_metadata (device sync tracking)
-- =====================================================================
create extension if not exists pgcrypto;
create sequence if not exists change_seq_seq;       -- server-assigned change counter (sync cursor)

-- ---------- identity and membership ----------
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text, display_name text, created_at timestamptz not null default now());

create table if not exists farms (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'My farm', location text, contact text, description text, goals text, achievements text, established date,
  owner jsonb not null default '{}', vet jsonb not null default '{}', settings jsonb not null default '{}',
  version int not null default 1, change_seq bigint not null default nextval('change_seq_seq'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, updated_by uuid, device_id text);

create table if not exists farm_members (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references farms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text, display_name text,
  role text not null check (role in ('owner','vet','worker')),
  perms jsonb not null default '{}',                 -- worker switches: edit_animals, record_health, register_births, view_reports, export
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (farm_id, user_id));
create index if not exists farm_members_user_idx on farm_members(user_id);

create table if not exists invites (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references farms(id) on delete cascade,
  email text not null, display_name text, role text not null check (role in ('vet','worker')), perms jsonb not null default '{}',
  created_at timestamptz not null default now(), unique (farm_id, email));

-- ---------- synced tables (every row carries version, change_seq, soft delete, audit info) ----------
create table if not exists animals (
  id uuid primary key,
  farm_id uuid not null references farms(id) on delete cascade,
  tag_number text not null, tag_normalised text not null,
  species text not null check (species in ('cattle','goat')),
  sex text not null check (sex in ('male','female')),
  breed text not null,
  date_of_birth date, age_is_estimated boolean not null default false,
  mother_id uuid references animals(id), father_id uuid references animals(id),
  castrated boolean not null default false, castration_date date,
  status text not null default 'active' check (status in ('active','sold','deceased','transferred')),
  status_date date, status_reason text,
  origin text not null default 'born_on_farm' check (origin in ('born_on_farm','purchased')),
  acquired_date date, image_path text, notes text default '', birth_weight numeric,
  version int not null default 1, change_seq bigint not null default nextval('change_seq_seq'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, updated_by uuid, device_id text,
  constraint animals_not_own_mother check (mother_id is distinct from id),
  constraint animals_not_own_father check (father_id is distinct from id),
  constraint animals_castrated_male check (not castrated or sex = 'male'));
-- an ear tag is unique among ACTIVE animals of a farm (a tag may be reused after an animal leaves; history stays on the old animal)
create unique index if not exists animals_active_tag_uq on animals (farm_id, tag_normalised) where status = 'active' and deleted_at is null;
create index if not exists animals_farm_idx on animals (farm_id, species, status);
create index if not exists animals_seq_idx on animals (change_seq);
create index if not exists animals_mother_idx on animals (mother_id);

create table if not exists activities (
  id uuid primary key,
  farm_id uuid not null references farms(id) on delete cascade,
  type text not null check (type in ('vaccination','castration','deworming','treatment','weighing','inspection','purchase','sale','death','transfer')),
  date date not null,
  status text not null default 'planned' check (status in ('planned','completed','cancelled')),   -- 'overdue' is calculated
  title text, details jsonb not null default '{}', notes text, performed_by text,
  version int not null default 1, change_seq bigint not null default nextval('change_seq_seq'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, updated_by uuid, device_id text);
create index if not exists activities_farm_idx on activities (farm_id, date);
create index if not exists activities_seq_idx on activities (change_seq);

create table if not exists activity_animals (
  id uuid primary key,
  farm_id uuid not null references farms(id) on delete cascade,
  activity_id uuid not null references activities(id),
  animal_id uuid not null references animals(id),
  weight_kg numeric, dose text, withdrawal_end date, outcome text, notes text,
  version int not null default 1, change_seq bigint not null default nextval('change_seq_seq'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, updated_by uuid, device_id text);
create index if not exists aa_animal_idx on activity_animals (animal_id);
create index if not exists aa_activity_idx on activity_animals (activity_id);
create index if not exists aa_seq_idx on activity_animals (change_seq);

create table if not exists breeding_records (
  id uuid primary key,
  farm_id uuid not null references farms(id) on delete cascade,
  kind text not null check (kind in ('mating','pregnancy','birth')),
  mother_id uuid references animals(id), father_id uuid references animals(id),
  date date, method text, expected_date date, status text, details jsonb not null default '{}', notes text,
  version int not null default 1, change_seq bigint not null default nextval('change_seq_seq'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, updated_by uuid, device_id text);
create index if not exists breeding_farm_idx on breeding_records (farm_id, kind, status);
create index if not exists breeding_seq_idx on breeding_records (change_seq);

create table if not exists tag_history (
  id uuid primary key,
  farm_id uuid not null references farms(id) on delete cascade,
  animal_id uuid not null references animals(id),
  tag_number text, changed_on date,
  version int not null default 1, change_seq bigint not null default nextval('change_seq_seq'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  deleted_at timestamptz, updated_by uuid, device_id text);
create index if not exists tag_history_animal_idx on tag_history (animal_id);
create index if not exists tag_history_seq_idx on tag_history (change_seq);

-- ---------- audit, operation log, device tracking ----------
create table if not exists audit_log (
  id bigserial primary key, farm_id uuid, tbl text, row_id uuid, action text,
  old_values jsonb, new_values jsonb, user_id uuid, user_email text, device_id text, op_id uuid,
  created_at timestamptz not null default now());
create index if not exists audit_row_idx on audit_log (row_id, created_at desc);

create table if not exists applied_ops (op_id uuid primary key, farm_id uuid, user_id uuid, applied_at timestamptz not null default now());
create table if not exists sync_metadata (
  device_id text not null, user_id uuid not null, farm_id uuid, last_seen timestamptz not null default now(), primary key (device_id, user_id));

-- convenience views that match the spec's table names
create or replace view animal_relationships with (security_invoker = true) as
  select farm_id, id as animal_id, mother_id as parent_id, 'mother'::text as relation from animals where mother_id is not null and deleted_at is null
  union all select farm_id, id, father_id, 'father' from animals where father_id is not null and deleted_at is null;
create or replace view treatments with (security_invoker = true) as
  select a.farm_id, a.id as activity_id, x.animal_id, a.date, a.details->>'condition' as condition, a.details->>'medicine' as medicine, x.dose, x.withdrawal_end, a.status
  from activities a join activity_animals x on x.activity_id = a.id where a.type = 'treatment' and a.deleted_at is null and x.deleted_at is null;

-- ---------- permission helpers (used by RLS) ----------
create or replace function is_member(f uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from farm_members m where m.farm_id = f and m.user_id = auth.uid() and m.is_active) $$;

create or replace function is_owner(f uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from farm_members m where m.farm_id = f and m.user_id = auth.uid() and m.is_active and m.role = 'owner') $$;

create or replace function has_perm(f uuid, perm text) returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select case m.role
        when 'owner' then true
        when 'vet' then perm in ('view','edit_animals','record_health','register_births','view_reports','export')
        else perm = 'view' or coalesce((m.perms ->> perm)::boolean, false) end
      from farm_members m where m.farm_id = f and m.user_id = auth.uid() and m.is_active limit 1), false) $$;

-- ---------- triggers: server-managed columns, integrity, audit ----------
create or replace function ft_row_meta() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1; new.created_at := coalesce(new.created_at, now());
  else
    new.version := old.version + 1; new.id := old.id; new.created_at := old.created_at;
  end if;
  new.change_seq := nextval('change_seq_seq'); new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;

create or replace function ft_lock_farm() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.farm_id <> old.farm_id then raise exception 'A record cannot move to another farm'; end if;
  return new;
end $$;

create or replace function animals_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare m record; allowed jsonb;
begin
  new.tag_normalised := upper(regexp_replace(trim(new.tag_number), '\s+', ' ', 'g'));
  if tg_op = 'UPDATE' then
    if new.status is distinct from old.status and not is_owner(new.farm_id) then
      raise exception 'Only the farm owner can change an animal''s status' using errcode = '42501';
    end if;
    if new.deleted_at is not null and old.deleted_at is null and not is_owner(new.farm_id) then
      raise exception 'Only the farm owner can archive records' using errcode = '42501';
    end if;
  end if;
  if new.mother_id is not null then
    select sex, species, farm_id into m from animals where id = new.mother_id;
    if not found or m.sex <> 'female' or m.species <> new.species or m.farm_id <> new.farm_id then raise exception 'The mother must be a female of the same species in this farm'; end if;
  end if;
  if new.father_id is not null then
    select sex, species, farm_id into m from animals where id = new.father_id;
    if not found or m.sex <> 'male' or m.species <> new.species or m.farm_id <> new.farm_id then raise exception 'The father must be a male of the same species in this farm'; end if;
  end if;
  -- breed must belong to the species list (defaults, or the farm's own list in farms.settings.breeds)
  allowed := coalesce((select settings -> 'breeds' -> new.species from farms where id = new.farm_id),
                      case new.species when 'cattle' then '["Local","Ankole","Boran"]'::jsonb else '["Local","Mubende","Boer"]'::jsonb end);
  if not (allowed ? new.breed) then raise exception 'Breed "%" is not in the % list', new.breed, new.species; end if;
  if new.date_of_birth is not null and new.date_of_birth > current_date + 1 then raise exception 'Date of birth cannot be in the future'; end if;
  if new.status_date is not null and new.date_of_birth is not null and new.status_date < new.date_of_birth then raise exception 'The exit date cannot be before the date of birth'; end if;
  return new;
end $$;

create or replace function activities_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.type in ('sale','death','transfer') and not is_owner(new.farm_id) then raise exception 'Only the farm owner can record sales, deaths and transfers' using errcode = '42501'; end if;
  return new;
end $$;

create or replace function ft_audit() returns trigger language plpgsql security definer set search_path = public as $$
declare fid uuid; o jsonb := '{}'; n jsonb := '{}'; k text; ov jsonb; nv jsonb;
  noise text[] := array['version','change_seq','updated_at','updated_by','device_id'];
begin
  nv := to_jsonb(new); fid := case when tg_table_name = 'farms' then new.id else (nv ->> 'farm_id')::uuid end;
  if tg_op = 'UPDATE' then
    ov := to_jsonb(old);
    for k in select jsonb_object_keys(nv) loop
      if k <> all(noise) and (nv -> k) is distinct from (ov -> k) then o := o || jsonb_build_object(k, ov -> k); n := n || jsonb_build_object(k, nv -> k); end if;
    end loop;
  else n := nv - noise;
  end if;
  insert into audit_log (farm_id, tbl, row_id, action, old_values, new_values, user_id, user_email, device_id, op_id)
  values (fid, tg_table_name, new.id, lower(tg_op), nullif(o, '{}'), n, auth.uid(), (select email from auth.users where id = auth.uid()),
          nullif(current_setting('app.device_id', true), ''), nullif(current_setting('app.op_id', true), '')::uuid);
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['farms','animals','activities','activity_animals','breeding_records','tag_history'] loop
    execute format('drop trigger if exists %1$s_meta on %1$s', t);
    execute format('create trigger %1$s_meta before insert or update on %1$s for each row execute function ft_row_meta()', t);
    execute format('drop trigger if exists %1$s_audit on %1$s', t);
    execute format('create trigger %1$s_audit after insert or update on %1$s for each row execute function ft_audit()', t);
    if t <> 'farms' then
      execute format('drop trigger if exists %1$s_lock on %1$s', t);
      execute format('create trigger %1$s_lock before update on %1$s for each row execute function ft_lock_farm()', t);
    end if;
  end loop;
end $$;
drop trigger if exists animals_guard_t on animals;
create trigger animals_guard_t before insert or update on animals for each row execute function animals_guard();
drop trigger if exists activities_guard_t on activities;
create trigger activities_guard_t before insert or update on activities for each row execute function activities_guard();

-- ---------- row level security: the real enforcement of permissions ----------
alter table profiles enable row level security;       alter table farms enable row level security;
alter table farm_members enable row level security;   alter table invites enable row level security;
alter table animals enable row level security;        alter table activities enable row level security;
alter table activity_animals enable row level security; alter table breeding_records enable row level security;
alter table tag_history enable row level security;    alter table audit_log enable row level security;
alter table applied_ops enable row level security;    alter table sync_metadata enable row level security;

drop policy if exists profiles_self on profiles;        create policy profiles_self on profiles for select using (id = auth.uid());
drop policy if exists profiles_upd on profiles;         create policy profiles_upd on profiles for update using (id = auth.uid());

drop policy if exists farms_select on farms;            create policy farms_select on farms for select using (is_member(id));
drop policy if exists farms_update on farms;            create policy farms_update on farms for update using (is_owner(id)) with check (is_owner(id));
-- farms are created through create_farm() only; nobody can delete a farm from the app

drop policy if exists members_select on farm_members;   create policy members_select on farm_members for select using (user_id = auth.uid() or is_owner(farm_id));
drop policy if exists members_update on farm_members;   create policy members_update on farm_members for update using (is_owner(farm_id) and role <> 'owner') with check (is_owner(farm_id) and role in ('vet','worker'));
drop policy if exists invites_select on invites;        create policy invites_select on invites for select using (is_owner(farm_id));

do $$ declare t text; perm text; cond text; begin
  foreach t in array array['animals','activities','activity_animals','breeding_records','tag_history'] loop
    cond := case t
      when 'breeding_records' then 'has_perm(farm_id, ''register_births'')'
      when 'animals' then 'has_perm(farm_id, ''edit_animals'')'
      when 'tag_history' then 'has_perm(farm_id, ''edit_animals'')'
      else '(has_perm(farm_id, ''record_health'') or has_perm(farm_id, ''edit_animals''))' end;
    execute format('drop policy if exists %1$s_select on %1$s', t);
    execute format('create policy %1$s_select on %1$s for select using (is_member(farm_id))', t);
    execute format('drop policy if exists %1$s_insert on %1$s', t);
    execute format('create policy %1$s_insert on %1$s for insert with check (%2$s)', t, cond);
    execute format('drop policy if exists %1$s_update on %1$s', t);
    execute format('create policy %1$s_update on %1$s for update using (%2$s) with check (%2$s)', t, cond);
    -- no DELETE policy on purpose: records are archived (deleted_at / status), never erased
  end loop;
end $$;

drop policy if exists audit_select on audit_log;        create policy audit_select on audit_log for select using (is_member(farm_id));
drop policy if exists ops_all on applied_ops;           create policy ops_all on applied_ops for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists devices_all on sync_metadata;     create policy devices_all on sync_metadata for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- PostgREST table/sequence privileges are separate from RLS. These explicit grants
-- prevent fresh Supabase projects from failing with 401/403 despite correct policies.
grant usage on schema public to anon, authenticated;
grant select on farms to anon; -- RLS (farms_select) returns no farm rows to unauthenticated visitors
grant select, update on profiles to authenticated;
grant select, update on farms to authenticated;
grant select, update on farm_members to authenticated;
grant select on invites to authenticated;
grant select, insert, update on animals, activities, activity_animals, breeding_records, tag_history to authenticated;
grant select on audit_log to authenticated;
grant select, insert, update on applied_ops, sync_metadata to authenticated;
grant select on animal_relationships, treatments to authenticated;
grant usage, select on sequence change_seq_seq to authenticated;

-- ---------- create a farm (first owner) ----------
create or replace function create_farm(p_name text) returns jsonb language plpgsql security definer set search_path = public as $$
declare f farms; em text;
begin
  if auth.uid() is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if exists (select 1 from farm_members where user_id = auth.uid() and is_active) then raise exception 'You already belong to a farm'; end if;
  select email into em from auth.users where id = auth.uid();
  insert into farms (name) values (coalesce(nullif(trim(p_name), ''), 'My farm')) returning * into f;
  insert into farm_members (farm_id, user_id, email, display_name, role) values (f.id, auth.uid(), em, split_part(em, '@', 1), 'owner');
  return to_jsonb(f);
end $$;

-- ---------- invitations: membership is attached when the invited person's account appears ----------
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, display_name) values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))) on conflict do nothing;
  insert into farm_members (farm_id, user_id, email, display_name, role, perms)
    select i.farm_id, new.id, new.email, coalesce(i.display_name, split_part(new.email, '@', 1)), i.role, i.perms from invites i where lower(i.email) = lower(new.email)
    on conflict do nothing;
  delete from invites where lower(email) = lower(new.email);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- used by the invite-staff Edge Function when the person already has an account (service role only)
create or replace function add_member_by_email(p_farm uuid, p_email text, p_name text, p_role text, p_perms jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  select id into u from auth.users where lower(email) = lower(p_email);
  if u is null then raise exception 'No account for that email'; end if;
  insert into farm_members (farm_id, user_id, email, display_name, role, perms) values (p_farm, u, p_email, p_name, p_role, coalesce(p_perms, '{}'))
  on conflict (farm_id, user_id) do update set role = excluded.role, perms = excluded.perms, is_active = true;
end $$;
revoke all on function add_member_by_email(uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function add_member_by_email(uuid, text, text, text, jsonb) to service_role;

-- ---------- apply_op: the single entry point the sync engine uses ----------
-- Runs as the calling user, so every RLS policy and trigger above applies.
-- Returns {status: applied|duplicate|conflict|duplicate_tag|denied|invalid|missing, row, fields, error}
create or replace function apply_op(p jsonb) returns jsonb language plpgsql as $$
declare
  t text := p ->> 'tbl'; rid uuid := (p ->> 'row_id')::uuid; opid uuid := (p ->> 'id')::uuid; kind text := p ->> 'kind';
  patch jsonb := coalesce(p -> 'patch', '{}'::jsonb); base jsonb := coalesce(p -> 'base', '{}'::jsonb);
  cur jsonb; r jsonb; cols text; sets text; fid uuid; k text; conf text[] := '{}';
  allowed text[] := array['farms','animals','activities','activity_animals','breeding_records','tag_history'];
  skip text[] := array['id','change_seq','version','updated_at','created_at','farm_id'];
begin
  if auth.uid() is null then return jsonb_build_object('status', 'denied', 'error', 'Not signed in'); end if;
  if not (t = any (allowed)) then return jsonb_build_object('status', 'invalid', 'error', 'Unknown table'); end if;
  perform set_config('app.op_id', opid::text, true);
  perform set_config('app.device_id', coalesce(p ->> 'device_id', ''), true);

  -- idempotency: an operation ID is applied at most once
  if exists (select 1 from applied_ops where op_id = opid) then
    execute format('select to_jsonb(x) from %I x where id = $1', t) into cur using rid;
    return jsonb_build_object('status', 'duplicate', 'row', cur);
  end if;

  begin
    execute format('select to_jsonb(x) from %I x where id = $1 %s', t, case when kind = 'insert' then '' else 'for update' end) into cur using rid;

    if kind = 'insert' then
      if cur is not null then   -- same row id already exists: treat as already applied
        insert into applied_ops (op_id, farm_id, user_id) values (opid, case when t = 'farms' then rid else (cur ->> 'farm_id')::uuid end, auth.uid());
        return jsonb_build_object('status', 'duplicate', 'row', cur);
      end if;
      select string_agg(format('%I', c.column_name), ',') into cols from information_schema.columns c
        where c.table_schema = 'public' and c.table_name = t and patch ? c.column_name and c.column_name not in ('change_seq', 'version', 'updated_at');
      execute format('insert into %I (%s) select %s from jsonb_populate_record(null::%I, $1) returning to_jsonb(%I)', t, cols, cols, t, t) into r using patch;

    elsif kind = 'update' then
      if cur is null then return jsonb_build_object('status', 'missing', 'error', 'Record not found or no access'); end if;
      -- field-level conflict detection: a patched field that changed on the server since the client's base value
      if (cur ->> 'version')::int <> (p ->> 'base_version')::int then
        for k in select jsonb_object_keys(patch) loop
          if base ? k and (cur -> k) is distinct from (base -> k) then conf := conf || k; end if;
        end loop;
        if cardinality(conf) > 0 then return jsonb_build_object('status', 'conflict', 'row', cur, 'fields', to_jsonb(conf)); end if;
      end if;
      if cur ->> 'deleted_at' is not null and not (patch ? 'deleted_at') then
        return jsonb_build_object('status', 'conflict', 'row', cur, 'fields', to_jsonb(array['deleted_at']));
      end if;
      select string_agg(format('%I = r.%I', c.column_name, c.column_name), ', ') into sets from information_schema.columns c
        where c.table_schema = 'public' and c.table_name = t and patch ? c.column_name and c.column_name <> all (skip);
      if sets is null then r := cur;
      else execute format('update %I x set %s from jsonb_populate_record(null::%I, $1) r where x.id = $2 returning to_jsonb(x)', t, sets, t) into r using patch, rid;
      end if;
    else
      return jsonb_build_object('status', 'invalid', 'error', 'Unknown operation');
    end if;

    if r is null then return jsonb_build_object('status', 'denied', 'error', 'No permission or record not found'); end if;
    fid := case when t = 'farms' then rid else (r ->> 'farm_id')::uuid end;
    insert into applied_ops (op_id, farm_id, user_id) values (opid, fid, auth.uid());
    insert into sync_metadata (device_id, user_id, farm_id) values (coalesce(p ->> 'device_id', 'unknown'), auth.uid(), fid)
      on conflict (device_id, user_id) do update set last_seen = now(), farm_id = excluded.farm_id;
    return jsonb_build_object('status', 'applied', 'row', r);

  exception
    when unique_violation then
      if t = 'animals' then   -- same ear tag registered on another device: hold it back for a deliberate choice
        select to_jsonb(a) into cur from animals a where a.farm_id = (patch ->> 'farm_id')::uuid and a.status = 'active' and a.deleted_at is null
          and a.tag_normalised = upper(regexp_replace(trim(patch ->> 'tag_number'), '\s+', ' ', 'g')) and a.id <> rid limit 1;
        if cur is not null then return jsonb_build_object('status', 'duplicate_tag', 'row', cur); end if;
      end if;
      return jsonb_build_object('status', 'invalid', 'error', sqlerrm);
    when insufficient_privilege then return jsonb_build_object('status', 'denied', 'error', sqlerrm);
    when others then return jsonb_build_object('status', 'invalid', 'error', sqlerrm);
  end;
end $$;
grant execute on function apply_op(jsonb) to authenticated;
grant execute on function create_farm(text) to authenticated;
grant execute on function is_owner(uuid) to authenticated;

-- ---------- photo storage (private bucket; first folder = farm id) ----------
insert into storage.buckets (id, name, public) values ('animal-photos', 'animal-photos', false) on conflict (id) do nothing;
drop policy if exists photos_select on storage.objects;
create policy photos_select on storage.objects for select using (bucket_id = 'animal-photos' and is_member(((storage.foldername(name))[1])::uuid));
drop policy if exists photos_insert on storage.objects;
create policy photos_insert on storage.objects for insert with check (bucket_id = 'animal-photos' and has_perm(((storage.foldername(name))[1])::uuid, 'edit_animals'));
drop policy if exists photos_update on storage.objects;
create policy photos_update on storage.objects for update using (bucket_id = 'animal-photos' and has_perm(((storage.foldername(name))[1])::uuid, 'edit_animals'));

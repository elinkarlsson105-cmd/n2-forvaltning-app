-- Besiktningar i N2-appen. Lägger bara till nytt; inga befintliga tabeller, regler eller funktioner ändras.

-- Vilka inloggade som får se och göra besiktningar. Protokollen innehåller uppgifter om
-- enskilda boende, så det räcker inte att ha ett konto i N2-appen.
create table public.besiktning_behoriga (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tillagd timestamptz not null default now()
);
alter table public.besiktning_behoriga enable row level security;
create policy "Se sin egen behörighet" on public.besiktning_behoriga
  for select to authenticated using (user_id = (select auth.uid()));

-- Hela besiktningen ligger i data. Kolumnerna under räknas fram ur den och används för listor och sökning.
create table public.besiktningar (
  id text primary key check (id ~ '^[a-z0-9]{6,32}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  andrad bigint not null,
  typ text generated always as (data->>'typ') stored,
  status text generated always as (data->>'status') stored,
  protokollnr text generated always as (data->'u'->>'nr') stored,
  property_id text generated always as (data->'u'->>'property_id') stored,
  forening text generated always as (data->'u'->>'forening') stored,
  adress text generated always as (data->'u'->>'adress') stored,
  lagenhet text generated always as (data->'u'->>'lgh') stored,
  tillsynsdatum text generated always as (data->'u'->>'datum') stored,
  order_id text generated always as (data->>'order_id') stored,
  skapad_av uuid default auth.uid() references auth.users(id) on delete set null,
  skapad timestamptz not null default now(),
  uppdaterad timestamptz not null default now(),
  constraint besiktningar_status check ((data->>'status') in ('pagar', 'klar'))
);
create index besiktningar_property on public.besiktningar (property_id);
create index besiktningar_skapad_av on public.besiktningar (skapad_av);
alter table public.besiktningar enable row level security;
create policy "Behöriga hanterar besiktningar" on public.besiktningar
  for all to authenticated
  using (exists (select 1 from public.besiktning_behoriga b where b.user_id = (select auth.uid())))
  with check (exists (select 1 from public.besiktning_behoriga b where b.user_id = (select auth.uid())));

-- En telefon som legat utan täckning får inte skriva över en nyare version.
create function public.besiktning_behall_nyaste() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.andrad < old.andrad then return null; end if;
  new.uppdaterad := now();
  new.skapad := old.skapad;
  new.skapad_av := old.skapad_av;
  return new;
end $$;
create trigger besiktning_behall_nyaste before update on public.besiktningar
  for each row execute function public.besiktning_behall_nyaste();

-- Föreningar och pågående ordrar, hämtade ur N2-appens journal.
create function public.besiktning_underlag() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'behorig', exists (select 1 from public.besiktning_behoriga b where b.user_id = auth.uid()),
    'foreningar', coalesce((
      select jsonb_agg(jsonb_build_object('id', p->>'id', 'namn', p->>'name', 'adress', p->>'address') order by p->>'name')
      from public.fonsterkort_state s, jsonb_array_elements(s.data->'properties') p where s.id = 'shared'), '[]'::jsonb),
    'ordrar', coalesce((
      select jsonb_agg(jsonb_build_object('id', o->>'id', 'nr', o->'orderNumber', 'titel', o->>'title', 'property_id', o->>'propertyId') order by (o->>'orderNumber')::int desc)
      from public.fonsterkort_state s, jsonb_array_elements(s.data->'billableOrders') o
      where s.id = 'shared' and coalesce(o->>'status', '') <> 'Klar' and not coalesce((o->>'cancelled')::boolean, false)), '[]'::jsonb))
$$;

-- Lägger besiktningens arbetstid som en vanlig tidrad på en pågående order i N2-appen.
-- Samma besiktning ger alltid samma tidrad, så ett nytt tryck rättar timmarna i stället för att dubbla dem.
create function public.besiktning_registrera_tid(p_besiktning text, p_order text, p_datum date, p_timmar numeric, p_notering text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_data jsonb; v_order jsonb; v_rad jsonb; v_id text := 'bes-' || p_besiktning; v_rader jsonb;
begin
  if not exists (select 1 from public.besiktningar where id = p_besiktning) then raise exception 'Besiktningen är inte sparad än'; end if;
  if p_timmar is null or p_timmar <= 0 or p_timmar > 24 then raise exception 'Ange en tid mellan 0 och 24 timmar'; end if;
  select data into v_data from public.fonsterkort_state where id = 'shared' for update;
  select o into v_order from jsonb_array_elements(v_data->'billableOrders') o where o->>'id' = p_order;
  if v_order is null then raise exception 'Ordern finns inte i N2-appen'; end if;
  if v_order->>'status' = 'Klar' or coalesce((v_order->>'cancelled')::boolean, false) then raise exception 'Ordern är klarmarkerad eller makulerad'; end if;
  v_rader := coalesce(v_data->'billableTimeEntries', '[]'::jsonb);
  select r into v_rad from jsonb_array_elements(v_rader) r where r->>'id' = v_id;
  if v_rad->>'invoicedInBasisId' is not null then raise exception 'Tiden är redan med i ett faktureringsunderlag'; end if;
  select coalesce(jsonb_agg(r order by n), '[]'::jsonb) into v_rader
    from jsonb_array_elements(v_rader) with ordinality t(r, n) where r->>'id' is distinct from v_id;
  v_rad := jsonb_build_object('id', v_id, 'orderId', p_order, 'date', p_datum::text, 'hours', p_timmar,
    'note', left(coalesce(p_notering, ''), 500), 'registeredBy', coalesce(auth.jwt()->>'email', 'Okänd'), 'invoicedInBasisId', null);
  -- Samma flagga som hemsidans felanmälan: annars skulle skyddet tro att N2-appen redan
  -- har läst in nya felanmälningar och sluta vakta dem.
  perform set_config('n2.fran_hemsida', '1', true);
  update public.fonsterkort_state set data = jsonb_set(data, '{billableTimeEntries}', v_rader || v_rad), updated_at = now() where id = 'shared';
  return jsonb_build_object('ok', true, 'orderNumber', v_order->'orderNumber');
end $$;

revoke all on public.besiktningar, public.besiktning_behoriga from anon, authenticated;
grant select, insert, update, delete on public.besiktningar to authenticated;
grant select on public.besiktning_behoriga to authenticated;
revoke execute on function public.besiktning_underlag(), public.besiktning_registrera_tid(text, text, date, numeric, text), public.besiktning_behall_nyaste() from public, anon, authenticated;
grant execute on function public.besiktning_underlag(), public.besiktning_registrera_tid(text, text, date, numeric, text) to authenticated;

-- Foton: privat lagring, en mapp per besiktning.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('besiktningsfoton', 'besiktningsfoton', false, 5242880, array['image/jpeg']);
create policy "Behöriga hanterar besiktningsfoton" on storage.objects
  for all to authenticated
  using (bucket_id = 'besiktningsfoton' and exists (select 1 from public.besiktning_behoriga b where b.user_id = (select auth.uid())))
  with check (bucket_id = 'besiktningsfoton' and exists (select 1 from public.besiktning_behoriga b where b.user_id = (select auth.uid())));

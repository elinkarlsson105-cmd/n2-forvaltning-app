-- N2-appen: tabellen för journalen och reglerna för vem som kommer åt den.
--
-- Reglerna är de som gäller i Supabase: bara inloggade kan läsa och skriva.
-- Filen går att köra igen utan att journalen ändras. Finns de gamla öppna
-- reglerna kvar någonstans tas de bort.
--
-- Hemsidans felanmälan, Tillsyner och dokumentlagringen har egna tabeller,
-- funktioner och regler i Supabase, och de finns inte i den här filen.

begin;

create table if not exists public.fonsterkort_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.fonsterkort_state enable row level security;

-- Gamla regler som släppte in alla utan inloggning.
drop policy if exists "Alla kan läsa delad journal" on public.fonsterkort_state;
drop policy if exists "Alla kan skriva delad journal" on public.fonsterkort_state;
drop policy if exists "Alla kan uppdatera delad journal" on public.fonsterkort_state;

drop policy if exists "Inloggade kan läsa delad journal" on public.fonsterkort_state;
create policy "Inloggade kan läsa delad journal"
  on public.fonsterkort_state for select
  using (auth.role() = 'authenticated');

drop policy if exists "Inloggade kan skriva delad journal" on public.fonsterkort_state;
create policy "Inloggade kan skriva delad journal"
  on public.fonsterkort_state for insert
  with check (auth.role() = 'authenticated');

drop policy if exists "Inloggade kan uppdatera delad journal" on public.fonsterkort_state;
create policy "Inloggade kan uppdatera delad journal"
  on public.fonsterkort_state for update
  using (auth.role() = 'authenticated');

-- Startraden som appen läser och skriver till. Finns den redan ändras den inte.
insert into public.fonsterkort_state (id, data)
values ('shared', '{
  "properties": [],
  "tasks": [],
  "checklistTemplates": [],
  "checklistRuns": [],
  "issues": [],
  "billableOrders": [],
  "billableTimeEntries": [],
  "invoiceBasis": []
}'::jsonb)
on conflict (id) do nothing;

commit;

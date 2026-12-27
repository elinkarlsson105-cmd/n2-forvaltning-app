-- Körs när en besiktning klarmarkeras. Skapar en order i N2-appen om ingen är vald, och lägger timmarna på ordern.
-- Ordern får ett id som hör till besiktningen, så en ny klarmarkering ger aldrig en andra order.
create function public.besiktning_klarmarkerad(p_besiktning text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  b jsonb; v_data jsonb; v_order jsonb; v_id text; v_nr int; v_timmar numeric;
  v_idag text := to_char(now() at time zone 'Europe/Stockholm', 'YYYY-MM-DD');
  v_av text := coalesce(auth.jwt()->>'email', 'Okänd');
begin
  select data into b from public.besiktningar where id = p_besiktning;
  if b is null then raise exception 'Besiktningen är inte sparad än'; end if;
  if b->>'status' <> 'klar' then raise exception 'Besiktningen är inte klarmarkerad'; end if;
  v_timmar := coalesce(nullif(b->'tid'->>'timmar', '')::numeric, 0);
  v_id := coalesce(nullif(b->>'order_id', ''), 'bes-' || p_besiktning);

  select data into v_data from public.fonsterkort_state where id = 'shared' for update;
  select o into v_order from jsonb_array_elements(v_data->'billableOrders') o where o->>'id' = v_id;

  if v_order is null then
    if v_id <> 'bes-' || p_besiktning then raise exception 'Ordern finns inte längre i N2-appen'; end if;
    if not exists (select 1 from jsonb_array_elements(v_data->'properties') p where p->>'id' = b->'u'->>'property_id') then
      raise exception 'Föreningen finns inte i N2-appen, så ingen order skapades';
    end if;
    select greatest(coalesce((v_data->>'nextOrderNumber')::int, 1), coalesce(max((o->>'orderNumber')::int), 0) + 1)
      into v_nr from jsonb_array_elements(coalesce(v_data->'billableOrders', '[]'::jsonb)) o;
    v_order := jsonb_build_object(
      'id', v_id, 'type', 'tillaggstjanst', 'status', 'Pågår', 'orderNumber', v_nr,
      'title', left(concat_ws(' ', 'Överlåtelsetillsyn', 'lgh ' || nullif(b->'u'->>'lgh', '')), 60),
      'description', left(concat_ws(', ', 'Protokoll ' || nullif(b->'u'->>'nr', ''), nullif(b->'u'->>'adress', '')), 500),
      'propertyId', b->'u'->>'property_id',
      'priceCategory', case when b->>'pris' = 'FA' then 'FA' else 'TEK' end,
      'reportedDate', coalesce(nullif(b->'u'->>'datum', ''), v_idag), 'createdAt', v_idag, 'createdBy', v_av, 'completedAt', null,
      'billCount', 0, 'billInvoicedInBasisId', null,
      'cancelled', false, 'cancelledAt', null, 'cancelledBy', null, 'cancelledReason', null,
      'reporterName', '', 'reporterContact', '', 'reporterAddress', '',
      'logg', jsonb_build_array(jsonb_build_object('datum', v_idag, 'av', v_av, 'handelse', 'Skapad från besiktning')));
    -- samma flagga som hemsidans felanmälan, se besiktning_registrera_tid
    perform set_config('n2.fran_hemsida', '1', true);
    update public.fonsterkort_state
       set data = jsonb_set(jsonb_set(data, '{billableOrders}', coalesce(data->'billableOrders', '[]'::jsonb) || v_order), '{nextOrderNumber}', to_jsonb(v_nr + 1)),
           updated_at = now()
     where id = 'shared';
  end if;

  if v_timmar > 0 then
    perform public.besiktning_registrera_tid(p_besiktning, v_id, coalesce(nullif(b->'u'->>'datum', ''), v_idag)::date, v_timmar,
      concat_ws(' ', 'Överlåtelsetillsyn', 'lgh ' || nullif(b->'u'->>'lgh', '') || ',', 'protokoll', b->'u'->>'nr'));
  end if;
  return jsonb_build_object('order_id', v_id, 'orderNumber', v_order->'orderNumber', 'timmar', v_timmar);
end $$;
revoke execute on function public.besiktning_klarmarkerad(text) from public, anon, authenticated;
grant execute on function public.besiktning_klarmarkerad(text) to authenticated;

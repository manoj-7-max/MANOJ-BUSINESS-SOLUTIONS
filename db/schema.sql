-- MBS-only additions in the existing authorized Supabase project.
-- Does not modify existing Royal Blocks tables, policies, auth configuration, or permissions.
begin;
create schema mbs_private;
revoke all on schema mbs_private from public,anon,authenticated;
grant usage on schema mbs_private to authenticated;
create table mbs_private.owners(user_id uuid primary key references auth.users(id) on delete cascade);
revoke all on mbs_private.owners from public,anon,authenticated;
create table public.mbs_invoice_series(fy text primary key check(fy ~ '^[0-9]{2}-[0-9]{2}$'),next_number integer not null check(next_number between 1 and 1000000));
create table public.mbs_invoices(request_id uuid primary key,invoice_number text not null unique,invoice_date date not null,fy text not null,payload jsonb not null,created_at timestamptz not null default now());
alter table public.mbs_invoice_series enable row level security;
alter table public.mbs_invoices enable row level security;
revoke all on public.mbs_invoice_series,public.mbs_invoices from public,anon,authenticated;
grant select on public.mbs_invoice_series,public.mbs_invoices to authenticated;
create function mbs_private.is_owner() returns boolean language sql stable security definer set search_path = '' as $$
select auth.uid() is not null and exists(select 1 from mbs_private.owners o join auth.users u on u.id=o.user_id where o.user_id=auth.uid() and u.email_confirmed_at is not null)
$$;
revoke all on function mbs_private.is_owner() from public,anon,authenticated;
grant execute on function mbs_private.is_owner() to authenticated;
create policy mbs_owner_read_series on public.mbs_invoice_series for select to authenticated using ((select mbs_private.is_owner()));
create policy mbs_owner_read_invoices on public.mbs_invoices for select to authenticated using ((select mbs_private.is_owner()));
create function public.mbs_is_owner() returns boolean language sql stable security invoker set search_path='' as $$ select mbs_private.is_owner() $$;
revoke all on function public.mbs_is_owner() from public,anon,authenticated;
grant execute on function public.mbs_is_owner() to authenticated;
create function mbs_private.issue_invoice(p_request_id uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_fy text:=p_payload->>'fy'; v_date date:=(p_payload->>'date')::date; v_no integer; v_num text; v_existing public.mbs_invoices%rowtype; v_expected_fy text;
begin
  if not mbs_private.is_owner() then raise exception 'MBS access denied' using errcode='42501'; end if;
  v_expected_fy:=to_char(v_date - interval '3 months','YY')||'-'||to_char(v_date + interval '9 months','YY');
  if v_fy is distinct from v_expected_fy or v_date>(now() at time zone 'Asia/Kolkata')::date then raise exception 'Invalid financial year or date'; end if;
  if jsonb_typeof(p_payload->'lines') is distinct from 'array' or coalesce(jsonb_array_length(p_payload->'lines'),0)<1 then raise exception 'Missing line items'; end if;
  if (p_payload->>'total')::numeric is distinct from (p_payload->>'taxable')::numeric + (p_payload->>'cgst')::numeric + (p_payload->>'sgst')::numeric + (p_payload->>'igst')::numeric + (p_payload->>'roundoff')::numeric then raise exception 'Unbalanced invoice'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
  select * into v_existing from public.mbs_invoices where request_id=p_request_id;
  if found then
     if v_existing.payload<>p_payload then raise exception 'Request payload changed'; end if;
     return to_jsonb(v_existing);
  end if;
  insert into public.mbs_invoice_series values(v_fy,1) on conflict do nothing;
  update public.mbs_invoice_series set next_number=next_number+1 where fy=v_fy and next_number<=999999 returning next_number-1 into v_no;
  if not found then raise exception 'Series exhausted'; end if;
  v_num:='MBS/'||v_fy||'/'||lpad(v_no::text,greatest(3,length(v_no::text)),'0');
  insert into public.mbs_invoices(request_id,invoice_number,invoice_date,fy,payload) values(p_request_id,v_num,v_date,v_fy,p_payload) returning * into v_existing;
  return to_jsonb(v_existing);
end
$$;
revoke all on function mbs_private.issue_invoice(uuid,jsonb) from public,anon,authenticated;
grant execute on function mbs_private.issue_invoice(uuid,jsonb) to authenticated;
create function public.mbs_issue_invoice(p_request_id uuid,p_payload jsonb) returns jsonb language sql security invoker set search_path='' as $$select mbs_private.issue_invoice(p_request_id,p_payload)$$;
revoke all on function public.mbs_issue_invoice(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.mbs_issue_invoice(uuid,jsonb) to authenticated;
insert into public.mbs_invoice_series(fy,next_number) values('26-27',1);
-- Register only the verified new MBS Auth user (not an existing Royal Blocks user):
-- insert into mbs_private.owners(user_id) select id from auth.users where id = '<verified MBS account UUID>'::uuid and email_confirmed_at is not null;
commit;

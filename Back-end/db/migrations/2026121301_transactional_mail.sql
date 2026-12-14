-- Apply once as the Supabase project owner. No backfill of previous bookings.
-- Prior booking trigger: bookings_updated_at BEFORE UPDATE FOR EACH ROW EXECUTE FUNCTION set_updated_at().
begin;
set local lock_timeout = '3s';
create schema sportgo_mail;
revoke all on schema sportgo_mail from public,anon,authenticated;
create table sportgo_mail.outbox (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null,
 kind text not null check(kind in ('booking','payment','host','cancel')),
 recipient text not null, reference text not null, venue text not null,
 schedule text not null, amount numeric not null,
 state text not null default 'queued' check(state in ('queued','sending','accepted','failed','blocked')),
 created_at timestamptz not null default now(), due_at timestamptz not null default now(),
 attempts int not null default 0, provider_id text, last_result text, accepted_at timestamptz,
 unique(booking_id,kind)
);
revoke all on sportgo_mail.outbox from public,anon,authenticated;
alter table sportgo_mail.outbox enable row level security;
create index outbox_due on sportgo_mail.outbox(due_at) where state in ('queued','sending');

create function sportgo_mail.on_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  times text;
  location_name text;
  owner_id uuid;
begin
  select string_agg(i.court_name || ' · ' ||
     to_char(i.start_at at time zone 'Asia/Ho_Chi_Minh','DD/MM/YYYY HH24:MI') ||
     ' – ' || to_char(i.end_at at time zone 'Asia/Ho_Chi_Minh','DD/MM/YYYY HH24:MI'),
     E'\n' order by i.start_at,i.court_name)
    into times from public.booking_items i where i.booking_id=new.id;
  select v.name,v.host_id into location_name,owner_id from public.venues v where v.id=new.venue_id;
  insert into sportgo_mail.outbox(booking_id,kind,recipient,reference,venue,schedule,amount)
    select new.id,k.kind,u.email,new.booking_code,location_name,times,new.total_amount
    from (values ('booking',new.customer_id), ('payment',new.customer_id),
                 ('host',owner_id), ('cancel',new.customer_id)) k(kind,uid)
    join auth.users u on u.id=k.uid and u.email_confirmed_at is not null
    where u.email is not null and u.deleted_at is null and (
      (new.status='cancelled' and k.kind='cancel') or
      (new.status='confirmed' and k.kind in ('booking','host')) or
      (new.status='confirmed' and k.kind='payment' and exists(
        select 1 from public.payments p where p.booking_id=new.id and p.provider='vnpay'
          and p.status='success' and p.response_code='00' and p.transaction_status='00'
          and p.amount=new.total_amount and p.currency='VND' and p.paid_at is not null
          and p.provider_transaction_no is not null)))
    on conflict(booking_id,kind) do nothing;
  return new;
exception when others then
  raise warning 'SportGo mail queue error: %',SQLSTATE;
  return new;
end $$;
revoke all on function sportgo_mail.on_booking() from public,anon,authenticated;
create trigger sportgo_booking_mail after update of status on public.bookings for each row
  when (old.status is distinct from new.status and new.status in ('confirmed','cancelled'))
  execute function sportgo_mail.on_booking();
commit;
-- To pause new events without deleting history: ALTER TABLE public.bookings DISABLE TRIGGER sportgo_booking_mail;

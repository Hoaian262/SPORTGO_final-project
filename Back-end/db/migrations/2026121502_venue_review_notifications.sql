-- Persist venue review results so the host can see them after reloading or signing in again.
begin;

create table if not exists public.user_notifications (
    id uuid primary key default gen_random_uuid(),
    recipient_id uuid not null references public.profiles(id) on delete cascade,
    kind text not null,
    title text not null,
    message text not null,
    entity_type text,
    entity_id uuid,
    is_read boolean not null default false,
    created_at timestamptz not null default now()
);

create index if not exists user_notifications_recipient_created_idx
    on public.user_notifications(recipient_id, created_at desc);

create or replace function public.notify_venue_review()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
    if old.status is distinct from new.status
       and new.status in ('approved'::public.venue_status, 'rejected'::public.venue_status)
       and new.host_id is not null then
        insert into public.user_notifications
            (recipient_id, kind, title, message, entity_type, entity_id)
        values (
            new.host_id,
            'venue_review',
            case when new.status = 'approved'::public.venue_status
                 then 'Sân đã được duyệt' else 'Sân chưa được duyệt' end,
            case when new.status = 'approved'::public.venue_status
                 then format('Địa điểm "%s" đã được Admin duyệt và có thể hoạt động.', new.name)
                 else format('Địa điểm "%s" bị từ chối. Lý do: %s', new.name,
                             coalesce(new.rejection_reason, 'Chưa có lý do cụ thể.')) end,
            'venue',
            new.id
        );
    end if;
    return new;
end;
$$;

drop trigger if exists venue_review_notification on public.venues;
create trigger venue_review_notification
after update of status on public.venues
for each row execute function public.notify_venue_review();

commit;

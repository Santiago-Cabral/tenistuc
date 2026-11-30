alter table public.conversations
    add column if not exists archived_by uuid[] not null default '{}'::uuid[];
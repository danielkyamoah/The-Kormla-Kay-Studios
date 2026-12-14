insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'portfolio',
  'portfolio',
  true,
  12582912,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.portfolio_images (
  id uuid primary key,
  file_name text not null unique,
  title text not null,
  alt text not null,
  category text not null check (category in ('wedding', 'funeral', 'corporate', 'other')),
  featured boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.portfolio_images enable row level security;
revoke all on public.portfolio_images from anon, authenticated;
grant select, insert, delete on public.portfolio_images to service_role;

update public.portfolio_images
set category = 'other'
where category in ('event', 'portrait');

alter table public.portfolio_images drop constraint if exists portfolio_images_category_check;
alter table public.portfolio_images
  add constraint portfolio_images_category_check
  check (category in ('wedding', 'funeral', 'corporate', 'other'));

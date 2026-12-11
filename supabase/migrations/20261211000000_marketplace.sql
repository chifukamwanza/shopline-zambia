create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  bio text not null default '',
  country text not null default 'Zambia',
  town text not null default '',
  phone text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketplace_products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null default '',
  price numeric(12, 2) not null check (price > 0),
  category text not null,
  country text not null default 'Zambia',
  location text not null default '',
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists marketplace_products_created_at_idx on public.marketplace_products (created_at desc);
create index if not exists marketplace_products_owner_id_idx on public.marketplace_products (owner_id);

create or replace function public.is_email_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users
    where id = (select auth.uid())
      and email_confirmed_at is not null
  );
$$;

revoke all on function public.is_email_verified() from public;
grant execute on function public.is_email_verified() to authenticated;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists marketplace_products_set_updated_at on public.marketplace_products;
create trigger marketplace_products_set_updated_at
  before update on public.marketplace_products
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.marketplace_products enable row level security;

drop policy if exists "Profiles are publicly readable" on public.profiles;
create policy "Profiles are publicly readable"
  on public.profiles for select
  to anon, authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1
      from public.marketplace_products
      where owner_id = profiles.id
    )
  );

drop policy if exists "Users update their own profile" on public.profiles;
create policy "Users update their own profile"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Users create their own profile" on public.profiles;
create policy "Users create their own profile"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

drop policy if exists "Products are publicly readable" on public.marketplace_products;
create policy "Products are publicly readable"
  on public.marketplace_products for select
  to anon, authenticated
  using (true);

drop policy if exists "Verified users create their own products" on public.marketplace_products;
create policy "Verified users create their own products"
  on public.marketplace_products for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and (select public.is_email_verified())
  );

drop policy if exists "Verified users update their own products" on public.marketplace_products;
create policy "Verified users update their own products"
  on public.marketplace_products for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and (select public.is_email_verified())
  );

drop policy if exists "Users delete their own products" on public.marketplace_products;
create policy "Users delete their own products"
  on public.marketplace_products for delete
  to authenticated
  using (owner_id = (select auth.uid()));

grant select on public.profiles to anon, authenticated;
grant insert on public.profiles to authenticated;
grant update (display_name, bio, country, town, phone, avatar_url)
  on public.profiles to authenticated;
grant select on public.marketplace_products to anon, authenticated;
grant insert, update, delete on public.marketplace_products to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Product images are publicly readable" on storage.objects;
create policy "Product images are publicly readable"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "Verified users upload to their own folder" on storage.objects;
create policy "Verified users upload to their own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_email_verified())
  );

drop policy if exists "Verified users update files in their own folder" on storage.objects;
create policy "Verified users update files in their own folder"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_email_verified())
  );

drop policy if exists "Users delete files in their own folder" on storage.objects;
create policy "Users delete files in their own folder"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'product-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

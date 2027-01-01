do $$
do $$
declare
  existing_tables text;
begin
  select string_agg(format('%I.%I', schemaname, tablename), ', ')
    into existing_tables
    from pg_tables
   where schemaname = 'public'
     and tablename = any (array[
       'admin_users', 'reports', 'report_categories', 'report_books',
       'report_transactions', 'report_allocations', 'report_files',
       'report_mwc', 'import_batches'
     ]);

  if existing_tables is not null then
    raise exception 'Migration stopped: inspect existing tables before adapting this proposal: %', existing_tables;
  end if;
end;
$$;

create table public.admin_users (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index admin_users_one_active_idx
  on public.admin_users (is_active)
  where is_active;

create table public.report_categories (
  id text primary key check (id in ('ziswaf', 'koin-mwc', 'donasi-bencana', 'jual-beli-kaleng')),
  name text not null,
  description text not null default '',
  is_active boolean not null default true,
  sort_order smallint not null,
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  category_id text not null references public.report_categories(id) on update restrict on delete restrict,
  title text not null,
  period_start date not null,
  period_end date not null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (category_id, period_start),
  check (period_start <= period_end),
  check (period_start = date_trunc('month', period_start::timestamp)::date),
  check (period_end = (date_trunc('month', period_start::timestamp) + interval '1 month - 1 day')::date),
  check ((status = 'published') = (published_at is not null))
);

create table public.report_books (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references public.reports(id) on delete restrict,
  previous_book_id uuid unique references public.report_books(id) on delete restrict,
  opening_balance numeric(16, 2) not null,
  created_at timestamptz not null default now(),
  check (previous_book_id is null or previous_book_id <> id)
);

create table public.report_transactions (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.report_books(id) on delete restrict,
  occurred_on date not null,
  direction text not null check (direction in ('income', 'expense')),
  amount numeric(16, 2) not null check (amount > 0),
  description text not null,
  public_description text not null default '',
  external_ref text,
  source text not null default 'manual' check (source in ('manual', 'import')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (book_id, external_ref)
);

create table public.report_allocations (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete restrict,
  purpose text not null,
  amount numeric(16, 2) not null check (amount > 0),
  allocated_on date not null,
  created_at timestamptz not null default now()
);

create table public.report_files (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete restrict,
  storage_path text not null unique,
  file_name text not null,
  content_type text not null,
  byte_size bigint not null check (byte_size > 0),
  visibility text not null default 'internal' check (visibility in ('internal', 'public')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.report_mwc (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete restrict,
  mwc_code text not null,
  mwc_name text not null,
  previous_mwc_id uuid unique references public.report_mwc(id) on delete restrict,
  opening_balance numeric(16, 2) not null default 0,
  income numeric(16, 2) not null default 0 check (income >= 0),
  expense numeric(16, 2) not null default 0 check (expense >= 0),
  closing_balance numeric(16, 2) generated always as (opening_balance + income - expense) stored,
  unique (report_id, mwc_code)
);

create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.report_books(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  file_name text not null,
  content_hash text not null,
  status text not null default 'validated' check (status in ('validated', 'committed', 'failed')),
  total_rows integer not null default 0 check (total_rows >= 0),
  accepted_rows integer not null default 0 check (accepted_rows >= 0),
  rejected_rows integer not null default 0 check (rejected_rows >= 0),
  created_at timestamptz not null default now(),
  unique (book_id, content_hash)
);

create index reports_status_period_idx on public.reports (status, period_start desc);
create index reports_category_period_idx on public.reports (category_id, period_start desc);
create index report_transactions_book_date_idx on public.report_transactions (book_id, occurred_on desc);
create index report_allocations_report_date_idx on public.report_allocations (report_id, allocated_on desc);
create index report_files_report_visibility_idx on public.report_files (report_id, visibility);
create index report_mwc_report_idx on public.report_mwc (report_id, mwc_code);
create index import_batches_book_created_idx on public.import_batches (book_id, created_at desc);

create function public.enforce_report_mwc_chain()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_category text;
  current_category text;
  previous_period_end date;
  current_period_start date;
  previous_mwc_code text;
  previous_closing numeric(16, 2);
  new_closing numeric(16, 2);
  next_opening numeric(16, 2);
begin
  if new.previous_mwc_id is null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.id::text, 1));
  elsif new.previous_mwc_id < new.id then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.previous_mwc_id::text, 1));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.id::text, 1));
  else
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.id::text, 1));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.previous_mwc_id::text, 1));
  end if;
  if tg_op = 'UPDATE' then
    if old.report_id is distinct from new.report_id
       or old.mwc_code is distinct from new.mwc_code
       or old.previous_mwc_id is distinct from new.previous_mwc_id then
      raise exception 'An MWC ledger row cannot be moved to another report, MWC, or predecessor';
    end if;
  end if;

  new_closing := new.opening_balance + new.income - new.expense;

  if new.previous_mwc_id is not null then
    select previous_report.category_id, previous_report.period_end,
           previous_mwc.mwc_code, previous_mwc.closing_balance
      into previous_category, previous_period_end, previous_mwc_code, previous_closing
      from public.report_mwc previous_mwc
      join public.reports previous_report on previous_report.id = previous_mwc.report_id
     where previous_mwc.id = new.previous_mwc_id;

    select report.category_id, report.period_start
      into current_category, current_period_start
      from public.reports report where report.id = new.report_id;

    if previous_closing is null
       or previous_mwc_code <> new.mwc_code
       or previous_category <> current_category
       or previous_period_end >= current_period_start
       or new.opening_balance <> previous_closing then
      raise exception 'MWC opening balance must match the previous period closing balance for the same MWC and category';
    end if;
  end if;

  select opening_balance into next_opening
    from public.report_mwc where previous_mwc_id = new.id;
  if found and next_opening <> new_closing then
    raise exception 'MWC change would break the following period opening balance';
  end if;

  return new;
end;
$$;

create trigger report_mwc_validate_chain
before insert or update of report_id, mwc_code, previous_mwc_id, opening_balance, income, expense
on public.report_mwc
for each row execute function public.enforce_report_mwc_chain();

create function public.enforce_report_publication_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' and not exists (
    select 1 from public.report_books where report_id = new.id
  ) then
    raise exception 'A report needs a ledger book before it can be published';
  end if;

  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  elsif new.status = 'draft' then
    new.published_at := null;
  end if;
  return new;
end;
$$;

create trigger reports_require_book_before_publication
before insert or update of status, published_at on public.reports
for each row execute function public.enforce_report_publication_ready();

create function public.enforce_report_period_immutability()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.category_id, new.period_start, new.period_end)
       is distinct from (old.category_id, old.period_start, old.period_end)
     and exists (select 1 from public.report_books where report_id = old.id) then
    raise exception 'A report period cannot change after its ledger book is created';
  end if;
  return new;
end;
$$;

create trigger reports_keep_book_period_stable
before update of category_id, period_start, period_end on public.reports
for each row execute function public.enforce_report_period_immutability();

insert into public.report_categories (id, name, description, sort_order) values
  ('ziswaf', 'Laporan ZISWAF', 'Penghimpunan dan penyaluran zakat, infak, sedekah, dan wakaf.', 1),
  ('koin-mwc', 'Laporan Koin MWC', 'Rekap perolehan dan penggunaan Koin NU dari tingkat MWC.', 2),
  ('donasi-bencana', 'Laporan Donasi Bencana', 'Donasi kemanusiaan yang dihimpun dan disalurkan untuk korban bencana.', 3),
  ('jual-beli-kaleng', 'Laporan Jual Beli Kaleng', 'Pemasukan dan biaya pengadaan kaleng infak.', 4);

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.admin_users
     where user_id = (select auth.uid())
       and is_active
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create function public.admin_report_transactions(p_book_id uuid)
returns setof public.report_transactions
language sql
stable
security definer
set search_path = ''
as $$
  select transaction_row.*
    from public.report_transactions transaction_row
   where transaction_row.book_id = p_book_id
     and (select public.is_admin())
   order by transaction_row.occurred_on, transaction_row.created_at;
$$;

revoke all on function public.admin_report_transactions(uuid) from public, anon;
grant execute on function public.admin_report_transactions(uuid) to authenticated;

create function public.enforce_report_book_opening()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_category text;
  current_category text;
  previous_period_end date;
  current_period_start date;
  previous_closing numeric(16, 2);
  current_closing numeric(16, 2);
  next_opening numeric(16, 2);
begin
  if tg_op = 'UPDATE' then
    if old.report_id is distinct from new.report_id
       or old.previous_book_id is distinct from new.previous_book_id then
      raise exception 'A report book cannot be moved to another report or predecessor';
    end if;
  end if;

  if new.previous_book_id is null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.id::text, 0));
  elsif new.previous_book_id < new.id then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.previous_book_id::text, 0));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.id::text, 0));
  else
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.id::text, 0));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.previous_book_id::text, 0));
  end if;

  if new.previous_book_id is not null then
  select previous_report.category_id,
         previous_report.period_end,
         previous_book.opening_balance + coalesce(sum(
           case txn.direction when 'income' then txn.amount else -txn.amount end
         ), 0)
    into previous_category, previous_period_end, previous_closing
    from public.report_books previous_book
    join public.reports previous_report on previous_report.id = previous_book.report_id
    left join public.report_transactions txn on txn.book_id = previous_book.id
   where previous_book.id = new.previous_book_id
   group by previous_report.category_id, previous_report.period_end, previous_book.opening_balance;

  if previous_closing is null then
    raise exception 'Previous report book was not found';
  end if;

  select category_id, period_start
    into current_category, current_period_start
    from public.reports
   where id = new.report_id;

  if previous_category <> current_category then
    raise exception 'A report book can only carry a balance within the same category';
  end if;

  if previous_period_end >= current_period_start then
    raise exception 'Previous report book must end before the current period';
  end if;

  if new.opening_balance <> previous_closing then
    raise exception 'Opening balance must equal the previous report book closing balance';
  end if;
  end if;

  select new.opening_balance + coalesce(sum(
           case txn.direction when 'income' then txn.amount else -txn.amount end
         ), 0)
    into current_closing
    from public.report_transactions txn
   where txn.book_id = new.id;

  select opening_balance into next_opening
    from public.report_books where previous_book_id = new.id;
  if found and next_opening <> current_closing then
    raise exception 'Book change would break the following period opening balance';
  end if;

  return new;
end;
$$;

create trigger report_books_validate_opening
before insert or update of report_id, previous_book_id, opening_balance
on public.report_books
for each row execute function public.enforce_report_book_opening();

create function public.assert_report_book_chain(p_book_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_closing numeric(16, 2);
  next_opening numeric(16, 2);
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_book_id::text, 0));

  select book.opening_balance + coalesce(sum(
           case txn.direction when 'income' then txn.amount else -txn.amount end
         ), 0)
    into current_closing
    from public.report_books book
    left join public.report_transactions txn on txn.book_id = book.id
   where book.id = p_book_id
   group by book.id, book.opening_balance;

  if current_closing is null then
    return;
  end if;

  select opening_balance into next_opening
    from public.report_books
   where previous_book_id = p_book_id;

  if found and next_opening <> current_closing then
    raise exception 'Transaction change would break the following period opening balance';
  end if;
end;
$$;

create function public.enforce_report_transaction_chain()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.assert_report_book_chain(old.book_id);
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if old.book_id <> new.book_id then
      raise exception 'A transaction cannot be moved between report books';
    end if;
  end if;

  perform public.assert_report_book_chain(new.book_id);
  return new;
end;
$$;

create trigger report_transactions_validate_chain
after insert or update or delete on public.report_transactions
for each row execute function public.enforce_report_transaction_chain();

create function public.enforce_report_transaction_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  starts_on date;
  ends_on date;
begin
  select report.period_start, report.period_end into starts_on, ends_on
    from public.report_books book
    join public.reports report on report.id = book.report_id
   where book.id = new.book_id;

  if new.occurred_on < starts_on or new.occurred_on > ends_on then
    raise exception 'Transaction date must be within its report period';
  end if;
  return new;
end;
$$;

create trigger report_transactions_validate_period
before insert or update of book_id, occurred_on on public.report_transactions
for each row execute function public.enforce_report_transaction_period();

create function public.enforce_report_allocation_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  starts_on date;
  ends_on date;
begin
  select period_start, period_end into starts_on, ends_on
    from public.reports where id = new.report_id;
  if new.allocated_on < starts_on or new.allocated_on > ends_on then
    raise exception 'Allocation date must be within its report period';
  end if;
  return new;
end;
$$;

create trigger report_allocations_validate_period
before insert or update of report_id, allocated_on on public.report_allocations
for each row execute function public.enforce_report_allocation_period();

revoke all on function public.enforce_report_mwc_chain() from public, anon, authenticated;
revoke all on function public.enforce_report_publication_ready() from public, anon, authenticated;
revoke all on function public.enforce_report_period_immutability() from public, anon, authenticated;
revoke all on function public.enforce_report_book_opening() from public, anon, authenticated;
revoke all on function public.assert_report_book_chain(uuid) from public, anon, authenticated;
revoke all on function public.enforce_report_transaction_chain() from public, anon, authenticated;
revoke all on function public.enforce_report_transaction_period() from public, anon, authenticated;
revoke all on function public.enforce_report_allocation_period() from public, anon, authenticated;

create view public.report_book_balances
with (security_invoker = true)
as
select book.id as book_id,
       book.report_id,
       book.opening_balance,
       coalesce(sum(case txn.direction when 'income' then txn.amount else 0 end), 0)::numeric(16, 2) as income,
       coalesce(sum(case txn.direction when 'expense' then txn.amount else 0 end), 0)::numeric(16, 2) as expense,
       (book.opening_balance + coalesce(sum(case txn.direction when 'income' then txn.amount else -txn.amount end), 0))::numeric(16, 2) as closing_balance
  from public.report_books book
  left join public.report_transactions txn on txn.book_id = book.id
 group by book.id, book.report_id, book.opening_balance;

grant select on public.report_book_balances to anon, authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'admin_users', 'reports', 'report_categories', 'report_books',
    'report_transactions', 'report_allocations', 'report_files',
    'report_mwc', 'import_batches'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
  end loop;
end;
$$;

revoke all on public.admin_users, public.report_categories, public.reports,
  public.report_books, public.report_transactions, public.report_allocations,
  public.report_files, public.report_mwc, public.import_batches
  from anon, authenticated;

grant select on public.report_categories to anon, authenticated;
grant select (id, category_id, title, period_start, period_end, status, published_at, created_at, updated_at)
  on public.reports to anon, authenticated;
grant select on public.report_books, public.report_allocations, public.report_mwc to anon, authenticated;
grant select (id, book_id, occurred_on, direction, amount, public_description, source, created_at)
  on public.report_transactions to anon, authenticated;
grant select (id, report_id, storage_path, file_name, content_type, byte_size, visibility, created_at)
  on public.report_files to anon, authenticated;
grant select on public.admin_users to authenticated;
grant insert, update, delete on public.report_categories,
  public.reports, public.report_books, public.report_transactions,
  public.report_allocations, public.report_files, public.report_mwc,
  public.import_batches to authenticated;

create policy report_categories_public_read
on public.report_categories for select to anon, authenticated
using (is_active or (select public.is_admin()));
create policy report_categories_admin_manage
on public.report_categories for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

create policy reports_public_published_read
on public.reports for select to anon, authenticated
using (status = 'published' or (select public.is_admin()));
create policy reports_admin_manage
on public.reports for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

create policy report_books_public_read
on public.report_books for select to anon, authenticated
using (exists (select 1 from public.reports report where report.id = report_id and report.status = 'published'));
create policy report_books_admin_manage
on public.report_books for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

create policy report_transactions_public_read
on public.report_transactions for select to anon, authenticated
using (exists (
  select 1 from public.report_books book
  join public.reports report on report.id = book.report_id
  where book.id = book_id and report.status = 'published'
));
create policy report_transactions_admin_manage
on public.report_transactions for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

create policy report_allocations_public_read
on public.report_allocations for select to anon, authenticated
using (exists (select 1 from public.reports report where report.id = report_id and report.status = 'published'));
create policy report_allocations_admin_manage
on public.report_allocations for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

create policy report_files_public_read
on public.report_files for select to anon, authenticated
using (visibility = 'public' and exists (
  select 1 from public.reports report where report.id = report_id and report.status = 'published'
));
create policy report_files_admin_manage
on public.report_files for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

create policy report_mwc_public_read
on public.report_mwc for select to anon, authenticated
using (exists (select 1 from public.reports report where report.id = report_id and report.status = 'published'));
create policy report_mwc_admin_manage
on public.report_mwc for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

create policy admin_users_admin_read
on public.admin_users for select to authenticated
using ((select public.is_admin()));
create policy import_batches_admin_manage
on public.import_batches for all to authenticated
using ((select public.is_admin())) with check ((select public.is_admin()));

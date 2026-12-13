begin;
set local lock_timeout = '8s';

-- Keep the original rows as a private migration snapshot. Moving the tables
-- also locks them until the backfill and API cutover commit together.
create schema jules_legacy;
create schema jules_private;
revoke all on schema jules_legacy, jules_private from public, anon, authenticated, service_role;

do $$
declare
  relation text;
begin
  foreach relation in array array['categories', 'contact_messages', 'customers', 'faqs', 'orders', 'products', 'settings', 'users'] loop
    execute format('alter table public.%I set schema jules_legacy', relation);
    execute format('revoke all on table jules_legacy.%I from public, anon, authenticated, service_role', relation);
  end loop;
end;
$$;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  starting_price numeric not null check (starting_price >= 0),
  image_url text not null default '',
  description text not null default '',
  display_order integer not null default 0
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  price numeric not null check (price >= 0),
  category text not null references public.categories(slug) on update cascade,
  images text[] not null default '{}',
  stock integer not null default 10,
  featured boolean not null default false,
  sold_out boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_category_idx on public.products (category);
create index products_created_at_idx on public.products (created_at desc, id);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  phone text not null default '',
  order_count integer not null default 0,
  created_at timestamptz not null default now(),
  last_order_at timestamptz
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  request_id uuid unique,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  email text not null,
  phone text not null,
  address text not null,
  suburb text not null,
  city text not null,
  notes text not null default '',
  payment_method text not null,
  subtotal numeric not null,
  delivery_fee numeric not null,
  total numeric not null,
  payment_status text not null default 'pending',
  order_status text not null default 'pending',
  created_at timestamptz not null default now()
);
comment on column public.orders.request_id is 'Private checkout idempotency and guest receipt token.';
create index orders_customer_id_idx on public.orders (customer_id);
create index orders_created_at_idx on public.orders (created_at desc, id);

create table public.order_items (
  order_id uuid not null references public.orders(id) on delete cascade,
  position integer not null check (position > 0),
  product_id uuid not null,
  name text not null,
  price numeric not null,
  quantity integer not null check (quantity > 0),
  image text not null default '',
  primary key (order_id, position)
);
comment on column public.order_items.product_id is 'Product ID at checkout, retained with the item snapshot if the catalog product is deleted.';

create table public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  display_order integer not null default 0
);

create table public.settings (
  key text primary key,
  delivery_fee numeric not null default 50 check (delivery_fee >= 0),
  min_order numeric not null default 100 check (min_order >= 0),
  whatsapp_number text not null default '27614045481',
  instagram_handle text not null default 'julesforher_',
  tiktok_handle text not null default 'julesforher_',
  announcement text not null default 'Cape Town deliveries available  •  Minimum order R100',
  about_headline text not null default 'Made For Her, Chosen By Her.',
  about_text text not null default '',
  delivery_info text not null default '',
  returns_info text not null default '',
  care_info text not null default ''
);

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text not null default '',
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

insert into public.categories (id, slug, name, starting_price, image_url, description, display_order)
select (doc->>'id')::uuid, doc->>'slug', doc->>'name', (doc->>'starting_price')::numeric,
  coalesce(doc->>'image_url', ''), coalesce(doc->>'description', ''), coalesce((doc->>'order')::integer, 0)
from jules_legacy.categories;

insert into public.products (id, slug, name, description, price, category, images, stock, featured, sold_out, created_at, updated_at)
select (doc->>'id')::uuid, doc->>'slug', doc->>'name', coalesce(doc->>'description', ''),
  (doc->>'price')::numeric, doc->>'category',
  array(select jsonb_array_elements_text(case when jsonb_typeof(doc->'images') = 'array' then doc->'images' else '[]' end)),
  coalesce((doc->>'stock')::integer, 10), coalesce((doc->>'featured')::boolean, false), coalesce((doc->>'sold_out')::boolean, false),
  coalesce((doc->>'created_at')::timestamptz, now()), coalesce((doc->>'updated_at')::timestamptz, (doc->>'created_at')::timestamptz, now())
from jules_legacy.products;

insert into public.customers (id, email, name, phone, order_count, created_at, last_order_at)
select (doc->>'id')::uuid, lower(doc->>'email'), doc->>'name', coalesce(doc->>'phone', ''),
  coalesce((doc->>'order_count')::integer, 0), coalesce((doc->>'created_at')::timestamptz, now()), (doc->>'last_order_at')::timestamptz
from jules_legacy.customers;

insert into public.orders (id, order_number, request_id, customer_id, customer_name, email, phone, address, suburb, city, notes,
  payment_method, subtotal, delivery_fee, total, payment_status, order_status, created_at)
select (old.doc->>'id')::uuid, old.doc->>'order_number', (old.doc->>'request_id')::uuid, customer.id,
  old.doc->>'customer_name', old.doc->>'email', old.doc->>'phone', old.doc->>'address', old.doc->>'suburb', old.doc->>'city',
  coalesce(old.doc->>'notes', ''), old.doc->>'payment_method', (old.doc->>'subtotal')::numeric,
  (old.doc->>'delivery_fee')::numeric, (old.doc->>'total')::numeric, coalesce(old.doc->>'payment_status', 'pending'),
  coalesce(old.doc->>'order_status', 'pending'), (old.doc->>'created_at')::timestamptz
from jules_legacy.orders old
left join public.customers customer on customer.email = lower(old.doc->>'email');

insert into public.order_items (order_id, position, product_id, name, price, quantity, image)
select (old.doc->>'id')::uuid, line.position, (line.item->>'product_id')::uuid, line.item->>'name',
  (line.item->>'price')::numeric, (line.item->>'quantity')::integer, coalesce(line.item->>'image', '')
from jules_legacy.orders old
cross join lateral jsonb_array_elements(old.doc->'items') with ordinality as line(item, position);

insert into public.faqs (id, question, answer, display_order)
select (doc->>'id')::uuid, doc->>'question', doc->>'answer', coalesce((doc->>'order')::integer, 0)
from jules_legacy.faqs;

insert into public.settings (key, delivery_fee, min_order, whatsapp_number, instagram_handle, tiktok_handle, announcement,
  about_headline, about_text, delivery_info, returns_info, care_info)
select doc->>'key', coalesce((doc->>'delivery_fee')::numeric, 50), coalesce((doc->>'min_order')::numeric, 100),
  coalesce(doc->>'whatsapp_number', '27614045481'), coalesce(doc->>'instagram_handle', 'julesforher_'),
  coalesce(doc->>'tiktok_handle', 'julesforher_'), coalesce(doc->>'announcement', 'Cape Town deliveries available  •  Minimum order R100'),
  coalesce(doc->>'about_headline', 'Made For Her, Chosen By Her.'), coalesce(doc->>'about_text', ''),
  coalesce(doc->>'delivery_info', ''), coalesce(doc->>'returns_info', ''), coalesce(doc->>'care_info', '')
from jules_legacy.settings;
insert into public.settings (key) values ('site') on conflict (key) do nothing;

insert into public.contact_messages (id, name, email, phone, message, read, created_at)
select (doc->>'id')::uuid, doc->>'name', doc->>'email', coalesce(doc->>'phone', ''), doc->>'message',
  coalesce((doc->>'read')::boolean, false), coalesce((doc->>'created_at')::timestamptz, now())
from jules_legacy.contact_messages;

do $$
declare
  relation text;
  old_count bigint;
  new_count bigint;
begin
  foreach relation in array array['categories', 'contact_messages', 'customers', 'faqs', 'orders', 'products'] loop
    execute format('select (select count(*) from jules_legacy.%I), (select count(*) from public.%I)', relation, relation)
      into old_count, new_count;
    if old_count <> new_count then raise exception 'Backfill row count mismatch for %.', relation; end if;
  end loop;
  select count(*) into old_count from jules_legacy.orders o cross join lateral jsonb_array_elements(o.doc->'items');
  if old_count <> (select count(*) from public.order_items) then raise exception 'Order item backfill row count mismatch.'; end if;

  foreach relation in array array['categories', 'contact_messages', 'customers', 'faqs', 'orders', 'order_items', 'products', 'settings'] loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on table public.%I from public, anon, authenticated', relation);
  end loop;
  foreach relation in array array['categories', 'faqs', 'products'] loop
    execute format('grant select on table public.%I to anon, authenticated', relation);
    execute format('create policy jules_catalog_read on public.%I for select to anon, authenticated using (true)', relation);
  end loop;
end;
$$;

grant select on table public.settings to anon, authenticated;
create policy jules_site_settings_read on public.settings for select to anon, authenticated using (key = 'site');

create function jules_private.order_payload(entry public.orders)
returns jsonb
language sql stable set search_path = ''
as $$
  select (to_jsonb(entry) - array['request_id', 'customer_id']) || jsonb_build_object('items', (
    select coalesce(jsonb_agg(to_jsonb(item) - array['order_id', 'position'] order by item.position), '[]'::jsonb)
    from public.order_items item where item.order_id = entry.id
  ));
$$;

create or replace function public.jules_order_receipt(order_number text, receipt_token uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jules_private.order_payload(o) from public.orders o
  where o.order_number = $1 and o.request_id = $2;
$$;

create or replace function public.jules_place_order(payload jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  checkout_token uuid := (payload->>'request_id')::uuid;
  buyer_email text := lower(btrim(payload->>'email'));
  created timestamptz := now();
  existing_order uuid;
  new_order uuid;
  buyer_id uuid;
  item record;
  product public.products%rowtype;
  cart_subtotal numeric := 0;
  delivery numeric;
  minimum numeric;
  field text;
begin
  if checkout_token is null then raise exception 'Missing checkout reference.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('jules-checkout:' || checkout_token::text, 0));

  select o.id into existing_order from public.orders o where o.request_id = checkout_token;
  if found then return (select jules_private.order_payload(o) from public.orders o where o.id = existing_order); end if;

  foreach field in array array['customer_name','phone','address','suburb','city'] loop
    if coalesce(length(btrim(payload->>field)), 0) not between 1 and 250 then
      raise exception 'Please complete the required delivery and contact fields.';
    end if;
  end loop;
  if buyer_email is null or length(buyer_email) > 254 or buyer_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or coalesce(payload->>'payment_method', '') not in ('whatsapp', 'eft', 'cod')
    or length(coalesce(payload->>'notes', '')) > 2000 then
    raise exception 'Please check the email, payment method and delivery notes.';
  end if;
  if jsonb_typeof(payload->'items') is distinct from 'array' then raise exception 'Your bag is empty.'; end if;
  if jsonb_array_length(payload->'items') not between 1 and 100 then raise exception 'Please check the items in your bag.'; end if;
  if exists (
    select 1 from jsonb_array_elements(payload->'items') line(entry)
    where coalesce(entry->>'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(entry->>'quantity', '') !~ '^[1-9][0-9]{0,8}$'
  ) then raise exception 'Please check the items and quantities in your bag.'; end if;

  select delivery_fee, min_order into delivery, minimum from public.settings where key = 'site';
  delivery := coalesce(delivery, 50);
  minimum := coalesce(minimum, 100);

  insert into public.customers as customer (email, name, phone, last_order_at, order_count)
  values (buyer_email, btrim(payload->>'customer_name'), btrim(payload->>'phone'), created, 1)
  on conflict (email) do update set
    name = excluded.name,
    phone = excluded.phone,
    last_order_at = greatest(customer.last_order_at, excluded.last_order_at),
    order_count = customer.order_count + 1
  returning id into buyer_id;

  insert into public.orders (order_number, request_id, customer_id, customer_name, email, phone, address, suburb, city, notes,
    payment_method, subtotal, delivery_fee, total, created_at)
  values ('JFH-' || to_char(created at time zone 'UTC', 'YYYYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 6)),
    checkout_token, buyer_id, btrim(payload->>'customer_name'), buyer_email, btrim(payload->>'phone'),
    btrim(payload->>'address'), btrim(payload->>'suburb'), btrim(payload->>'city'), coalesce(payload->>'notes', ''),
    payload->>'payment_method', 0, delivery, delivery, created)
  returning id into new_order;

  -- Consistent lock order prevents two checkouts with overlapping items from deadlocking.
  for item in (
    select (entry->>'product_id')::uuid as id, sum((entry->>'quantity')::integer) as quantity, min(position)::integer as position
    from jsonb_array_elements(payload->'items') with ordinality as line(entry, position)
    group by 1 order by 1
  ) loop
    select p.* into product from public.products p where p.id = item.id for update;
    if not found or product.sold_out or product.stock < item.quantity then
      raise exception 'Insufficient stock for %. Please update your bag.', coalesce(product.name, 'an item');
    end if;
    insert into public.order_items (order_id, position, product_id, name, price, quantity, image)
    values (new_order, item.position, product.id, product.name, product.price, item.quantity, coalesce(product.images[1], ''));
    update public.products set stock = product.stock - item.quantity where id = product.id;
    cart_subtotal := cart_subtotal + product.price * item.quantity;
  end loop;
  if cart_subtotal < minimum then raise exception 'Minimum order is R%.', round(minimum); end if;
  update public.orders set subtotal = cart_subtotal, total = cart_subtotal + delivery where id = new_order;
  return (select jules_private.order_payload(o) from public.orders o where o.id = new_order);
end;
$$;

create or replace function public.jules_submit_contact(payload jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  sender_name text := btrim(payload->>'name');
  sender_email text := lower(btrim(payload->>'email'));
  message_text text := btrim(payload->>'message');
  sender_phone text := coalesce(btrim(payload->>'phone'), '');
begin
  if coalesce(length(sender_name), 0) not between 1 and 250
    or coalesce(length(sender_email), 0) not between 1 and 254
    or sender_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or coalesce(length(message_text), 0) not between 1 and 5000
    or length(sender_phone) > 250 then raise exception 'Please check your contact details and message.'; end if;
  insert into public.contact_messages (name, email, phone, message)
  values (sender_name, sender_email, sender_phone, message_text);
end;
$$;

create or replace function public.jules_admin_dashboard()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.jules_admin_profile() is null then raise insufficient_privilege using message = 'Boutique admin access required.'; end if;
  return jsonb_build_object(
    'stats', jsonb_build_object(
      'total_sales', (select coalesce(sum(total) filter (where payment_status = 'paid'), 0) from public.orders),
      'orders', (select count(*) from public.orders),
      'customers', (select count(*) from public.customers),
      'products', (select count(*) from public.products),
      'low_stock', (select count(*) from public.products where stock between 1 and 3 and not sold_out)
    ),
    'orders', (select coalesce(jsonb_agg(jules_private.order_payload(entry) order by (entry).created_at desc, (entry).id), '[]') from
      (select orders as entry from public.orders order by created_at desc, id limit 500) as recent),
    'customers', (select coalesce(jsonb_agg(to_jsonb(c) order by c.last_order_at desc nulls last, c.id), '[]') from
      (select * from public.customers order by last_order_at desc nulls last, id limit 500) as c),
    'messages', (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at desc, m.id), '[]') from
      (select * from public.contact_messages order by created_at desc, id limit 500) as m)
  );
end;
$$;

create function jules_private.available_slug(relation regclass, label text, current_id uuid)
returns text
language plpgsql set search_path = ''
as $$
declare
  slug_base text := regexp_replace(lower(btrim(regexp_replace(label, '[^a-zA-Z0-9[:space:]-]', '', 'g'))), '[[:space:]-]+', '-', 'g');
  candidate text;
  suffix integer := 1;
  duplicate boolean;
begin
  if slug_base = '' then slug_base := substr(gen_random_uuid()::text, 1, 8); end if;
  candidate := slug_base;
  loop
    execute format('select exists (select 1 from %s where slug = $1 and id is distinct from $2)', relation)
      into duplicate using candidate, current_id;
    if not duplicate then return candidate; end if;
    suffix := suffix + 1;
    candidate := slug_base || '-' || suffix;
  end loop;
end;
$$;

create or replace function public.jules_admin_save(collection text, record_id text, payload jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  target_id uuid;
  allowed_fields text[];
  product public.products%rowtype;
  category public.categories%rowtype;
  faq public.faqs%rowtype;
  site public.settings%rowtype;
  updated_order public.orders%rowtype;
  previous_name text;
  next_status text;
  next_payment text;
begin
  if public.jules_admin_profile() is null then raise insufficient_privilege using message = 'Boutique admin access required.'; end if;
  target_id := record_id::uuid;
  allowed_fields := case collection
    when 'products' then array['name','description','price','category','images','stock','featured','sold_out']
    when 'categories' then array['name','starting_price','image_url','description']
    when 'faqs' then array['question','answer','order']
    when 'orders' then array['order_status','payment_status']
    when 'settings' then array['delivery_fee','min_order','whatsapp_number','instagram_handle','tiktok_handle',
      'announcement','about_headline','about_text','delivery_info','returns_info','care_info']
  end;
  if allowed_fields is null then raise exception 'Unknown collection.'; end if;
  payload := (select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(payload) where key = any(allowed_fields) and value <> 'null');
  if payload = '{}' then raise exception 'Nothing to save.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('jules-admin:' || collection, 0));

  case collection
    when 'products' then
      if target_id is not null then
        select * into product from public.products where id = target_id for update;
        if not found then raise exception 'Product not found.'; end if;
        previous_name := product.name;
      end if;
      product := jsonb_populate_record(product, payload);
      product.name := btrim(product.name);
      product.category := lower(btrim(product.category));
      if coalesce(length(product.name), 0) = 0 or coalesce(length(product.category), 0) = 0
        or coalesce(product.price, -1) < 0 or (payload ? 'stock' and product.stock < 0) then
        raise exception 'Please enter a name, category, valid price and stock quantity.';
      end if;
      if target_id is null or previous_name is distinct from product.name then
        product.slug := jules_private.available_slug('public.products'::regclass, product.name, target_id);
      end if;
      if target_id is null then
        insert into public.products (slug, name, description, price, category, images, stock, featured, sold_out)
        values (product.slug, product.name, coalesce(product.description, ''), product.price, product.category,
          coalesce(product.images, '{}'), coalesce(product.stock, 10), coalesce(product.featured, false), coalesce(product.sold_out, false))
        returning * into product;
      else
        update public.products set slug = product.slug, name = product.name, description = product.description,
          price = product.price, category = product.category, images = product.images, stock = product.stock,
          featured = product.featured, sold_out = product.sold_out, updated_at = now()
        where id = target_id returning * into product;
      end if;
      return to_jsonb(product);

    when 'categories' then
      if target_id is not null then
        select * into category from public.categories where id = target_id for update;
        if not found then raise exception 'Category not found.'; end if;
        previous_name := category.name;
      end if;
      category := jsonb_populate_record(category, payload);
      category.name := btrim(category.name);
      if coalesce(length(category.name), 0) = 0 or coalesce(category.starting_price, -1) < 0 then
        raise exception 'Please enter a name and valid starting price.';
      end if;
      if target_id is null or previous_name is distinct from category.name then
        category.slug := jules_private.available_slug('public.categories'::regclass, category.name, target_id);
      end if;
      if target_id is null then
        insert into public.categories (slug, name, starting_price, image_url, description, display_order)
        values (category.slug, category.name, category.starting_price, coalesce(category.image_url, ''),
          coalesce(category.description, ''), (select coalesce(max(display_order), -1) + 1 from public.categories))
        returning * into category;
      else
        update public.categories set slug = category.slug, name = category.name, starting_price = category.starting_price,
          image_url = category.image_url, description = category.description
        where id = target_id returning * into category;
      end if;
      return (to_jsonb(category) - 'display_order') || jsonb_build_object('order', category.display_order);

    when 'faqs' then
      if target_id is not null then
        select * into faq from public.faqs where id = target_id for update;
        if not found then raise exception 'FAQ not found.'; end if;
      end if;
      faq := jsonb_populate_record(faq, payload);
      faq.display_order := coalesce((payload->>'order')::integer, faq.display_order, 0);
      if coalesce(length(btrim(faq.question)), 0) = 0 or coalesce(length(btrim(faq.answer)), 0) = 0 then
        raise exception 'Please enter a question and an answer.';
      end if;
      if target_id is null then
        insert into public.faqs (question, answer, display_order)
        values (faq.question, faq.answer, faq.display_order) returning * into faq;
      else
        update public.faqs set question = faq.question, answer = faq.answer, display_order = faq.display_order
        where id = target_id returning * into faq;
      end if;
      return (to_jsonb(faq) - 'display_order') || jsonb_build_object('order', faq.display_order);

    when 'orders' then
      next_status := payload->>'order_status';
      next_payment := payload->>'payment_status';
      if next_status not in ('pending','paid','processing','out for delivery','completed','cancelled') then
        raise exception 'Invalid order status.';
      end if;
      if next_payment not in ('pending','paid','refunded') then raise exception 'Invalid payment status.'; end if;
      update public.orders set order_status = coalesce(next_status, order_status), payment_status = coalesce(next_payment, payment_status)
      where id = target_id returning * into updated_order;
      if not found then raise exception 'Order not found.'; end if;
      return jules_private.order_payload(updated_order);

    when 'settings' then
      insert into public.settings (key) values ('site') on conflict (key) do nothing;
      select * into site from public.settings where key = 'site' for update;
      site := jsonb_populate_record(site, payload);
      if site.delivery_fee < 0 or site.min_order < 0 then raise exception 'Delivery fee and minimum order must be zero or more.'; end if;
      update public.settings set delivery_fee = site.delivery_fee, min_order = site.min_order, whatsapp_number = site.whatsapp_number,
        instagram_handle = site.instagram_handle, tiktok_handle = site.tiktok_handle, announcement = site.announcement,
        about_headline = site.about_headline, about_text = site.about_text, delivery_info = site.delivery_info,
        returns_info = site.returns_info, care_info = site.care_info where key = 'site' returning * into site;
      return to_jsonb(site);
  end case;
end;
$$;

create or replace function public.jules_admin_delete(collection text, record_id text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.jules_admin_profile() is null then raise insufficient_privilege using message = 'Boutique admin access required.'; end if;
  case collection
    when 'products' then delete from public.products where id = record_id::uuid;
    when 'categories' then delete from public.categories where id = record_id::uuid;
    when 'faqs' then delete from public.faqs where id = record_id::uuid;
    else raise exception 'Invalid collection.';
  end case;
end;
$$;

-- Compatibility for existing storefront builds. These PostgREST computed fields
-- read the same typed rows and do not appear as stored columns in the Table Editor.
create function public.doc(public.products) returns jsonb language sql stable set search_path = ''
as $$ select to_jsonb($1) $$;
create function public.doc(public.categories) returns jsonb language sql stable set search_path = ''
as $$ select (to_jsonb($1) - 'display_order') || jsonb_build_object('order', $1.display_order) $$;
create function public.doc(public.faqs) returns jsonb language sql stable set search_path = ''
as $$ select (to_jsonb($1) - 'display_order') || jsonb_build_object('order', $1.display_order) $$;
create function public.doc(public.settings) returns jsonb language sql stable set search_path = ''
as $$ select to_jsonb($1) $$;
create function public.pk(public.products) returns uuid language sql immutable set search_path = ''
as $$ select $1.id $$;
create function public.pk(public.categories) returns uuid language sql immutable set search_path = ''
as $$ select $1.id $$;
create function public.pk(public.faqs) returns uuid language sql immutable set search_path = ''
as $$ select $1.id $$;
create function public.pk(public.settings) returns text language sql immutable set search_path = ''
as $$ select $1.key $$;

revoke all on all functions in schema jules_private from public, anon, authenticated, service_role;
revoke all on function public.doc(public.products), public.doc(public.categories), public.doc(public.faqs), public.doc(public.settings),
  public.pk(public.products), public.pk(public.categories), public.pk(public.faqs), public.pk(public.settings) from public;
grant execute on function public.doc(public.products), public.doc(public.categories), public.doc(public.faqs), public.doc(public.settings),
  public.pk(public.products), public.pk(public.categories), public.pk(public.faqs), public.pk(public.settings) to anon, authenticated;

notify pgrst, 'reload schema';
commit;

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 6291456, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

create policy jules_admin_upload_product_images
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'product-images'
  and (select public.jules_admin_profile()) is not null
);

commit;

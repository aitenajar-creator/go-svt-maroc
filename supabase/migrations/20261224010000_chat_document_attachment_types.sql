-- Expand private school-chat attachments to common document formats.
-- Keep the existing private bucket, folder layout, membership RLS and Free-plan 50 MiB per-file cap.
do $$
declare
  allowed_types text[] := array[
    'image/jpeg','image/png','image/webp','image/gif',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.oasis.opendocument.text',
    'application/vnd.oasis.opendocument.spreadsheet',
    'application/vnd.oasis.opendocument.presentation',
    'text/plain','text/csv','application/rtf','application/zip'
  ];
  updated_rows integer;
begin
  update storage.buckets
     set allowed_mime_types = allowed_types,
         file_size_limit = 52428800
   where id = 'chat-attachments'
     and public = false;

  get diagnostics updated_rows = row_count;
  if updated_rows <> 1 then
    raise exception 'Expected exactly one existing private chat-attachments bucket; found % matching rows. No chat attachment constraints were changed.', updated_rows;
  end if;
end;
$$;


alter table public.chat_messages
  drop constraint if exists chat_messages_attachment_consistency;

alter table public.chat_messages
  add constraint chat_messages_attachment_consistency check (
    (
      attachment_path is null
      and attachment_name is null
      and attachment_mime is null
      and attachment_size is null
    )
    or
    (
      attachment_path is not null
      and attachment_name is not null
      and char_length(attachment_name) between 1 and 120
      and attachment_mime is not null
      and attachment_size is not null
      and attachment_mime = any (array[
        'image/jpeg'::text,
        'image/png'::text,
        'image/webp'::text,
        'image/gif'::text,
        'application/pdf'::text,
        'application/msword'::text,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'::text,
        'application/vnd.ms-excel'::text,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'::text,
        'application/vnd.ms-powerpoint'::text,
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'::text,
        'application/vnd.oasis.opendocument.text'::text,
        'application/vnd.oasis.opendocument.spreadsheet'::text,
        'application/vnd.oasis.opendocument.presentation'::text,
        'text/plain'::text,
        'text/csv'::text,
        'application/rtf'::text,
        'application/zip'::text
      ])
      and attachment_size between 1 and 52428800
      and attachment_path like (conversation_id::text || '/%')
    )
  );

alter table public.chat_group_messages
  drop constraint if exists chat_group_messages_attachment_consistency;

alter table public.chat_group_messages
  add constraint chat_group_messages_attachment_consistency check (
    (
      attachment_path is null
      and attachment_name is null
      and attachment_mime is null
      and attachment_size is null
    )
    or
    (
      attachment_path is not null
      and attachment_name is not null
      and char_length(attachment_name) between 1 and 120
      and attachment_mime is not null
      and attachment_size is not null
      and attachment_mime = any (array[
        'image/jpeg'::text,
        'image/png'::text,
        'image/webp'::text,
        'image/gif'::text,
        'application/pdf'::text,
        'application/msword'::text,
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'::text,
        'application/vnd.ms-excel'::text,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'::text,
        'application/vnd.ms-powerpoint'::text,
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'::text,
        'application/vnd.oasis.opendocument.text'::text,
        'application/vnd.oasis.opendocument.spreadsheet'::text,
        'application/vnd.oasis.opendocument.presentation'::text,
        'text/plain'::text,
        'text/csv'::text,
        'application/rtf'::text,
        'application/zip'::text
      ])
      and attachment_size between 1 and 52428800
      and attachment_path like ('groups/' || group_id::text || '/' || sender_id::text || '/%')
      and cardinality(string_to_array(attachment_path, '/')) = 4
    )
  );

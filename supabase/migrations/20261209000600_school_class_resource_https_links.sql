-- Preserve strict HTTPS validation for external class resource links after enabling file-backed resources.
alter table public.school_class_resources
  add constraint school_class_resources_resource_url_check check (
    resource_url is null
    or (
      char_length(resource_url) between 8 and 2048
      and resource_url ~* '^https://'
    )
  );

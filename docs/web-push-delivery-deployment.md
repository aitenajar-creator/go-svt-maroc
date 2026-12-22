# Web Push delivery deployment

This change is intentionally not self-configuring. It keeps VAPID private material out of the repository and requires an administrator to configure the hosted Supabase project before delivery can begin.

## Edge Function secrets

Generate a VAPID key pair in a trusted local environment. Never commit the private key or paste it into client-side files.

Configure these Edge Function secrets:

- `VAPID_PUBLIC_KEY`: public VAPID key returned to authenticated clients by `push-public-key`.
- `VAPID_PRIVATE_KEY`: private VAPID key used only by `send-push-notification`.
- `VAPID_SUBJECT`: contact URI, preferably a monitored `mailto:` address.
- `GOSVT_PUSH_WEBHOOK_SECRET`: a long random secret shared with the database webhook trigger.

Deploy both functions after setting the secrets:

```sh
supabase secrets set VAPID_PUBLIC_KEY="..." VAPID_PRIVATE_KEY="..." VAPID_SUBJECT="mailto:..." GOSVT_PUSH_WEBHOOK_SECRET="..."
supabase functions deploy push-public-key
supabase functions deploy send-push-notification
```

Keep the default JWT verification enabled. The public-key function is called by a signed-in user. The delivery function is called by the database using the service-role JWT plus the independent webhook secret.

## Supabase Vault values

After the migration is applied, add these three secrets to Supabase Vault. Use the project's exact HTTPS URL and the service-role key from the project's API settings:

- Name `gosvt_push_function_url`: value `https://<project-ref>.supabase.co`
- Name `gosvt_push_service_role_key`: value is the service-role key
- Name `gosvt_push_webhook_secret`: value must exactly match the Edge Function secret `GOSVT_PUSH_WEBHOOK_SECRET`

Use the SQL editor with the Vault API, for example:

```sql
select vault.create_secret('https://<project-ref>.supabase.co', 'gosvt_push_function_url');
select vault.create_secret('<service-role-key>', 'gosvt_push_service_role_key');
select vault.create_secret('<same-random-webhook-secret>', 'gosvt_push_webhook_secret');
```

Do not put any of these values in Git, browser code, issue comments, or screenshots. The migration deliberately skips push dispatch if a Vault value is missing, so in-app notification rows continue to work.

## End-to-end verification

1. Apply migrations in order, including the homework notification migration from the parent pull request and this Web Push migration.
2. Deploy both Edge Functions and configure the secrets above.
3. Sign in to GO SVT Maroc on a supported browser, enable notifications under **حسابي**, and confirm a row exists in `push_subscriptions` for that account.
4. Publish a test homework item or create another supported school notification.
5. Verify the in-app notification and the browser/device notification, including with the app page closed.
6. Confirm expired endpoints (HTTP 404/410) are removed and other delivery failures are logged without exposing endpoint keys.

CI source tests do not replace this hosted end-to-end test. This pull request does not apply migrations or configure production secrets.

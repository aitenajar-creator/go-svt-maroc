# School app entry point

The public school application is available at `/mobile-app.html`.

The homepage exposes it in two places:
- The main navigation, labelled in Arabic, French, and English.
- The homepage hero call to action, labelled in Arabic, French, and English.

The application uses the existing Supabase email/password session. Role-specific tiles are rendered from the signed-in user's active school memberships. School administration and platform-management operations require their corresponding database migrations to be applied to the production Supabase project before those controls can operate.

Do not grant platform-manager or school-administration roles from client-side profile metadata. Role assignment and authorization are enforced by the database policies and RPCs.

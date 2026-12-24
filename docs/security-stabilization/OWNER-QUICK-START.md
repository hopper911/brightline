# Owner quick start — security stabilization

This branch is not in production yet.

## Sign in

Use `/admin/login` and the existing access code. After this release, signing out ends the session on the server. A copied cookie stops working. Sessions also end after 2 hours idle or 8 hours total.

## Authenticator

Open **Settings**, then **Security**. You can enroll an authenticator and save the recovery codes. Sign-in will not ask for that code until `ADMIN_MFA_ENFORCED` is set to `1`. Leave that unset until the codes are saved and a lockout plan is agreed.

If `ADMIN_SESSION_SECRET` is rotated after enrollment, the authenticator secret must be enrolled again. Recovery codes still work until then.

## Do not

- Turn on accountant invitations or accountant uploads.
- Release a quarantined file by hand. There is no such control.
- Treat the figures in Accounting as filed tax numbers.

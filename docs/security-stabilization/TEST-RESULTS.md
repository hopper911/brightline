# Test results

December 23, 2026, commit `8aa20cf`. A test is listed only if it ran.

| Check | Passed | Failed | Skipped | Status |
| --- | --- | --- | --- | --- |
| Vitest, local database present | 866 | 0 | 23 | VERIFIED |
| Vitest files | 193 | 0 | 3 | VERIFIED |
| Vitest with `.env.development.local` hidden, as CI | 779 | 0 | 23 | VERIFIED |
| Accounting and session suites as `brightline_app_local` | 93 | 0 | 0 | VERIFIED |
| `tsc --noEmit` | 0 errors | | | VERIFIED |
| ESLint | 0 errors | | 96 warnings | VERIFIED |
| `npm run build` with type checking | succeeded | | | VERIFIED |
| Rehearsal migrations | 2 applied | 0 | | VERIFIED |
| Existing rehearsal table counts | 125 unchanged | 0 | | VERIFIED |
| Protected preview HTTP checks | 34 | 2 | | See note |
| Browser matrix | login, security page, accounting, sign-out | 0 | | VERIFIED |

The 23 skipped Vitest cases are the existing studio-os suites that skip without their own database marker.

## Preview note

The HTTP script reported 34 of 36. Both failures were script checks, not application failures:

- Anonymous visitors received 302 to Vercel login, not 401. Protection is on.
- The script looked for the literal `>Services<`. Production and the preview both carry Services in the nav payload with `visible: false`. This branch did not change navigation.

Confirmed preview behavior: public pages 200, anonymous admin redirect and API 401, wrong code 401, owner login 200 without MFA, cookie flags, owner pages 200, security page 200, direct accountant provisioning 403, CSP nonce, logout, copied cookie refused after logout.

Browser: protection page, public home, wrong-code path hit the login rate limit after the HTTP runs, later owner login reached `/admin`, security page showed the authenticator as not enrolled, accounting overview loaded, sign-out returned to login, and `/admin/accounting` redirected to login.

## Not run

- Production migration
- Production deployment
- Accountant login on the preview
- Load testing
- Tests against genuine client or financial records

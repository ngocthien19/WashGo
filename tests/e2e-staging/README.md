# Staging E2E tests

Browser tests that run against the deployed staging stack (Vercel frontend, Render backend, real database).
Unlike `tests/e2e`, no API call is mocked. All checks are read-only: nothing is created or changed on staging.

| Spec | Needs login | What it checks |
|---|---|---|
| `public.staging.spec.js` | No | Health endpoints, 401 for anonymous calls, CORS, guest pages showing real services and lockers, login error from the real backend |
| `customer.staging.spec.js` | Customer | Orders, order detail, profile, create-order catalogue, notifications, complaints match the backend; customer token is refused on admin endpoints |
| `roles.staging.spec.js` | Merchant, Shipper, Admin | Each role's lists and totals match the backend; non-admin tokens are refused on admin endpoints |

## Run

```bash
# 1. Sign in by hand once per role; sessions are saved to tests/e2e-staging/.auth/ (git-ignored)
npm run test:e2e:staging:login            # all roles, or: -- customer merchant
# 2. Run the suite (role specs are skipped when their session file is missing)
npm run test:e2e:staging
```

Override targets with `STAGING_FE_URL` and `STAGING_API_URL`. The `Staging E2E` workflow runs the guest specs daily and on demand.
Never commit files from `.auth/`: they contain live session tokens.

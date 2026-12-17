# Outstanding authorization register — Day 12 close

| Action | Status |
| --- | --- |
| Git commits per reviewed plan | **Required** |
| Push feature branch | **Required** for remote CI/preview |
| Open PR (non-production base) | Optional |
| Vercel protected preview deploy | **Required** for hosted demo |
| Neon empty branch for migrate reconstruct | Recommended |
| Bucket `studio-os-dev-assets` + scoped keys | Required for hosted delivery |
| Live OpenAI eval spend ceiling | Optional / deferred |
| n8n / email sandbox | Optional / deferred |
| Production deploy | **Forbidden** this sprint phase |

## Storage request (ready to approve)

- Provider: Cloudflare R2 or DigitalOcean Spaces (match existing stack)  
- Bucket: `studio-os-dev-assets` (private)  
- Region: same as current non-prod preference  
- Permissions: object R/W on that bucket only  
- Env: separate `R2_*` / `S3_*` staging vars — never production `brightline-images`  
- Verify: synthetic upload, signed URL expiry, cleanup  
- Cost: storage + request fees only (operator to confirm)

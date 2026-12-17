# Architecture trade-offs — talking points

1. **Monolith vs services** — Chose shared transactions and one deploy unit; accept coupling to marketing app releases.  
2. **Local processing vs serverless Sharp** — Chose predictable CPU and avoided Vercel transfer burn; accept non-portable local disk until isolated bucket.  
3. **Mock AI first** — Chose safety and testability; accept incomplete live eval story.  
4. **Notification activity bus** — Chose speed; accept weaker query ergonomics vs first-class activity table.  
5. **Note-based TEST flags** — Chose zero migration for finance demos; accept scan-based classification + completeness flags.  
6. **Staging before prod** — Chose risk control; accept that hosted demo is still pending authorization.

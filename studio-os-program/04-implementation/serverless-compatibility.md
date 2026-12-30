# Serverless compatibility — Day 12

| Concern | Hosted (Vercel) | Local operator |
| --- | --- | --- |
| Persistent filesystem / Lightroom exports | **Not available** across invocations | Primary ingest path |
| Sharp derivative generation | Possible but CPU/time limited; prefer CLI | `studio-os-ingest` |
| Local ZIP / temp files | Ephemeral `/tmp` only | OK |
| Process-local rate limits / dedupe Sets | Weak under multi-instance | Durable DB keys for automation |
| Background polling workers | Use cron/queue when approved | `studio-os:automations` CLI |
| Asset bytes | Require isolated object storage | `.studio-os-local-storage/` |

**Rule:** Hosted staging must not claim persistent local delivery works without verified cloud storage.

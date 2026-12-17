# 15-minute technical walkthrough outline

1. **Context (1m)** — Existing Bright Line monolith, truth locks, studio-os-dev isolation  
2. **Domain map (2m)** — `lib/modules` boundaries + shared authz/logging  
3. **Convert transaction (2m)** — code path + idempotency + tests  
4. **Assets (2m)** — validate → checksum → Sharp → local storage abstraction  
5. **Galleries/delivery (2m)** — session scoping, revision approval  
6. **Finance governance (1m)** — Decimal, TEST markers, completeness  
7. **AI (1.5m)** — disabled default, mock provider, contracts, HITL  
8. **Outbox (2m)** — lease, retry, durable replay/delivery  
9. **BI (1m)** — metric registry vs traffic analytics  
10. **Release (1.5m)** — clean build, proxy health fix, blockers, NO-GO prod  

Stop before claiming hosted/live/cloud verification.

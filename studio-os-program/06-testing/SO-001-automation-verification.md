# SO-001 automation verification

Synthetic fixtures on studio-os-dev only.

## Scenario A — Customer inquiry

1. `createLeadFromPublicInquiry` → StudioLead  
2. Outbox `lead.created` PENDING  
3. `processAutomationBatch` → `new_lead_notify` SUCCEEDED  
4. StudioNotification `new_inquiry:{leadId}`  
5. Mock email + webhook metadata  
6. Reprocess → no duplicate notification  

**Result:** PASS

## Scenario B — Follow-up reminder

1. Overdue `followUpDate` on actionable lead  
2. `scanFollowUpsDue` emits once (`idempotencyKey` = lead+day)  
3. Rescan → `created: false`  
4. Process → single `follow_up:` notification  

**Result:** PASS

## Scenario C — Client approval

1. Convert lead → READY media → gallery publish → selections → approve  
2. Outbox `gallery.approved`  
3. `gallery_approved_notify` SUCCEEDED with `autoDelivery: false`  
4. Zero `StudioDeliveryPackage` rows for project  

**Result:** PASS

## Scenario D — Failure recovery

1. Force transient handler failure → `RETRY_SCHEDULED`  
2. Clear force → SUCCEEDED  
3. Re-execute SUCCEEDED short-circuit  

**Result:** PASS

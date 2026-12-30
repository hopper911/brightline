# Success metrics — measurement methods only

**Baseline values are intentionally blank.** Day 1 did not invent financial or operational baselines.

| Metric | Definition | Measurement method | Data source candidates | Baseline |
| --- | --- | --- | --- | --- |
| Lead response time | Time from inquiry create → first human response | Diff timestamps: ContactMessage/Lead createdAt vs first outbound email or status change | Neon Lead/StudioLead; StudioEmailMessage; Resend logs | TBD — owner |
| Client onboarding time | Inquiry accepted → StudioClient + project created | Diff Lead qualified → StudioClient.createdAt + StudioProject.createdAt | Neon | TBD |
| Administrative hours per project | Owner time on non-shoot tasks | Time tracking or weekly estimate log (manual until instrumented) | Manual sheet / future Activity log | TBD |
| Lead conversion rate | Qualified leads → booked projects / period | Count StudioLead outcomes vs StudioProject created | Neon; Airtable if still SoT | TBD |
| Asset processing time | Export land → R2 keys ready | Watcher logs timestamps vs sheet/R2 object times | tools logs; Sheet; R2 | TBD |
| Client approval turnaround | Gallery shared → selections complete | GalleryAccessLog / selection timestamps | Neon Gallery* / StudioGallery* | TBD |
| Delivery turnaround | Approval complete → package available | DeliveryPackage createdAt − selection complete | Neon DeliveryPackage | TBD |
| Invoice processing time | Delivery ready → invoice sent | StudioInvoice created/sent timestamps | Neon; Stripe | TBD |
| Workflow failure rate | Failed automation runs / total runs | AutomationRun status; n8n execution errors; watcher errors | Neon AutomationRun; n8n; local logs | TBD |
| Manual data entry frequency | Count of fields retyped across systems | Spot audit: Airtable vs Neon vs Sheet for same job | Manual audit checklist | TBD |

## Instrumentation gaps [Fact]

- No verified production dashboard aggregating the above.
- `AnalyticsSnapshot` model exists but Day 1 did not verify populated metrics.
- Dual CRM (Airtable + Neon) makes conversion math unreliable until SoT chosen.

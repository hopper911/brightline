# Website information architecture — MiroTech Solutions

**Status:** Content specification only. Do not publish or deploy from this package.

**Local site inspected:** `/Users/kiril/Desktop/Mirotech/mirotech-solutions` (Next.js). Current public routes include Home, Work, Journal, About, Contact, Resume, Privacy, plus admin. Brand assets exist under `public/brand/` (wordmark/mark PNGs). Full file reads were intermittently blocked by filesystem contention during Day 14; **preserve existing brand assets and any owner edits**. Do not invent a second brand system.

**Recommended primary navigation (commercial reposition):**

| Nav item | Path (proposed) | Purpose |
| --- | --- | --- |
| Home | `/` | Positioning + CTA |
| Services | `/services` | Four pillars |
| Approach | `/approach` | Six-stage methodology |
| Case Study | `/case-study/studio-os` | Studio OS only |
| Contact | `/contact` | Inquiry |

**Do not** add top-nav items per technology (Next.js, Prisma, OpenAI, etc.).

## Homepage sections (order)

1. Business-oriented hero (tagline + one CTA)
2. Four service pillars (summary)
3. Business problems addressed
4. Forward Deployed Engineering methodology (short)
5. Studio OS flagship case study teaser (local RC status labeled)
6. Technical capabilities (outcome language, not stack laundry list)
7. Contact CTA

## Secondary pages

- `/services` + `/services/{pillar-slug}` (four pillars)
- `/approach`
- `/case-study/studio-os` (+ optional deep links to Day 13 evidence when published)
- `/about`
- `/contact`
- `/services/business-technology-assessment` (Package A offer)

## Explicit non-goals for this IA

- Multi-project portfolio gallery of unrelated apps  
- Fake testimonials  
- “Production live” Studio OS claims  
- Automated publishing from this documentation folder  

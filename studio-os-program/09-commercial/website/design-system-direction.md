# Design system direction — MiroTech commercial site

**Do not publish. Preserve existing MiroTech brand assets** (`public/brand/mirotech-*.png`). Align with enterprise editorial direction used in Day 13 case study visuals.

## Principles

- Architectural clarity over decoration  
- Professional typography; restrained motion  
- Meaningful diagrams and verified evidence when available  
- No fabricated product screenshots  
- No excessive gradients or generic “AI network” stock art  

## Typography hierarchy (proposed)

| Role | Treatment |
| --- | --- |
| Display / hero | Existing site display font if present; otherwise restrained serif or geometric sans already in use |
| H1–H3 | Clear scale; generous line-height |
| Body | 16–18px equivalent; max ~65ch for prose |
| Meta / captions | Smaller, muted |

Do not introduce Inter/Roboto as a “rebrand” if the site already has a defined stack—**extend what exists**.

## Layout grid

- Desktop: 12-column, ~1120–1200px content max  
- Generous section padding (80–120px vertical desktop)  
- Single composition heroes; avoid dashboard-like first viewports  

## Color usage

- Prefer existing MiroTech palette (charcoal / off-white / restrained accent from current CSS variables)  
- High contrast for text  
- Accent sparingly for CTAs and diagram highlights  
- Avoid purple-on-white SaaS clichés and playful neon  

## Spacing

- Consistent 4/8px rhythm  
- Section separators: fine rules or whitespace, not heavy cards  

## Service presentation

- Four pillars as a text grid or linked list with short problem→outcome copy  
- Not icon-card spam  

## Technical diagrams

- Prefer Mermaid/SVG from Studio OS architecture package  
- Caption every diagram with what it proves and what it does **not** prove  

## Case study evidence

- Honest status banner: local release candidate; production NO-GO  
- Test/build tables from verification evidence  
- Screenshot slots labeled “pending verified capture” until real assets exist  

## Responsive

- Mobile: stacked sections; sticky minimal nav  
- Touch-friendly CTA  

## Accessibility

- WCAG AA contrast targets  
- Focus states; semantic headings  
- Do not rely on color alone for status  

## Contact conversion

- Short form: name, business, email, problem summary, optional budget band  
- Confirmation copy without promising timelines  
- Never ask for passwords in the form  

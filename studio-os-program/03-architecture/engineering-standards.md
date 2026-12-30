# Studio OS engineering standards

## Naming

- Modules: `lib/modules/<name>/`  
- Services: `PascalCase` classes or `camelCase` functions consistent with nearby code  
- Events: `domain.action` (`lead.created`)  
- DB: Prisma `Studio*` for ops SoT  

## TypeScript

- Strict types at boundaries; Zod parse external input  
- No `any` in new module façades without justification  

## Module boundaries

- Depend only per dependency matrix  
- No cross-module deep imports into another module’s internals — use public `index.ts`  

## Validation / errors

- Zod at HTTP and worker edges  
- Domain errors → typed results; HTTP map to 401/403/404/409/422/429/500  
- Never leak stack traces or secrets to clients  

## API responses

- JSON `{ data }` / `{ error: { code, message } }` for new endpoints  
- Preserve existing shapes when editing legacy routes  

## Database

- Prisma only through module repos  
- Transactions for aggregate + outbox  
- No migrate on deploy without gate  

## Logging

- `correlationId`, module, action, durationMs  
- Redact emails/tokens  

## Testing

- New domain logic ships with unit tests  
- State machine changes require transition tests  
- E2E for SO-001 path before calling MVP done  

## Docs / Git

- Architecture changes → ADR  
- Branches: `architecture/*`, `feature/studio-os-*`  
- Commits: imperative summary + why  
- PR review: security checklist (CSRF/MIME/SSRF/Sheet formulas)  
- DoD: tests, types, no secret, acceptance linked  

## Cursor

Proposed rules live in `proposed-cursor-rules.md` — **do not auto-replace** existing `.cursor/rules`.

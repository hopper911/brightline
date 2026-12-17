# Reviewed commit plan — Day 12 (NOT EXECUTED)

Await explicit authorization before any `git commit` / `git push`.

Prefer **capability-grouped** commits (not one mega-commit), excluding Desktop noise and secrets:

1. Shared foundation (`lib/shared/**`)  
2. CRM + contact integration  
3. Onboarding / convert / projects  
4. Assets + Day 6 migration  
5. Galleries / delivery / finance + Day 7  
6. Studio AI + Day 8  
7. Automation + Day 9  
8. Analytics + Day 10  
9. Reliability Day 11 + health + durable tables  
10. Day 12 release engineering (sharp pin, proxy fix, playwright auth script, docs)  

Messages should state **why** (hardening / capability), not file lists.

Exclude: `.env*`, `e2e/.auth/**`, `.studio-os-local-storage/**`, parent Desktop personal files.

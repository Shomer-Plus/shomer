# ADR-0012: Open-Source Community Governance, Site Reporting & Growth Playbook

- **Status:** Accepted
- **Date:** 2026-12-15
- **Related Issue:** #43

## Context
Shomer+'s core mission is to remain 100% free and open-source for anyone who needs protection, while welcoming community developers, security auditors, and B2B shop partners. Without clear contribution guidelines, responsible vulnerability disclosure, and structured false-positive reporting templates, community contributions stall.

## Decision
1. **Standard Open-Source Community Health Files:**
   - `CONTRIBUTING.md`: Clear bilingual onboarding covering Matt Pocock TDD rules, ESLint domain boundaries, local Docker Postgres setup, and PR quality gates.
   - `SECURITY.md`: Responsible vulnerability disclosure policy + explicit Anti-Lockout & Zero-Browsing-Log privacy guarantees.
   - `.github/ISSUE_TEMPLATE/bug_report.md` & `.github/ISSUE_TEMPLATE/site_report.md`: Fast 30-second forms for reporting bugs, false-positive blocks (e.g., Israeli banks/services), or missed harmful sites.
2. **Organic Growth & Google Search Console Playbook (`docs/GROWTH-AND-SEO-PLAYBOOK.md`):**
   - Actionable zero-budget launch checklist covering Google Search Console verification, sitemap submission, community outreach, and B2B shop partner onboarding.

## Consequences
- Turns `Shomer-Plus/shomer` into a credible, welcoming, contributor-ready open-source project on GitHub.

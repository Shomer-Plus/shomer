## Summary

<!-- Describe what this PR changes and why. -->

## Type of Change

- [ ] Bug fix
- [ ] New feature
- [ ] Security / Anti-lockout hardening
- [ ] Documentation / UI polish

## Verification Checklist

- [ ] `cd apps/web && pnpm exec tsc --noEmit` passes
- [ ] `cd apps/web && pnpm exec eslint .` passes
- [ ] `cd apps/web && pnpm test` passes against PostgreSQL
- [ ] `cd apps/web && pnpm build` succeeds
- [ ] No host OS DNS/Firewall/Registry changes were executed during testing
- [ ] No secrets, `.env.local`, `.exe`, or video files are included

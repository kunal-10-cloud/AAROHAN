---
name: add-screen
description: Add or change a React screen under web/src/<area>/ with i18n bundles (en/hi/hinglish), API calls through shared/api.ts, MSW mocks from contract fixtures, and accessibility rules. Use for any UI work in web/.
---

# Add a screen

- Put the screen in `web/src/<area>/` (`citizen`, `hospital`, `district`, `authority`, `admin`), wired through that area's `index.tsx`. `web/src/App.tsx` gets one route line per area at most.
- **Data**: call the API with `api()` from `web/src/shared/api.ts` and `@tanstack/react-query`, the same way `web/src/citizen/data.ts` does. Types follow `contracts/openapi.yaml`.
- **Mocks**: the screen must work with mocks on. If its endpoint has no handler in `web/src/mocks/handlers.ts`, run `contract-change`.
- **i18n**: put every string in `web/src/<area>/i18n/{en,hi,hinglish}.json` under the area's namespace. No hard-coded copy.
- **Data honesty** (D-42): every number shows its Real / Modelled / Estimated / Demo data badge.
- **Accessibility** (do not cut): use real `<button>` and `<label>` elements, keep focus visible, make tap targets at least 44px, keep text contrast at 4.5:1 or more, and never use colour as the only signal (risk levels need text). The layout is mobile-first (D-40).
- Check: run `cd web && npm run lint && npm run build`, then `make web` and click through with mocks, then against `make api`.

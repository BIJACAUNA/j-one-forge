# j-one-forge

This repo is the template every J-One tool is created from (`npm run create`) and the source of the J-One design system:
https://claude.ai/artifact/LBhTYEHtKQWMnZjh8c1KMc

## Keep the design system in sync
When a change touches any of these, re-sync the design system from this repo as part of the same task (after the code change is committed), so its tokens, notes and component previews match the new commit:
- `src/styles.css` (colors, radius, shadows)
- `src/components/graficos/cores.ts` (chart colors)
- layout: `src/components/app-sidebar.tsx`, `src/components/barra-superior.tsx`, `src/components/page-header.tsx`
- table: `src/routes/exemplo-tabela.tsx`
- filters: `src/components/filtros/*`
- KPI and charts: `src/components/graficos/kpi.tsx`, `src/components/graficos/painel.tsx`
- the logo in `public/`

Re-sync means: read the design system back, update only what changed (keep notes written on the page), record the new commit, and tell the user what changed. Ask before removing tokens the code no longer has.

This file is excluded from `npm run create` (see `EXCLUDE` in `scripts/forge.mjs`), so generated tools do not inherit this rule.

When `src/styles.css` or `src/components/graficos/cores.ts` changes, also refresh the copies in `~/dev/contratos/design/` (`jone-theme.css` = this `styles.css` without its first three import lines, `cores.ts`), updating the commit in their header comment. Frontend sessions align their apps from those copies through the `jacauna-ui` skill.

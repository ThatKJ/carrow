# Carrow Phase 5 — Live Product & UX Audit

**Audit Date:** December 2026 | **Environment:** Local production build (`http://localhost:3010`, Harborline Commercial Properties LLC demo) | **Viewports Tested:** Desktop `1440x900`, Mobile `390x844`

---

## 1. Baseline Scorecard (Before Phase 5 Redesign)

| # | Area | Score / 10 | Key Evidence-Based Problem Observed Live | Planned Phase 5 Fix |
| :-: | :--- | :---: | :--- | :--- |
| 1 | **Visual Quality** | 6.5 | Clean monochrome base, but KPI grid sprawls 2x2 on 1440px, secondary confidence strip misaligns baselines on 2-line headers, and charts are uniform black bars. | Warm paper-and-ink Carrow Design System (`#FAFAF9` / `#FFFFFF` / `#141413`), 4-column desktop KPI rhythm, aligned baselines, semantic chart accents. |
| 2 | **Usability** | 6.0 | Engineering jargon (`bbox grounding`, `TSV bbox`, `SQL Ground Truth`, `PAYLOAD`, `Api`) breaks immersion for non-technical property managers. | Replace all user-facing technical jargon with plain human language; move pipeline mode under a subtle `Advanced` disclosure. |
| 3 | **Navigation** | 7.5 | Sidebar & `Cmd+K` Command Palette work reliably, but sidebar truncates org name and shows dev copy (`Tenant Isolated`). | Calm org header, plain-language Command Palette labels, clean mobile drawer. |
| 4 | **Information Architecture** | 6.5 | Case Workspace duplicates contradiction text across two stacked banners and shows stale `Suggested Next Steps` even when a TaskLink/Approval already exists. | Deduplicate banners, badge conflicting `Observed Facts`, dynamically filter completed steps, reveal advanced details on demand. |
| 5 | **Workflow Efficiency** | 6.5 | Approval Centre uses identical `Approve & Record` CTA on Security Quarantine items; `/login` demo button still references old `northshore-demo.local` email. | Distinct `Release from Quarantine` vs `Block & Archive` buttons; update `/login` quick-fill to `maya@harborline-demo.local`. |
| 6 | **Document Experience** | 7.0 | Split-screen SVG bbox viewer works well, but Inbox leads with raw system filenames (`20_prompt_injection_bypass.png`) and `129ms` telemetry. | Lead with readable titles/intents + clear status/next-step cues; format currency (`$2,000,000.00`) and humanize `snake_case`. |
| 7 | **AI Usefulness** | 7.0 | Case Execution Assistant is accurate and advisory-labeled, but repeated contradiction copy and didn't link inline to resolution. | Single concise Next Obvious Action bar with clear primary CTA and SLA escalation button. |
| 8 | **Performance** | 8.5 | Server ready in `<800ms`; zero console errors across all routes; instant search and transitions. | Add skeleton loading states instead of plain centered text spinners. |
| 9 | **Accessibility** | 7.0 | Good semantic headings and `aria-label`s, but focus rings and high-contrast status indicators can be tightened. | Standardize focus-visible rings and WCAG AA contrast across all buttons, inputs, and badges in `src/components/ui.tsx`. |
| 10 | **Mobile Experience** | 4.5 | `/app/inbox` table is `848px` wide inside a `358px` viewport (`~490px` horizontal overflow), clipping status pills mid-word; `/app` 3-col strip crams labels. | Dedicated mobile card list (`md:hidden`) for Inbox & Cases; responsive `grid-cols-1 sm:grid-cols-3` strips; zero horizontal overflow. |
| 11 | **Onboarding** | 5.0 | New org lands on empty KPIs without a guided 4-step Monday-morning checklist. | Add calm, dismissible 4-step Getting Started checklist on Command Centre linking directly to Workflow Pack, Upload, TaskLink/Approval, and Verified Closure. |
| 12 | **Enterprise Trust** | 8.0 | Live PostgreSQL 17 RLS, hash-chained audit ledger, and server closure gates are rock-solid; Approval quarantine CTA clarity needs tightening. | Clear quarantine warning copy, plain-English audit summaries, consistent ROI math (`0` TaskLinks completed = `0` follow-ups avoided). |
| 13 | **Error Recovery** | 7.5 | Form errors and closure-gate `409` messages display cleanly; dead-letter retry exists in Settings. | Standardize inline alert banners and preserve user input on failed requests. |
| 14 | **Analytics** | 6.5 | Mixes `Avg Latency / Doc 167ms` with business KPIs; shows `0h` instead of `<1m`; follow-up math contradicted `0` completed TaskLinks. | Separate business KPIs from collapsible System Health; fix `< 1m` formatting and exact follow-up math; add semantic bar colors. |
| 15 | **Overall Product Quality** | **6.8** | Strong technical engine underneath, but surface UX still feels partially engineered-for-engineers rather than effortless for property managers. | Execute Phase 5 "Simple on the surface. Powerful underneath." transformation across all core screens. |

---

## 2. Carrow Visual Design System Specification

- **Aesthetic Direction:** Warm Paper & Ink — calm, high-trust enterprise clarity inspired by the restraint of Linear, Stripe, and Ramp without copying any of them.
- **Color Palette:**
  - Canvas: `#FAFAF9` (warm stone paper) | Surface: `#FFFFFF` (crisp cards) | Subtle: `#F5F5F4`
  - Primary Ink: `#141413` | Secondary Ink: `#57534E` | Muted Ink: `#78716C`
  - Borders: `#E7E5E4` (default) / `#D6D3D1` (hover/strong)
  - Functional Accents (restrained, strictly meaningful): Action Indigo/Slate `#141413` primary CTA, Trust Emerald `#047857`, External TaskLink Violet `#6D28D9`, Warning Amber `#B45309`, Danger Rose `#BE123C`.
- **Typography:** Clean sans-serif (`Inter` / system) with tight `-0.02em` headings (`22px` page title, `14px` section title, `13px` body) and tabular monospace (`font-mono-data`) strictly for case numbers, dates, currency, and counts.
- **Spacing & Hierarchy:** 4px/8px grid, max 4 KPI cards in a single row on desktop, progressive disclosure for advanced controls (`<details>` / collapsible sections), and dedicated mobile card layouts below `768px`.

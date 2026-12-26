# Design System — Carrow

> **Aesthetic Direction:** Calm, crisp, architectural precision inspired by **Linear, Vercel, Stripe, Ramp, and Notion**. Zero rainbow AI gradients, zero glassmorphism blobs, zero fake glowing orbs, zero cluttered widgets.

## 1. Color Tokens
| Token | Hex | Usage |
|---|---|---|
| `--bg-canvas` | `#FFFFFF` | Main workspace & marketing background |
| `--bg-subtle` | `#FAFAFA` | Sidebars, review rails, table headers |
| `--bg-muted` | `#F4F4F5` | Hover states, segmented tabs, input fills |
| `--border` | `#E4E4E7` | Hairline 1px borders everywhere (structural clarity over drop shadows) |
| `--border-strong` | `#D4D4D8` | Active inputs, buttons |
| `--ink-primary` | `#09090B` | Headings, primary data, primary dark buttons |
| `--ink-secondary` | `#52525B` | Body copy, labels |
| `--ink-muted` | `#71717A` | Timestamps, metadata, placeholders |
| `--accent` | `#2563EB` | Active evidence links, bounding-box selection, keyboard focus rings |
| `--status-ok` | `#059669` / `#ECFDF5` | Verified, approved, closed, valid hash chain |
| `--status-warn` | `#B45309` / `#FFFBEB` | Needs human review, low confidence, expiring soon |
| `--status-danger` | `#BE123C` / `#FFF1F2` | Overdue SLA, rejected, prompt-injection security flag |
| `--status-link` | `#6D28D9` / `#F5F3FF` | TaskLink active / awaiting external counterparty |

## 2. Typography
- **UI & Headings:** `Inter` / system geometric sans (loaded via `next/font/google` with crisp fallback). Tight negative tracking (`-0.025em` to `-0.035em`) on headings.
- **Data / IDs / Provenance:** `JetBrains Mono` (`tabular-nums`) for case IDs (`CRW-2026-0001`), SHA-256 hashes, confidence percentages, dates, and OCR bbox coordinates.

## 3. Elevation, Radius & Motion
- **Borders > Shadows:** Hairline `1px solid #E4E4E7` separators; subtle `0 1px 2px rgba(0,0,0,0.04)` only on floating popovers/cards.
- **Radius:** `6px` inputs/buttons/badges, `8px` panels, `12px` modals/outer frames.
- **Density:** Crisp B2B density — compact table rows (`44px`), generous reading space on split-screen document review (`60% scan / 40% structured evidence`).
- **Accessibility:** Keyboard focus rings (`2px solid #2563EB` offset), `aria-label` on icon buttons, semantic contrast ≥4.5:1.

# Security Architecture — Carrow

## 1. Defense-in-Depth Layers
1. **Authentication:** Passwords hashed with Node `crypto.scryptSync` + 16-byte random salt; verified using `crypto.timingSafeEqual`. Sessions use HMAC-SHA256 signed cookies (`HttpOnly`, `SameSite=Lax`, `Secure` in production, 7-day TTL).
2. **Authorisation (RBAC):** Server-side `requireRole(session, allowedRoles)` helper on every mutating route. Security-quarantined documents can *only* be cleared by `admin` or `owner`.
3. **Tenant Isolation:** Every database helper requires `orgId`. File streaming routes verify `doc.org_id === session.orgId` AND resolve storage paths strictly inside `.data/storage/` using a containment check (`resolved.startsWith(storageRoot)`).
4. **Upload Hardening:**
   - 20 MB max upload size.
   - Allowlist of MIME types + extension + **magic-byte verification** (PDF `%PDF-`, PNG `\x89PNG`, JPEG `\xff\xd8\xff`, WEBP `RIFF...WEBP`, UTF-8 plain text/EML).
   - Server-generated UUID storage keys (original filename never touches filesystem).
   - Responses serve `X-Content-Type-Options: nosniff` and safe `Content-Disposition`.
5. **Untrusted-Document & Prompt-Injection Firewall:**
   - Raw OCR/document text is treated strictly as **inert data**, never concatenated into tool calls or approval directives.
   - Deterministic scanner (`src/lib/security-scanner.ts`) detects instruction overrides (`ignore previous instructions`, `system prompt`, `auto-approve`, `override policy`, hidden-instruction phrases, suspicious webhook/exfil URLs, wire-transfer pressure cues).
   - Flagged documents receive `status = 'quarantined'`, `security_flags[]`, automatic creation of a `security_quarantine` Approval item, and hard block on automated routing/closure.
6. **External TaskLink Security:**
   - `crypto.randomBytes(32).toString('base64url')` (256-bit entropy).
   - Only `SHA-256(token)` is persisted in SQLite/Postgres — DB leak cannot expose active links.
   - Enforces expiry check, revocation check, view counter, single-submission lock (once submitted, no silent overwrites), and returns *only* minimal scoped request metadata.
7. **Tamper-Evident Audit Ledger:**
   - Every sensitive mutation computes `entry_hash = SHA-256(prev_hash + '|' + canonicalJSON(event))`.
   - `verifyAuditChain(orgId)` walks from genesis (`"GENESIS"`) recomputing every link and reporting exact sequence number if any row was modified or deleted.
8. **HTTP Security Headers:** Configured in `next.config.ts` (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`).
9. **Logging Hygiene:** Structured logs record IDs, timings, status codes, and error classes — **never** raw document text, passwords, tokens, or API keys.

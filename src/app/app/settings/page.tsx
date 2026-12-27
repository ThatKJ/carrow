"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { StatusBadge, PriorityLabel, formatShortDate, humanizeLabel } from "@/components/status-badge";
import { AlertBanner, PageHeader, PageSkeleton } from "@/components/ui";

interface SettingsPayload {
  org: {
    id: string;
    name: string;
    slug: string;
    default_retention_days: number;
    confidence_threshold: number;
    local_only_extraction: number;
  };
  team: Array<{ id: string; name: string; email: string; role: string; created_at: string }>;
  invites: Array<{ id: string; email: string; role: string; status: string; expires_at: string }>;
  routingRules: Array<{
    intent: string;
    department: string;
    default_sla_hours: number;
    requires_approval: number;
    priority: string;
  }>;
  apiKeys: Array<{
    id: string;
    name: string;
    key_prefix: string;
    last_used_at: string | null;
    revoked_at: string | null;
    created_at: string;
  }>;
  deadLetterJobs: Array<{
    id: string;
    job_type: string;
    entity_id: string;
    attempts: number;
    last_error: string;
    updated_at: string;
  }>;
  adapters: Array<{
    id: string;
    label: string;
    configured: boolean;
    mode: string;
    detail: string;
  }>;
}

const PACKS = [
  ["commercial_property", "Commercial property", "COIs, municipal citations, lease addenda, AP"],
  ["insurance_tpa", "Insurance MGAs and TPAs", "FNOL claims, endorsements, subrogation"],
  ["legal_operations", "Legal and compliance", "Statutory notices, redlines, regulatory"],
  ["procurement_ap", "Procurement and AP", "Invoices, W-9 updates, POD exceptions"],
] as const;

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)] gap-x-10 gap-y-4 py-8 border-t border-line">
      <div>
        <h2 className="text-[15px] font-semibold tracking-[-0.018em]">{title}</h2>
        <p className="mt-1 text-[13px] leading-[1.55] text-muted max-w-[420px]">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [threshold, setThreshold] = useState(0.72);
  const [retention, setRetention] = useState(365);
  const [localOnly, setLocalOnly] = useState(true);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("reviewer");
  const [keyName, setKeyName] = useState("");
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/settings");
    if (res.ok) {
      const json = (await res.json()) as SettingsPayload;
      setData(json);
      setThreshold(json.org.confidence_threshold);
      setRetention(json.org.default_retention_days);
      setLocalOnly(json.org.local_only_extraction === 1);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveOrg(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        confidenceThreshold: threshold,
        defaultRetentionDays: retention,
        localOnlyExtraction: localOnly,
      }),
    });
    const json = await res.json();
    if (!res.ok) setErr(json.error || "Could not save settings.");
    else {
      setMsg("Organisation policy updated.");
      await load();
    }
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const res = await fetch("/api/settings/invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
    });
    const json = await res.json();
    if (!res.ok) setErr(json.error || "Could not invite user.");
    else {
      setInviteEmail("");
      setMsg(`Invite created for ${json.email} (${json.note})`);
      await load();
    }
  }

  async function createKey(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setNewKey(null);
    const res = await fetch("/api/settings/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: keyName }),
    });
    const json = await res.json();
    if (!res.ok) setErr(json.error || "Could not create API key.");
    else {
      setKeyName("");
      setNewKey(json.key);
      setCopied(false);
      await load();
    }
  }

  async function revokeKey(id: string) {
    await fetch(`/api/settings/api-keys?id=${id}`, { method: "DELETE" });
    await load();
  }

  async function retryJob(id: string) {
    setErr(null);
    setMsg(null);
    const res = await fetch(`/api/settings/jobs/${id}/retry`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) setErr(json.error || "Job retry failed.");
    else {
      setMsg(`Job ${id} retried successfully (${json.status}).`);
      await load();
    }
  }

  async function applyWorkflowPack(packId: string) {
    setErr(null);
    setMsg(null);
    const res = await fetch("/api/settings/packs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ packId }),
    });
    const json = await res.json();
    if (!res.ok) setErr(json.error || "Could not apply workflow pack.");
    else {
      setMsg(`Applied workflow pack: ${json.packName}. Routing rules updated.`);
      await load();
    }
  }

  if (!data) {
    return <PageSkeleton rows={6} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Review thresholds, routing, team access, API keys, and integration status."
      />

      {msg && <AlertBanner tone="success">{msg}</AlertBanner>}
      {err && <AlertBanner tone="error">{err}</AlertBanner>}

      {data.deadLetterJobs.length > 0 && (
        <section className="panel overflow-hidden !border-amber-200">
          <h2 className="px-5 py-3.5 panel-title bg-amber-50/60 border-b border-amber-200">
            {data.deadLetterJobs.length === 1
              ? "1 job failed and needs a retry"
              : `${data.deadLetterJobs.length} jobs failed and need a retry`}
          </h2>
          <div className="divide-y divide-line">
            {data.deadLetterJobs.map((j) => (
              <div key={j.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 basis-[240px]">
                  <div className="font-mono-data text-[13px]">{j.job_type}</div>
                  <div className="mt-0.5 text-[12.5px] text-muted break-all">
                    {j.entity_id}, {j.attempts} attempts
                  </div>
                  <div className="mt-0.5 text-[12.5px] text-rose-700 break-words">{j.last_error}</div>
                </div>
                <button onClick={() => retryJob(j.id)} className="btn btn-secondary btn-sm">
                  Retry job
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div>
        <Section
          title="Automation and privacy"
          description="When a person has to look, how long records stay, and where extraction runs."
        >
          <form onSubmit={saveOrg} className="panel p-5">
            <div className="grid sm:grid-cols-2 gap-x-8 gap-y-6">
              <div>
                <div className="flex items-baseline justify-between">
                  <label htmlFor="threshold" className="field-label">Review confidence threshold</label>
                  <span className="text-[13px] font-medium tabular-nums">{Math.round(threshold * 100)}%</span>
                </div>
                <input
                  id="threshold"
                  type="range"
                  min={0.4}
                  max={0.95}
                  step={0.02}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="w-full accent-black h-9"
                />
                <p className="text-[12.5px] leading-[1.5] text-muted">
                  Documents below this score go to human review.
                </p>
              </div>
              <div>
                <label htmlFor="retention" className="field-label">Retention window (days)</label>
                <input
                  id="retention"
                  type="number"
                  min={30}
                  max={3650}
                  value={retention}
                  onChange={(e) => setRetention(Number(e.target.value))}
                  className="field w-full tabular-nums"
                />
              </div>
            </div>
            <div className="mt-6 pt-5 border-t border-line flex flex-wrap items-center justify-between gap-4">
              <label htmlFor="localOnly" className="flex items-center gap-2.5 text-[13.5px]">
                <input
                  id="localOnly"
                  type="checkbox"
                  checked={localOnly}
                  onChange={(e) => setLocalOnly(e.target.checked)}
                  className="w-4 h-4 accent-black"
                />
                Enforce local-only extraction (zero cloud egress)
              </label>
              <button type="submit" className="btn btn-primary">Save policy</button>
            </div>
          </form>
        </Section>

        <Section
          title="Routing rules"
          description="Where each kind of document goes, how fast, and whether a person must approve."
        >
          <div className="panel overflow-hidden">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-surface border-b border-line">
                <tr>
                  <th className="th pl-5">Intent</th>
                  <th className="th hidden sm:table-cell">Department</th>
                  <th className="th">SLA</th>
                  <th className="th hidden sm:table-cell">Priority</th>
                  <th className="th pr-5 text-right">Approval</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.routingRules.map((r) => (
                  <tr key={r.intent}>
                    <td className="py-3 pl-5 pr-3 font-medium">
                      {humanizeLabel(r.intent)}
                      <span className="sm:hidden block mt-0.5 text-[12.5px] font-normal text-muted">
                        {r.department}
                      </span>
                    </td>
                    <td className="py-3 px-3 hidden sm:table-cell text-ink-soft">{r.department}</td>
                    <td className="py-3 px-3 text-ink-soft tabular-nums whitespace-nowrap">{r.default_sla_hours} h</td>
                    <td className="py-3 px-3 hidden sm:table-cell"><PriorityLabel value={r.priority} /></td>
                    <td className="py-3 pl-3 pr-5 text-right">
                      {r.requires_approval ? (
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Check className="w-3.5 h-3.5" strokeWidth={2.4} /> Required
                        </span>
                      ) : (
                        <span className="text-muted">Optional</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section
          title="Workflow packs"
          description="Applying a pack updates your routing rules, SLA timers, and approval policies for that industry."
        >
          <div className="panel divide-y divide-line">
            {PACKS.map(([id, title, desc]) => (
              <div key={id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium">{title}</div>
                  <div className="mt-0.5 text-[12.5px] leading-[1.5] text-muted">{desc}</div>
                </div>
                <button
                  onClick={() => applyWorkflowPack(id)}
                  aria-label={`Apply ${title} pack`}
                  className="btn btn-secondary btn-sm shrink-0"
                >
                  Apply pack
                </button>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Team" description="Who can see this workspace, and what they can decide.">
          <div className="panel overflow-hidden">
            <div className="divide-y divide-line">
              {data.team.map((m) => (
                <div key={m.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium truncate">{m.name}</div>
                    <div className="text-[12.5px] text-muted truncate">{m.email}</div>
                  </div>
                  <span className="shrink-0 text-[13px] text-ink-soft">{humanizeLabel(m.role)}</span>
                </div>
              ))}
              {data.invites.map((inv) => (
                <div key={inv.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-[13.5px] truncate">{inv.email}</div>
                    <div className="text-[12.5px] text-muted">
                      Invited, expires {formatShortDate(inv.expires_at)}
                    </div>
                  </div>
                  <StatusBadge value={inv.status} />
                </div>
              ))}
            </div>
            <form onSubmit={sendInvite} className="px-5 py-4 bg-surface border-t border-line flex flex-wrap gap-2">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                aria-label="Teammate email"
                placeholder="teammate@company.com"
                className="field flex-1 min-w-0 basis-[220px]"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                aria-label="Role"
                className="field max-sm:flex-1"
              >
                <option value="reviewer">Reviewer</option>
                <option value="operator">Operator</option>
                <option value="admin">Admin</option>
                <option value="viewer">Viewer</option>
              </select>
              <button type="submit" className="btn btn-primary">Invite member</button>
            </form>
          </div>
        </Section>

        <Section
          title="API keys"
          description={
            <>
              Send documents from a scanner or script to{" "}
              <span className="font-mono-data text-[12px]">POST /api/ingest</span>.
            </>
          }
        >
          <div className="panel overflow-hidden">
            {newKey && (
              <div className="px-5 py-4 bg-steel-soft border-b border-steel/50 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 basis-[240px]">
                  <div className="text-[13px] font-medium">Copy this key now, it is shown once.</div>
                  <div className="mt-1 font-mono-data text-[13px] break-all">{newKey}</div>
                </div>
                <button
                  onClick={() => navigator.clipboard?.writeText(newKey).then(() => setCopied(true))}
                  className="btn btn-primary"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy key"}
                </button>
              </div>
            )}
            {data.apiKeys.length > 0 && (
              <div className="divide-y divide-line border-b border-line">
                {data.apiKeys.map((k) => (
                  <div key={k.id} className="px-5 py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium truncate">{k.name}</div>
                      <div className="font-mono-data text-[12px] text-muted">{k.key_prefix}…</div>
                    </div>
                    {k.revoked_at ? (
                      <StatusBadge value="revoked" />
                    ) : (
                      <button
                        onClick={() => revokeKey(k.id)}
                        aria-label={`Revoke ${k.name}`}
                        className="text-[13px] font-medium text-rose-700 hover:underline underline-offset-4 rounded"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={createKey} className="px-5 py-4 bg-surface flex flex-wrap gap-2">
              <input
                required
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                aria-label="Key label"
                placeholder="Key label, such as Mailroom Scanner"
                className="field flex-1 min-w-0 basis-[220px]"
              />
              <button type="submit" className="btn btn-primary">Generate key</button>
            </form>
          </div>
          <pre className="mt-3 p-4 rounded-[var(--radius-panel)] bg-ink text-white/85 text-[12px] leading-[1.7] font-mono-data overflow-x-auto">
{`curl -X POST http://localhost:3000/api/ingest \\
  -H "Authorization: Bearer crw_YOUR_KEY" \\
  -F "file=@sample-letter.pdf"`}
          </pre>
        </Section>

        <Section title="Integrations" description="Live status of each adapter, exactly as configured on this server.">
          <div className="panel divide-y divide-line">
            {data.adapters.map((a) => (
              <div key={a.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <div className="min-w-0 flex-1 basis-[240px]">
                  <div className="text-[13.5px] font-medium">{a.label}</div>
                  <div className="mt-0.5 text-[12.5px] leading-[1.5] text-muted break-words">{a.detail}</div>
                </div>
                <StatusBadge value={a.configured ? "verified" : "pending"} label={humanizeLabel(a.mode)} />
              </div>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}

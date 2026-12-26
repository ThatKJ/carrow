"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Trash2, Copy, CheckCircle2 } from "lucide-react";
import { StatusBadge, formatShortDate } from "@/components/status-badge";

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
    return <div className="py-20 text-center text-[13px] text-zinc-500">Loading settings…</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-zinc-950">
          Settings, Integrations & Organisation
        </h1>
        <p className="text-[13px] text-zinc-500 mt-0.5">
          Configure human-review thresholds, routing rules, team access, API keys, and inspect adapter status.
        </p>
      </div>

      {msg && (
        <div className="p-2.5 rounded-md border border-emerald-200 bg-emerald-50 text-[12.5px] text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="p-2.5 rounded-md border border-rose-200 bg-rose-50 text-[12.5px] text-rose-700">
          {err}
        </div>
      )}

      {/* Policies */}
      <form
        onSubmit={saveOrg}
        className="p-5 rounded-lg border border-zinc-200 bg-white space-y-4"
      >
        <div className="text-[14px] font-semibold text-zinc-950">
          Automation & Privacy Policy
        </div>
        <div className="grid md:grid-cols-3 gap-4 text-[12.5px]">
          <div>
            <label className="block text-zinc-600 mb-1">
              Review Confidence Threshold ({Math.round(threshold * 100)}%)
            </label>
            <input
              type="range"
              min={0.4}
              max={0.95}
              step={0.02}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-full"
            />
            <span className="text-[11px] text-zinc-400">
              Docs below this score automatically enter human review.
            </span>
          </div>
          <div>
            <label className="block text-zinc-600 mb-1">Retention Window (days)</label>
            <input
              type="number"
              min={30}
              max={3650}
              value={retention}
              onChange={(e) => setRetention(Number(e.target.value))}
              className="w-full px-3 py-1.5 rounded-md border border-zinc-200 font-mono-data"
            />
          </div>
          <div className="flex items-center gap-2 pt-5">
            <input
              id="localOnly"
              type="checkbox"
              checked={localOnly}
              onChange={(e) => setLocalOnly(e.target.checked)}
            />
            <label htmlFor="localOnly" className="text-zinc-800">
              Enforce local-only extraction (zero cloud egress)
            </label>
          </div>
        </div>
        <button
          type="submit"
          className="px-3.5 py-1.5 rounded-md bg-zinc-950 text-white text-[12.5px] font-medium hover:bg-zinc-800 cursor-pointer"
        >
          Save policy
        </button>
      </form>

      {/* Integration Readiness */}
      <div className="p-5 rounded-lg border border-zinc-200 bg-white space-y-3">
        <div className="text-[14px] font-semibold text-zinc-950">
          Integration & Adapter Readiness (Honest Live Status)
        </div>
        <div className="divide-y divide-zinc-200">
          {data.adapters.map((a) => (
            <div key={a.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
              <div>
                <div className="font-medium text-zinc-900">{a.label}</div>
                <div className="text-[11.5px] text-zinc-500">{a.detail}</div>
              </div>
              <StatusBadge
                value={a.configured ? "verified" : "pending"}
                label={a.mode.replace(/_/g, " ")}
              />
            </div>
          ))}
        </div>
      </div>

      {/* API Keys */}
      <div className="p-5 rounded-lg border border-zinc-200 bg-white space-y-3">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-zinc-950">
          <KeyRound className="w-4 h-4 text-zinc-500" />
          Programmatic Ingest API Keys (`POST /api/ingest`)
        </div>
        <form onSubmit={createKey} className="flex gap-2">
          <input
            required
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            placeholder="Key label (e.g., Mailroom Scanner)"
            className="flex-1 max-w-[320px] px-3 py-1.5 rounded-md border border-zinc-200 text-[12.5px]"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-md bg-zinc-950 text-white text-[12.5px] font-medium cursor-pointer"
          >
            Generate key
          </button>
        </form>
        {newKey && (
          <div className="p-3 rounded-md border border-emerald-200 bg-emerald-50 flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono-data text-[12px] text-emerald-900 break-all">
              {newKey}
            </div>
            <button
              onClick={() => navigator.clipboard?.writeText(newKey)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-700 text-white text-[11px] cursor-pointer"
            >
              <Copy className="w-3 h-3" /> Copy once
            </button>
          </div>
        )}
        <div className="divide-y divide-zinc-200 text-[12.5px]">
          {data.apiKeys.map((k) => (
            <div key={k.id} className="py-2 flex items-center justify-between gap-3">
              <div>
                <span className="font-medium text-zinc-900">{k.name}</span>{" "}
                <span className="font-mono-data text-[11px] text-zinc-500">
                  {k.key_prefix}…
                </span>
              </div>
              <div className="flex items-center gap-3">
                {k.revoked_at ? (
                  <StatusBadge value="revoked" />
                ) : (
                  <button
                    onClick={() => revokeKey(k.id)}
                    className="inline-flex items-center gap-1 text-[11.5px] text-rose-700 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <pre className="p-3 rounded-md bg-zinc-950 text-zinc-100 text-[11px] font-mono-data overflow-x-auto">
{`curl -X POST http://localhost:3000/api/ingest \\
  -H "Authorization: Bearer crw_YOUR_KEY" \\
  -F "file=@sample-letter.pdf"`}
        </pre>
      </div>

      {/* Team */}
      <div className="p-5 rounded-lg border border-zinc-200 bg-white space-y-3">
        <div className="text-[14px] font-semibold text-zinc-950">Team & Roles</div>
        <form onSubmit={sendInvite} className="flex flex-wrap gap-2">
          <input
            type="email"
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="teammate@company.com"
            className="flex-1 min-w-[200px] max-w-[300px] px-3 py-1.5 rounded-md border border-zinc-200 text-[12.5px]"
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value)}
            className="px-2.5 py-1.5 rounded-md border border-zinc-200 bg-white text-[12.5px]"
          >
            <option value="reviewer">Reviewer</option>
            <option value="operator">Operator</option>
            <option value="admin">Admin</option>
            <option value="viewer">Viewer</option>
          </select>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-md bg-zinc-950 text-white text-[12.5px] font-medium cursor-pointer"
          >
            Invite member
          </button>
        </form>
        <div className="divide-y divide-zinc-200 text-[12.5px]">
          {data.team.map((m) => (
            <div key={m.id} className="py-2 flex items-center justify-between gap-2">
              <div>
                <span className="font-medium text-zinc-900">{m.name}</span>{" "}
                <span className="text-zinc-500">{m.email}</span>
              </div>
              <span className="font-mono-data text-[11px] uppercase px-2 py-0.5 rounded bg-zinc-100 text-zinc-700">
                {m.role}
              </span>
            </div>
          ))}
          {data.invites.map((inv) => (
            <div key={inv.id} className="py-2 flex items-center justify-between gap-2 text-zinc-500">
              <span>{inv.email} (invited · exp {formatShortDate(inv.expires_at)})</span>
              <StatusBadge value={inv.status} />
            </div>
          ))}
        </div>
      </div>

      {/* Routing Rules */}
      {data.deadLetterJobs.length > 0 && (
        <div className="p-5 rounded-lg border border-amber-200 bg-amber-50/40 space-y-3">
          <div className="text-[14px] font-semibold text-zinc-950">
            Dead-Letter Job Recovery Queue ({data.deadLetterJobs.length})
          </div>
          <div className="divide-y divide-amber-200/70 text-[12.5px]">
            {data.deadLetterJobs.map((j) => (
              <div key={j.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono-data text-zinc-900">{j.job_type}</span>{" "}
                  <span className="text-zinc-500">({j.entity_id}) · {j.attempts} attempts</span>
                  <div className="text-[11.5px] text-rose-700 mt-0.5">{j.last_error}</div>
                </div>
                <button
                  onClick={() => retryJob(j.id)}
                  className="px-3 py-1 rounded-md bg-zinc-950 text-white text-[12px] font-medium hover:bg-zinc-800 cursor-pointer"
                >
                  Retry job
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="p-5 rounded-lg border border-zinc-200 bg-white space-y-3">
        <div>
          <div className="text-[14px] font-semibold text-zinc-950">
            Industry Workflow Packs (Universal Core)
          </div>
          <p className="text-[12px] text-zinc-500 mt-0.5">
            Apply pre-configured department routing, SLA timers, and approval policies for your vertical in one click.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[12px]">
          {[
            ["commercial_property", "Commercial Property Mgmt", "COIs, municipal citations, lease addenda, AP"],
            ["insurance_tpa", "Insurance MGAs & TPAs", "FNOL claims, endorsements, subrogation"],
            ["legal_operations", "Legal & Compliance Ops", "Statutory notices, redlines, regulatory"],
            ["procurement_ap", "Procurement & AP", "Invoices, W-9 updates, POD exceptions"],
          ].map(([id, title, desc]) => (
            <div key={id} className="p-3 rounded-md border border-zinc-200 bg-zinc-50/50 flex flex-col justify-between gap-2">
              <div>
                <div className="font-semibold text-zinc-900">{title}</div>
                <div className="text-[11px] text-zinc-500 mt-0.5">{desc}</div>
              </div>
              <button
                onClick={() => applyWorkflowPack(id)}
                className="w-full py-1.5 rounded bg-zinc-950 text-white text-[11.5px] font-medium hover:bg-zinc-800 cursor-pointer"
              >
                Apply pack
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-zinc-200 overflow-x-auto bg-white">
        <div className="px-4 py-3 border-b border-zinc-200 text-[14px] font-semibold text-zinc-950">
          Default Intent Routing Rules
        </div>
        <table className="w-full text-left text-[12.5px]">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-[11px] uppercase text-zinc-500">
            <tr>
              <th className="py-2 px-4 font-medium">Intent</th>
              <th className="py-2 px-3 font-medium">Department</th>
              <th className="py-2 px-3 font-medium">SLA</th>
              <th className="py-2 px-3 font-medium">Priority</th>
              <th className="py-2 px-4 font-medium text-right">Approval Gate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {data.routingRules.map((r) => (
              <tr key={r.intent}>
                <td className="py-2 px-4 font-mono-data text-zinc-900">{r.intent}</td>
                <td className="py-2 px-3 text-zinc-700">{r.department}</td>
                <td className="py-2 px-3 font-mono-data text-zinc-600">{r.default_sla_hours}h</td>
                <td className="py-2 px-3"><StatusBadge value={r.priority} /></td>
                <td className="py-2 px-4 text-right text-zinc-600">
                  {r.requires_approval ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 text-[11.5px]">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Required
                    </span>
                  ) : (
                    "Optional"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

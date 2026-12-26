import type { CaseContradiction } from "./case-intelligence";
import type { ClosureValidationResult } from "./state-machine";

export interface CaseExecutionAdvice {
  nextAction: {
    type:
      | "resolve_contradiction"
      | "decide_approval"
      | "send_tasklink"
      | "await_external"
      | "close_case"
      | "completed";
    headline: string;
    detail: string;
  };
  slaRisk: {
    status: "completed" | "on_track" | "at_risk" | "overdue";
    hoursRemaining: number | null;
    label: string;
  };
  blockedReason: string | null;
  advisoryLabel: string;
}

export function computeCaseExecutionAdvice(params: {
  status: string;
  deadlineAt: string | null;
  missingItems: string[];
  contradictions: CaseContradiction[];
  closureCheck: ClosureValidationResult;
  activeTaskLinkCount: number;
  pendingApprovalCount: number;
}): CaseExecutionAdvice {
  let slaRisk: CaseExecutionAdvice["slaRisk"] = {
    status: "on_track",
    hoursRemaining: null,
    label: "No SLA deadline set",
  };

  if (params.status === "closed" || params.status === "resolved") {
    slaRisk = { status: "completed", hoursRemaining: null, label: "SLA completed" };
  } else if (params.deadlineAt) {
    const hrs = (new Date(params.deadlineAt).getTime() - Date.now()) / 3600_000;
    const rounded = Math.round(hrs);
    if (hrs < 0) {
      slaRisk = {
        status: "overdue",
        hoursRemaining: rounded,
        label: `Overdue by ${Math.abs(rounded)}h — escalate immediately`,
      };
    } else if (hrs <= 24) {
      slaRisk = {
        status: "at_risk",
        hoursRemaining: rounded,
        label: `At risk — ${rounded}h remaining until SLA`,
      };
    } else {
      slaRisk = {
        status: "on_track",
        hoursRemaining: rounded,
        label: `On track — ${rounded}h remaining`,
      };
    }
  }

  let nextAction: CaseExecutionAdvice["nextAction"];
  if (params.status === "closed") {
    nextAction = {
      type: "completed",
      headline: "Case closed with verified audit proof",
      detail: "Export the JSON closure dossier anytime for property owners, auditors, or legal review.",
    };
  } else if (params.contradictions.length > 0) {
    nextAction = {
      type: "resolve_contradiction",
      headline: `Reconcile ${params.contradictions.length} cross-document contradiction(s)`,
      detail: params.contradictions[0].summary,
    };
  } else if (params.pendingApprovalCount > 0) {
    nextAction = {
      type: "decide_approval",
      headline: `Review ${params.pendingApprovalCount} pending human approval(s)`,
      detail: "Server-enforced policy requires human sign-off before this case can be closed.",
    };
  } else if (params.missingItems.length > 0 && params.activeTaskLinkCount === 0) {
    nextAction = {
      type: "send_tasklink",
      headline: `Request ${params.missingItems.length} missing item(s) via zero-login TaskLink`,
      detail: `Missing: ${params.missingItems.slice(0, 2).join("; ")}. Vendors and tenants upload without creating an account.`,
    };
  } else if (params.activeTaskLinkCount > 0) {
    nextAction = {
      type: "await_external",
      headline: `Awaiting ${params.activeTaskLinkCount} external TaskLink submission(s)`,
      detail: "External counterparty link is live. Incoming uploads automatically attach to this case.",
    };
  } else if (params.closureCheck.allowed) {
    nextAction = {
      type: "close_case",
      headline: "All gates clear — ready to close with proof",
      detail: "No pending approvals, quarantined files, or missing items remain.",
    };
  } else {
    nextAction = {
      type: "decide_approval",
      headline: "Resolve remaining closure blocker(s)",
      detail: params.closureCheck.reason ?? "Review required policy gates before closing.",
    };
  }

  return {
    nextAction,
    slaRisk,
    blockedReason: params.closureCheck.allowed ? null : params.closureCheck.blockers.join(" "),
    advisoryLabel: "AI Execution Recommendation (Advisory — verify against Observed Facts)",
  };
}

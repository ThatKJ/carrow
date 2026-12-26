import type { Priority } from "./types";

export interface WorkflowPackRule {
  intent: string;
  department: string;
  defaultSlaHours: number;
  requiresApproval: boolean;
  priority: Priority;
}

export interface IndustryWorkflowPack {
  id: string;
  name: string;
  tagline: string;
  priorityRank: number;
  targetBuyer: string;
  typicalCorrespondence: string[];
  defaultTaskLinkItems: string[];
  rules: WorkflowPackRule[];
}

export const INDUSTRY_WORKFLOW_PACKS: IndustryWorkflowPack[] = [
  {
    id: "commercial_property",
    name: "Commercial & Mixed-Use Property Management",
    tagline: "COI renewals, municipal citations, lease amendments, tenant escalations, and vendor AP.",
    priorityRank: 1,
    targetBuyer: "VP of Operations / Director of Property Management",
    typicalCorrespondence: [
      "Expired Vendor & Tenant Certificates of Insurance (COIs)",
      "Municipal Fire Marshal & Building Code Citations",
      "Commercial Lease Amendments & Parking Addenda",
      "Tenant Maintenance Escalations & Rent Credit Demands",
      "Vendor Invoices & Revised Statements",
    ],
    defaultTaskLinkItems: [
      "Updated ACORD 25 Certificate of Insurance ($2M GL)",
      "Additional Insured Endorsement naming property entity",
      "Signed W-9 / Remittance Confirmation",
    ],
    rules: [
      { intent: "legal_notice", department: "Compliance", defaultSlaHours: 24, requiresApproval: true, priority: "critical" },
      { intent: "government_notice", department: "Compliance", defaultSlaHours: 24, requiresApproval: true, priority: "critical" },
      { intent: "contract_amendment", department: "Leasing", defaultSlaHours: 48, requiresApproval: true, priority: "high" },
      { intent: "customer_complaint", department: "Property Ops", defaultSlaHours: 24, requiresApproval: true, priority: "high" },
      { intent: "payment_request", department: "Accounting", defaultSlaHours: 72, requiresApproval: true, priority: "normal" },
      { intent: "insurance_claim", department: "Risk & Insurance", defaultSlaHours: 24, requiresApproval: true, priority: "high" },
      { intent: "account_correction", department: "Accounting", defaultSlaHours: 48, requiresApproval: true, priority: "normal" },
      { intent: "proof_of_delivery", department: "Property Ops", defaultSlaHours: 48, requiresApproval: false, priority: "normal" },
      { intent: "application", department: "Leasing", defaultSlaHours: 72, requiresApproval: true, priority: "normal" },
      { intent: "general_correspondence", department: "Property Ops", defaultSlaHours: 72, requiresApproval: false, priority: "normal" },
    ],
  },
  {
    id: "insurance_tpa",
    name: "Insurance MGAs & Third-Party Administrators",
    tagline: "FNOL claims intake, adjuster evidence chasing, endorsements, and subrogation notices.",
    priorityRank: 2,
    targetBuyer: "Head of Claims Operations / COO",
    typicalCorrespondence: [
      "First Notice of Loss (FNOL) & Incident Photos",
      "Policy Endorsements & Coverage Verification",
      "Subrogation & Attorney Representation Letters",
      "Repair Estimates & Adjuster Supplements",
    ],
    defaultTaskLinkItems: [
      "Signed Sworn Proof of Loss",
      "Itemized Repair Estimate & Damage Photos",
      "Police / Incident Report Reference",
    ],
    rules: [
      { intent: "insurance_claim", department: "Claims", defaultSlaHours: 24, requiresApproval: true, priority: "high" },
      { intent: "legal_notice", department: "SIU & Legal", defaultSlaHours: 12, requiresApproval: true, priority: "critical" },
      { intent: "government_notice", department: "Regulatory", defaultSlaHours: 24, requiresApproval: true, priority: "critical" },
      { intent: "contract_amendment", department: "Underwriting", defaultSlaHours: 48, requiresApproval: true, priority: "high" },
      { intent: "payment_request", department: "Claims Payouts", defaultSlaHours: 48, requiresApproval: true, priority: "high" },
      { intent: "customer_complaint", department: "Escalations", defaultSlaHours: 24, requiresApproval: true, priority: "high" },
      { intent: "account_correction", department: "Policy Admin", defaultSlaHours: 48, requiresApproval: true, priority: "normal" },
      { intent: "proof_of_delivery", department: "Claims", defaultSlaHours: 48, requiresApproval: false, priority: "normal" },
      { intent: "application", department: "Underwriting", defaultSlaHours: 72, requiresApproval: true, priority: "normal" },
      { intent: "general_correspondence", department: "Claims", defaultSlaHours: 48, requiresApproval: true, priority: "normal" },
    ],
  },
  {
    id: "legal_operations",
    name: "Corporate Legal & Compliance Operations",
    tagline: "Statutory notices, contract redlines, subpoenas, and regulatory response tracking.",
    priorityRank: 3,
    targetBuyer: "General Counsel / VP Legal Operations",
    typicalCorrespondence: [
      "Statutory Demand Letters & Subpoenas",
      "Commercial Contract Amendments & Renewals",
      "Regulatory Inquiry Notices",
      "Customer Dispute Escalations",
    ],
    defaultTaskLinkItems: [
      "Executed Counterpart Signature Page",
      "Supporting Evidence Exhibit Bundle",
      "Authorized Corporate Representative Confirmation",
    ],
    rules: [
      { intent: "legal_notice", department: "Litigation", defaultSlaHours: 12, requiresApproval: true, priority: "critical" },
      { intent: "government_notice", department: "Regulatory", defaultSlaHours: 24, requiresApproval: true, priority: "critical" },
      { intent: "contract_amendment", department: "Commercial Legal", defaultSlaHours: 48, requiresApproval: true, priority: "high" },
      { intent: "customer_complaint", department: "Legal Ops", defaultSlaHours: 24, requiresApproval: true, priority: "high" },
      { intent: "payment_request", department: "Legal Billing", defaultSlaHours: 72, requiresApproval: true, priority: "normal" },
      { intent: "insurance_claim", department: "Risk", defaultSlaHours: 24, requiresApproval: true, priority: "high" },
      { intent: "account_correction", department: "Corporate Sec", defaultSlaHours: 48, requiresApproval: true, priority: "normal" },
      { intent: "proof_of_delivery", department: "Legal Ops", defaultSlaHours: 48, requiresApproval: false, priority: "normal" },
      { intent: "application", department: "Legal Ops", defaultSlaHours: 72, requiresApproval: true, priority: "normal" },
      { intent: "general_correspondence", department: "Legal Ops", defaultSlaHours: 48, requiresApproval: true, priority: "normal" },
    ],
  },
  {
    id: "procurement_ap",
    name: "Procurement, Logistics & AP Exceptions",
    tagline: "Supplier invoice discrepancies, W-9 updates, POD exceptions, and vendor onboarding.",
    priorityRank: 4,
    targetBuyer: "Controller / VP Supply Chain & Procurement",
    typicalCorrespondence: [
      "Supplier Invoices & Revised Balance Statements",
      "Proof of Delivery (POD) & Bill of Lading Exceptions",
      "Vendor W-9 & Remittance Change Requests",
      "Master Service Agreement Amendments",
    ],
    defaultTaskLinkItems: [
      "Signed IRS Form W-9",
      "Signed Proof of Delivery / Bill of Lading",
      "Voided Check / ACH Verification Letter",
    ],
    rules: [
      { intent: "payment_request", department: "Accounts Payable", defaultSlaHours: 48, requiresApproval: true, priority: "high" },
      { intent: "proof_of_delivery", department: "Logistics", defaultSlaHours: 24, requiresApproval: false, priority: "normal" },
      { intent: "account_correction", department: "Vendor Master", defaultSlaHours: 24, requiresApproval: true, priority: "high" },
      { intent: "contract_amendment", department: "Procurement", defaultSlaHours: 72, requiresApproval: true, priority: "high" },
      { intent: "legal_notice", department: "Legal", defaultSlaHours: 24, requiresApproval: true, priority: "critical" },
      { intent: "government_notice", department: "Tax & Compliance", defaultSlaHours: 24, requiresApproval: true, priority: "critical" },
      { intent: "customer_complaint", department: "Vendor Mgmt", defaultSlaHours: 48, requiresApproval: true, priority: "high" },
      { intent: "insurance_claim", department: "Freight Claims", defaultSlaHours: 48, requiresApproval: true, priority: "high" },
      { intent: "application", department: "Procurement", defaultSlaHours: 72, requiresApproval: true, priority: "normal" },
      { intent: "general_correspondence", department: "Procurement", defaultSlaHours: 72, requiresApproval: false, priority: "normal" },
    ],
  },
];

export function getWorkflowPackById(id: string): IndustryWorkflowPack | undefined {
  return INDUSTRY_WORKFLOW_PACKS.find((p) => p.id === id);
}

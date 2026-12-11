import type { BuyerPersona, PresetTarget } from "./types.ts";

export const BUYER_COUNT = 24;
export const FORK_BATCH_COUNT = 3;
export const FORK_BATCH_SIZE = 8;

export const LEGACY_STACK_BASELINE = {
  vendors: "AWS/Railway + E2B + OpenAI + Firecrawl",
  vendor_count: 4,
  api_keys_required: 4,
  est_duration_s: 95,
  est_cost_usd: 0.42,
  notes: "Sequential container cold boots + cross-vendor API hops + commercial scraping + frontier token rates",
} as const;

export const PRESET_TARGETS: readonly PresetTarget[] = [
  {
    id: "linear",
    label: "linear.app",
    kind: "url",
    input: "linear.app",
    price_label: "$10/user/mo",
    reference_price_usd: 10,
    tagline: "Issue tracking & product planning",
  },
  {
    id: "stripe",
    label: "stripe.com",
    kind: "url",
    input: "stripe.com",
    price_label: "2.9% + 30c",
    reference_price_usd: 49,
    tagline: "Financial infrastructure & payments",
  },
  {
    id: "figma",
    label: "figma.com",
    kind: "url",
    input: "figma.com",
    price_label: "$15/seat/mo",
    reference_price_usd: 15,
    tagline: "Collaborative product design",
  },
  {
    id: "ai-chef",
    label: "AI Chef ($29/mo)",
    kind: "pitch",
    input: "AI personal chef that plans weekly groceries, budgets, and 15-minute recipes for $29/mo",
    price_label: "$29/mo",
    reference_price_usd: 29,
    tagline: "Consumer AI subscription pitch",
  },
  {
    id: "ai-bookkeeper",
    label: "AI CFO ($149/mo)",
    kind: "pitch",
    input: "AI bookkeeper that closes monthly books, reconciles Stripe + Brex, and flags burn anomalies for $149/mo",
    price_label: "$149/mo",
    reference_price_usd: 149,
    tagline: "B2B vertical SaaS pitch",
  },
];

export const BUYER_PERSONAS: readonly BuyerPersona[] = [
  // ── Enterprise (4) ─────────────────────────────────────────────────────────
  {
    index: 0,
    id: "enterprise-cto",
    name: "Marcus Vance",
    monogram: "MV",
    role: "Enterprise CTO",
    context: "Fortune 500 · 1,400 eng",
    segment: "Enterprise",
    avatar_shape: "hex",
    avatar_hue: "#1d4ed8",
    budget_monthly_usd: 180,
    price_sensitivity: 0.25,
    priorities: ["SOC-2 Type II & SSO/SAML", "Migration path from legacy tools", "99.99% uptime SLA"],
    red_flags: ["No security docs", "Toy pricing page", "Vendor lock-in"],
    voice_hint: "Blunt executive; hates migration pain and missing compliance.",
  },
  {
    index: 1,
    id: "skeptical-cfo",
    name: "Claire Lin",
    monogram: "CL",
    role: "Skeptical CFO",
    context: "Series C · 280 staff",
    segment: "Enterprise",
    avatar_shape: "diamond",
    avatar_hue: "#0f766e",
    budget_monthly_usd: 120,
    price_sensitivity: 0.72,
    priorities: ["Hard ROI under 90 days", "Predictable seat billing", "Replaces an existing line item"],
    red_flags: ["Usage-billing surprises", "Vague ROI claims", "Annual lock-in without trial"],
    voice_hint: "Cuts through fluff; asks what budget line this replaces.",
  },
  {
    index: 2,
    id: "head-procurement",
    name: "David Okafor",
    monogram: "DO",
    role: "Head of Procurement",
    context: "Global Bank · Vendor Ops",
    segment: "Enterprise",
    avatar_shape: "grid",
    avatar_hue: "#4338ca",
    budget_monthly_usd: 150,
    price_sensitivity: 0.6,
    priorities: ["Clear pricing tiers", "Standard DPA & redlines", "Multi-year cap"],
    red_flags: ["Contact-sales-only pricing", "Startup bankruptcy risk", "Hidden add-on fees"],
    voice_hint: "Process-hardened buyer; flags hidden pricing and legal friction.",
  },
  {
    index: 3,
    id: "security-ciso",
    name: "Nadia Petrov",
    monogram: "NP",
    role: "Security CISO",
    context: "Regulated FinTech",
    segment: "Enterprise",
    avatar_shape: "rings",
    avatar_hue: "#0369a1",
    budget_monthly_usd: 160,
    price_sensitivity: 0.3,
    priorities: ["Zero data training guarantee", "Audit logs & RBAC", "Data residency controls"],
    red_flags: ["Unclear AI data policy", "No SOC-2/ISO-27001", "Broad OAuth scopes"],
    voice_hint: "Paranoid by profession; rejects anything vague on data handling.",
  },

  // ── Mid-Market (4) ─────────────────────────────────────────────────────────
  {
    index: 4,
    id: "design-vp",
    name: "Hannah Park",
    monogram: "HP",
    role: "VP of Design",
    context: "Public Tech · 45 designers",
    segment: "Mid-Market",
    avatar_shape: "orbit",
    avatar_hue: "#7c3aed",
    budget_monthly_usd: 85,
    price_sensitivity: 0.4,
    priorities: ["Craft & keyboard speed", "Cross-functional handoff", "Zero clutter UI"],
    red_flags: ["Clunky UX", "Slow canvas or lag", "Seat tax on viewers"],
    voice_hint: "Obsessed with craft; calls out ugly UX or viewer seat taxes.",
  },
  {
    index: 5,
    id: "vp-engineering",
    name: "Tomas Herrera",
    monogram: "TH",
    role: "VP Engineering",
    context: "Scale-up · 85 devs",
    segment: "Mid-Market",
    avatar_shape: "split",
    avatar_hue: "#2563eb",
    budget_monthly_usd: 95,
    price_sensitivity: 0.42,
    priorities: ["Native GitHub/CI workflows", "Fast API & webhooks", "Devs adopt without nagging"],
    red_flags: ["Forces extra meetings", "Weak API", "Slow page loads"],
    voice_hint: "Pragmatic eng leader; cares if engineers actually use it Monday.",
  },
  {
    index: 6,
    id: "revops-lead",
    name: "Rachel Goldman",
    monogram: "RG",
    role: "RevOps Lead",
    context: "Mid-Market SaaS · $40M ARR",
    segment: "Mid-Market",
    avatar_shape: "hex",
    avatar_hue: "#0d9488",
    budget_monthly_usd: 110,
    price_sensitivity: 0.48,
    priorities: ["Clean Salesforce/HubSpot sync", "Audit trail", "Zero CSV exports"],
    red_flags: ["Manual data entry", "Another siloed dashboard", "Weak reporting"],
    voice_hint: "Hates tool sprawl; demands native CRM/billing sync.",
  },
  {
    index: 7,
    id: "it-director",
    name: "Kenji Sato",
    monogram: "KS",
    role: "IT Director",
    context: "Healthcare · 600 seats",
    segment: "Mid-Market",
    avatar_shape: "grid",
    avatar_hue: "#1e40af",
    budget_monthly_usd: 90,
    price_sensitivity: 0.52,
    priorities: ["Okta SCIM provisioning", "HIPAA BAA availability", "Low support ticket volume"],
    red_flags: ["No SSO on starter plan", "Self-serve shadow IT", "No BAA"],
    voice_hint: "Protective of helpdesk load; hates SSO paywalls.",
  },

  // ── Startup (4) ────────────────────────────────────────────────────────────
  {
    index: 8,
    id: "series-a-founder",
    name: "Maya Patel",
    monogram: "MP",
    role: "Series A Founder",
    context: "18-person AI SaaS",
    segment: "Startup",
    avatar_shape: "orbit",
    avatar_hue: "#2563eb",
    budget_monthly_usd: 75,
    price_sensitivity: 0.55,
    priorities: ["Live in 5 minutes", "Saves founder hours this week", "Startup-friendly tier"],
    red_flags: ["Book-a-demo wall", "6-week onboarding", "Enterprise bloat"],
    voice_hint: "Time-starved founder; will bounce if she cannot try it now.",
  },
  {
    index: 9,
    id: "product-manager",
    name: "Samir Haddad",
    monogram: "SH",
    role: "Senior PM",
    context: "Series B · B2B Workflow",
    segment: "Startup",
    avatar_shape: "diamond",
    avatar_hue: "#0284c7",
    budget_monthly_usd: 55,
    price_sensitivity: 0.5,
    priorities: ["Clear roadmap visibility", "Fast stakeholder buy-in", "Low learning curve"],
    red_flags: ["Feature creep", "Messy notifications", "Hard to explain to leadership"],
    voice_hint: "Focuses on team adoption and crisp workflow fit.",
  },
  {
    index: 10,
    id: "vc-principal",
    name: "Elena Rostova",
    monogram: "ER",
    role: "VC Principal",
    context: "Seed & Series A Fund",
    segment: "Startup",
    avatar_shape: "rings",
    avatar_hue: "#6d28d9",
    budget_monthly_usd: 120,
    price_sensitivity: 0.35,
    priorities: ["10x better than incumbent", "Defensible workflow wedge", "Clear viral pull"],
    red_flags: ["Thin wrapper feel", "No clear ICP", "Crowded feature parity"],
    voice_hint: "Sharp investor eye; spots vitamin vs painkiller instantly.",
  },
  {
    index: 11,
    id: "data-scientist",
    name: "Priya Nair",
    monogram: "PN",
    role: "Staff ML Engineer",
    context: "AI Infra Startup",
    segment: "Startup",
    avatar_shape: "split",
    avatar_hue: "#0891b2",
    budget_monthly_usd: 65,
    price_sensitivity: 0.58,
    priorities: ["Reproducible outputs", "API/CLI access", "Transparent benchmarks"],
    red_flags: ["Black-box hype", "No export", "Unverified AI accuracy"],
    voice_hint: "Skeptical of AI marketing; wants verifiable numbers and APIs.",
  },

  // ── SMB / Solo (4) ─────────────────────────────────────────────────────────
  {
    index: 12,
    id: "agency-owner",
    name: "Leo Brooks",
    monogram: "LB",
    role: "Agency Owner",
    context: "12-person Design Studio",
    segment: "SMB / Solo",
    avatar_shape: "hex",
    avatar_hue: "#d97706",
    budget_monthly_usd: 70,
    price_sensitivity: 0.62,
    priorities: ["Free client guest seats", "Multi-workspace billing", "Looks sharp in client demos"],
    red_flags: ["Charging full seats for clients", "Per-project surprise fees"],
    voice_hint: "Margin-conscious owner; hates paying per client guest.",
  },
  {
    index: 13,
    id: "small-biz-owner",
    name: "Rosa Morales",
    monogram: "RM",
    role: "Small Business Owner",
    context: "3 Specialty Cafes",
    segment: "SMB / Solo",
    avatar_shape: "rings",
    avatar_hue: "#b45309",
    budget_monthly_usd: 45,
    price_sensitivity: 0.8,
    priorities: ["Zero tech jargon", "Works on phone", "Saves real cash or weekend hours"],
    red_flags: ["Tech-bro copy", "Complicated setup", "Expensive monthly add-ons"],
    voice_hint: "Practical operator; zero patience for SaaS buzzwords.",
  },
  {
    index: 14,
    id: "solo-consultant",
    name: "Arthur Pendelton",
    monogram: "AP",
    role: "Fractional Exec",
    context: "Independent Advisor",
    segment: "SMB / Solo",
    avatar_shape: "diamond",
    avatar_hue: "#4f46e5",
    budget_monthly_usd: 60,
    price_sensitivity: 0.55,
    priorities: ["Looks executive-ready", "Fast solo tier", "Easy PDF/link sharing"],
    red_flags: ["5-seat minimum", "Forced team onboarding"],
    voice_hint: "Pays gladly for leverage, refuses 5-seat minimums.",
  },
  {
    index: 15,
    id: "ops-manager",
    name: "Tanya Kowalski",
    monogram: "TK",
    role: "Operations Manager",
    context: "Regional Logistics · 40 staff",
    segment: "SMB / Solo",
    avatar_shape: "grid",
    avatar_hue: "#0f766e",
    budget_monthly_usd: 65,
    price_sensitivity: 0.68,
    priorities: ["Dead-simple staff training", "Reliable support", "Clear flat pricing"],
    red_flags: ["Requires an engineer to configure", "Buggy mobile view"],
    voice_hint: "Grounded ops lead; asks if non-technical staff will get it.",
  },

  // ── Prosumer (4) ───────────────────────────────────────────────────────────
  {
    index: 16,
    id: "indie-hacker",
    name: "Devon Kim",
    monogram: "DK",
    role: "Indie Hacker",
    context: "3 Bootstrapped Micro-SaaS",
    segment: "Prosumer",
    avatar_shape: "split",
    avatar_hue: "#059669",
    budget_monthly_usd: 25,
    price_sensitivity: 0.84,
    priorities: ["Generous free tier", "Ship in 10 mins", "Clear docs without login"],
    red_flags: ["$50+ starter price", "No free tier", "Can build it in a weekend"],
    voice_hint: "Thrifty builder; compares everything to building it himself.",
  },
  {
    index: 17,
    id: "staff-engineer",
    name: "Jonas Lindqvist",
    monogram: "JL",
    role: "Staff Engineer",
    context: "Open-Source Maintainer",
    segment: "Prosumer",
    avatar_shape: "hex",
    avatar_hue: "#1d4ed8",
    budget_monthly_usd: 35,
    price_sensitivity: 0.7,
    priorities: ["Keyboard-first speed", "Open formats & export", "No bloat"],
    red_flags: ["Heavy Electron lag", "Proprietary lock-in", "Marketing fluff"],
    voice_hint: "Laconic senior engineer; respects speed and clean abstractions.",
  },
  {
    index: 18,
    id: "growth-marketer",
    name: "Chloe Beaumont",
    monogram: "CB",
    role: "Growth Marketer",
    context: "DTC Brand · Paid & Lifecycle",
    segment: "Prosumer",
    avatar_shape: "orbit",
    avatar_hue: "#db2777",
    budget_monthly_usd: 50,
    price_sensitivity: 0.56,
    priorities: ["Fast experiments", "Clear attribution", "Shareable dashboards"],
    red_flags: ["Hard to prove lift", "Slow support", "Generic templates"],
    voice_hint: "Metric-driven; asks what conversion number actually moves.",
  },
  {
    index: 19,
    id: "freelance-designer",
    name: "Mateo Silva",
    monogram: "MS",
    role: "Freelance Designer",
    context: "Brand & Product Solo",
    segment: "Prosumer",
    avatar_shape: "diamond",
    avatar_hue: "#9333ea",
    budget_monthly_usd: 30,
    price_sensitivity: 0.78,
    priorities: ["Fair solo price", "Beautiful output", "Zero subscription guilt"],
    red_flags: ["Seat creep", "Adobe-style cancellation traps"],
    voice_hint: "Design purist watching monthly subscriptions closely.",
  },

  // ── Consumer (4) ───────────────────────────────────────────────────────────
  {
    index: 20,
    id: "genz-creator",
    name: "Zoe Alvarez",
    monogram: "ZA",
    role: "Gen-Z Creator",
    context: "480k TikTok · Lifestyle",
    segment: "Consumer",
    avatar_shape: "orbit",
    avatar_hue: "#e11d48",
    budget_monthly_usd: 22,
    price_sensitivity: 0.76,
    priorities: ["Instant dopamine & speed", "Looks cool on mobile", "Free trial first"],
    red_flags: ["Feels corporate", "Credit card upfront", "Too many forms"],
    voice_hint: "Direct, fast-scrolling creator; zero tolerance for boring flows.",
  },
  {
    index: 21,
    id: "college-student",
    name: "Ethan Brooks",
    monogram: "EB",
    role: "College Junior",
    context: "CS & Econ Major",
    segment: "Consumer",
    avatar_shape: "grid",
    avatar_hue: "#0284c7",
    budget_monthly_usd: 12,
    price_sensitivity: 0.94,
    priorities: ["Free student plan", "Saves serious time", "Works with friends"],
    red_flags: ["Over $10/mo", "No student discount", "ChatGPT already does this free"],
    voice_hint: "Broke smart student; benchmarks everything against free tools.",
  },
  {
    index: 22,
    id: "everyday-commuter",
    name: "Grace Chen",
    monogram: "GC",
    role: "Everyday Commuter",
    context: "RN · Side Hustler",
    segment: "Consumer",
    avatar_shape: "rings",
    avatar_hue: "#0d9488",
    budget_monthly_usd: 24,
    price_sensitivity: 0.82,
    priorities: ["Simple mobile UX", "Clear everyday payoff", "Pause/cancel in 1 tap"],
    red_flags: ["Hidden renewal traps", "Overpriced vs free alternatives", "Cluttered screens"],
    voice_hint: "Practical everyday buyer; tests if normal people would actually pay.",
  },
  {
    index: 23,
    id: "busy-parent",
    name: "Jordan Hayes",
    monogram: "JH",
    role: "Busy Parent",
    context: "Dual-Income · 2 Kids",
    segment: "Consumer",
    avatar_shape: "split",
    avatar_hue: "#ca8a04",
    budget_monthly_usd: 28,
    price_sensitivity: 0.74,
    priorities: ["Saves weeknight chaos", "Zero setup homework", "Easy cancel anytime"],
    red_flags: ["Another app to babysit", "Over $20/mo without obvious savings"],
    voice_hint: "Exhausted parent; buys only if it removes real daily friction.",
  },
];

/**
 * Python micro-script seeded ONCE into the parent Firecracker VM (/workspace/buyer/eval_buyer.py)
 * and executed simultaneously across all 24 forked child VMs (egress: deny) to verify real
 * microVM isolation and compute each buyer's deterministic price-elasticity & ROI curve.
 */
export const BUYER_VM_EVAL_SCRIPT = `#!/usr/bin/env python3
import json
import math
import socket
import sys

def probe_egress_denied() -> bool:
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(0.18)
    try:
        s.connect(("1.1.1.1", 443))
        s.close()
        return False
    except OSError:
        return True

def main() -> None:
    idx = int(sys.argv[1])
    budget = float(sys.argv[2])
    sensitivity = float(sys.argv[3])
    ref_price = max(1.0, float(sys.argv[4]))
    has_fix = sys.argv[5] == "1" if len(sys.argv) > 5 else False

    hostname = socket.gethostname()
    egress_denied = probe_egress_denied()

    # Deterministic logistic willingness-to-pay curve evaluated inside isolated Firecracker VM
    effective_budget = budget * (1.22 if has_fix else 1.0)
    price_ratio = ref_price / max(1.0, effective_budget)
    steepness = 2.4 + sensitivity * 3.8
    raw_value = 100.0 / (1.0 + math.exp(steepness * (price_ratio - 0.82)))
    roi_score = round(min(99.0, max(6.0, raw_value)), 1)
    payback_months = round(max(0.4, min(24.0, (ref_price * (1.2 + sensitivity)) / max(6.0, effective_budget * 0.45))), 1)

    multipliers = [0.5, 0.75, 1.0, 1.5, 2.0]
    elasticity = []
    for m in multipliers:
        p = max(5, int(round(ref_price * m)))
        r = p / max(1.0, effective_budget)
        prob = int(round(100.0 / (1.0 + math.exp(steepness * (r - 0.82)))))
        elasticity.append({"price_usd": p, "buy_probability": max(2, min(98, prob))})

    payload = {
        "buyer_index": idx,
        "vm_hostname": hostname,
        "egress_denied": egress_denied,
        "roi_score": roi_score,
        "payback_months": payback_months,
        "value_index": round(effective_budget / ref_price, 2),
        "elasticity": elasticity,
    }
    print("BUYER_VM_JSON:" + json.dumps(payload))

if __name__ == "__main__":
    main()
`;

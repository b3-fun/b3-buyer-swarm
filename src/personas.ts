import type { BuyerPersona, BuyerScale, BuyerSegment, PresetTarget } from "./types.ts";

export const DEFAULT_BUYER_COUNT: BuyerScale = 100;
export const SUPPORTED_BUYER_SCALES: readonly BuyerScale[] = [50, 100, 200];
export const FORK_WAVE_SIZE = 10;
export const MAX_CONCURRENT_WAVES = 2; // <= 20 active child VMs + 1 parent = <= 21 concurrent VMs; fewer when the account has less room

export const SEGMENT_ORDER: readonly BuyerSegment[] = [
  "Enterprise Execs",
  "Finance & CFOs",
  "Engineering",
  "Security & IT",
  "Startup Founders",
  "Product & Design",
  "Agencies",
  "SMB Owners",
  "Creators & Solo",
  "Everyday Consumers",
];

export const SEGMENT_SHORT_LABELS: Record<BuyerSegment, string> = {
  "Enterprise Execs": "Enterprise",
  "Finance & CFOs": "Finance",
  Engineering: "Engineering",
  "Security & IT": "Security",
  "Startup Founders": "Founders",
  "Product & Design": "Product",
  Agencies: "Agencies",
  "SMB Owners": "SMB",
  "Creators & Solo": "Creators",
  "Everyday Consumers": "Consumers",
};

export function getLegacyStackBaseline(buyerCount: BuyerScale): {
  vendors: string;
  vendor_count: number;
  api_keys_required: number;
  est_duration_s: number;
  est_cost_usd: number;
  est_duration_label: string;
} {
  const est_duration_s = Math.round(buyerCount * 3.9);
  const est_cost_usd = Math.round(buyerCount * 0.018 * 100) / 100;
  const est_duration_label =
    est_duration_s >= 120 ? `~${(est_duration_s / 60).toFixed(1)} min est` : `~${est_duration_s}s est`;
  return {
    vendors: "AWS + E2B + OpenAI + Firecrawl",
    vendor_count: 4,
    api_keys_required: 4,
    est_duration_s,
    est_cost_usd,
    est_duration_label,
  };
}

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

interface SeedRole {
  name: string;
  role: string;
  short_role: string;
  context: string;
  budget: number;
  sensitivity: number;
  priorities: [string, string];
  red_flags: [string, string];
  voice: string;
}

interface SegmentBlueprint {
  segment: BuyerSegment;
  hues: readonly [string, string, string];
  shapes: readonly BuyerPersona["avatar_shape"][];
  cohortA: readonly SeedRole[]; // 10 named primary buyers
  cohortBNames: readonly string[]; // 10 distinct regional/vertical counterparts for 200 Mega mode
  cohortBRegions: readonly string[];
}

const SEGMENT_BLUEPRINTS: readonly SegmentBlueprint[] = [
  {
    segment: "Enterprise Execs",
    hues: ["#1d4ed8", "#1e40af", "#2563eb"],
    shapes: ["hex", "grid", "diamond"],
    cohortA: [
      { name: "Marcus Vance", role: "Enterprise CTO", short_role: "CTO", context: "Fortune 500 · 1,400 eng", budget: 180, sensitivity: 0.25, priorities: ["SOC-2 Type II & SAML SSO", "Zero-downtime migration"], red_flags: ["No security docs", "Toy pricing"], voice: "Blunt Fortune 500 exec; hates migration risk." },
      { name: "Victoria Sterling", role: "Chief Operating Officer", short_role: "COO", context: "Global Retail · 4,200 staff", budget: 165, sensitivity: 0.3, priorities: ["Cross-org rollouts", "Dedicated SLA support"], red_flags: ["Unproven uptime", "Missing audit trail"], voice: "Cares about company-wide rollout reliability." },
      { name: "Rajiv Mehta", role: "SVP Transformation", short_role: "SVP", context: "Telecom · 900 teams", budget: 190, sensitivity: 0.28, priorities: ["Legacy tool replacement", "Executive reporting"], red_flags: ["Point-solution sprawl", "No enterprise onboarding"], voice: "Measures consolidation and executive visibility." },
      { name: "Catherine Brooks", role: "Chief Digital Officer", short_role: "CDO", context: "Insurance · 3,000 staff", budget: 170, sensitivity: 0.32, priorities: ["Governance controls", "AI compliance guarantees"], red_flags: ["Shadow IT", "Unclear data ownership"], voice: "Wants modern speed without board-level risk." },
      { name: "Henrik Lindholm", role: "VP Global Operations", short_role: "VP Ops", context: "Manufacturing · EMEA", budget: 150, sensitivity: 0.36, priorities: ["EU data residency", "Multi-region access"], red_flags: ["US-only servers", "Complex seat math"], voice: "Pragmatic European operator; flags compliance gaps." },
      { name: "Diane Holloway", role: "Chief People Officer", short_role: "CPO", context: "Public SaaS · 1,100 staff", budget: 130, sensitivity: 0.42, priorities: ["Fast employee adoption", "Low training overhead"], red_flags: ["Clunky UX", "Mandatory 6-week setup"], voice: "Kills tools employees quietly refuse to open." },
      { name: "Gabriel Morales", role: "EVP Strategy", short_role: "EVP", context: "Media Conglomerate", budget: 160, sensitivity: 0.34, priorities: ["Board-ready ROI", "Workflow velocity"], red_flags: ["Thin AI hype", "No competitive moat"], voice: "Skeptical strategist looking for durable leverage." },
      { name: "Sharon Wu", role: "VP Enterprise Delivery", short_role: "VP Del", context: "Aerospace · 2,500 eng", budget: 175, sensitivity: 0.29, priorities: ["Role-based permissions", "On-prem or VPC option"], red_flags: ["Public-only cloud", "Weak RBAC"], voice: "Strict on permissions and deployment boundaries." },
      { name: "Owen Gallagher", role: "Chief Revenue Officer", short_role: "CRO", context: "Series D · $120M ARR", budget: 145, sensitivity: 0.38, priorities: ["Pipeline acceleration", "Fast team ramp"], red_flags: ["Slow onboarding", "No CRM integration"], voice: "Buys anything that accelerates quarterly revenue." },
      { name: "Naomi Takahashi", role: "Managing Director", short_role: "MD", context: "Global Advisory · Tokyo", budget: 185, sensitivity: 0.27, priorities: ["Client-safe security", "Polished executive UX"], red_flags: ["Consumer feel", "Missing DPA"], voice: "Demands institutional polish and clean legal terms." },
    ],
    cohortBNames: ["Alistair Finch", "Beatrice Novak", "Carlos Mendoza", "Daria Sokolova", "Edward Cho", "Fiona MacLeod", "Gideon Ross", "Helene Laurent", "Ibrahim Al-Mansoor", "Jocelyn Price"],
    cohortBRegions: ["UK FTSE 100", "DACH Industrial", "LATAM Banking", "Nordic Energy", "APAC Telecom", "Canada FinServ", "US Defense", "France Luxury", "MENA Logistics", "ANZ Retail"],
  },
  {
    segment: "Finance & CFOs",
    hues: ["#0f766e", "#0d9488", "#115e59"],
    shapes: ["diamond", "grid", "hex"],
    cohortA: [
      { name: "Claire Lin", role: "Skeptical CFO", short_role: "CFO", context: "Series C · 280 staff", budget: 120, sensitivity: 0.72, priorities: ["Hard ROI under 90 days", "Replaces existing spend"], red_flags: ["Usage-billing surprises", "Annual lock-in"], voice: "Asks which budget line item this eliminates." },
      { name: "David Okafor", role: "Head of Procurement", short_role: "Procure", context: "Global Bank · Vendor Ops", budget: 150, sensitivity: 0.62, priorities: ["Transparent pricing tiers", "Standard DPA & redlines"], red_flags: ["Contact-sales-only pricing", "Hidden add-ons"], voice: "Flags opaque pricing and vendor lock-in fast." },
      { name: "Rebecca Stein", role: "VP Finance", short_role: "VP Fin", context: "Series B · $28M ARR", budget: 105, sensitivity: 0.68, priorities: ["Predictable seat caps", "Monthly billing option"], red_flags: ["Surprise overages", "Long annual minimums"], voice: "Guards burn rate; hates surprise overage bills." },
      { name: "Martin Kowalczyk", role: "Corporate Controller", short_role: "Ctrl", context: "Public FinTech · 650 staff", budget: 115, sensitivity: 0.65, priorities: ["SOC-1/SOC-2 audit logs", "Clean ERP exports"], red_flags: ["No audit trail", "Manual CSV reconciliation"], voice: "Obsessed with clean auditability and controls." },
      { name: "Sandra Alvarez", role: "FP&A Director", short_role: "FP&A", context: "Mid-Market SaaS", budget: 90, sensitivity: 0.66, priorities: ["Clear payback math", "Self-serve upgrade path"], red_flags: ["Vague time-savings claims", "Opaque enterprise uplift"], voice: "Tests every vendor claim against spreadsheet math." },
      { name: "Trevor Walsh", role: "Head of Vendor Risk", short_role: "Risk", context: "Regional Bank", budget: 135, sensitivity: 0.55, priorities: ["Vendor financial stability", "Clear SLA penalties"], red_flags: ["Seed-stage risk", "Missing insurance/SOC-2"], voice: "Conservative buyer; requires proof of durability." },
      { name: "Priyanka Desai", role: "RevOps & Billing Lead", short_role: "RevOps", context: "Series C · $55M ARR", budget: 110, sensitivity: 0.54, priorities: ["Native Stripe & Salesforce sync", "Zero manual entry"], red_flags: ["Another data silo", "Broken webhook exports"], voice: "Hates tool sprawl; demands native billing sync." },
      { name: "Graham Bell", role: "Procurement Manager", short_role: "Buyer", context: "Healthcare Group", budget: 95, sensitivity: 0.74, priorities: ["Volume discount bands", "14-day pilot before PO"], red_flags: ["No trial before contract", "Per-viewer seat tax"], voice: "Never signs a PO without a clean pilot." },
      { name: "Lydia Vance-Ho", role: "Treasury Director", short_role: "Treas", context: "E-Commerce · $180M GMV", budget: 100, sensitivity: 0.64, priorities: ["Low implementation cost", "Clear fee schedule"], red_flags: ["Hidden platform fees", "High switching cost"], voice: "Hunts hidden fees and switching friction." },
      { name: "Pauline Meyer", role: "Fractional CFO", short_role: "fCFO", context: "Advises 9 Seed Startups", budget: 80, sensitivity: 0.7, priorities: ["Startup-friendly starter tier", "Multi-client billing"], red_flags: ["$500/mo floor", "5-seat minimums"], voice: "Recommends tools across 9 startups when pricing is fair." },
    ],
    cohortBNames: ["Alan Pritchard", "Brenda Cho", "Cyril Dubois", "Denise Park", "Eric Lind", "Farah Siddiqui", "Gordon Yu", "Hannah Ortiz", "Ivan Petrenko", "Julia Ramos"],
    cohortBRegions: ["EMEA FinOps", "Series D SaaS", "Private Equity PortCo", "Biotech Finance", "Logistics CFO", "Retail Chain", "InsurTech", "Payments Co", "B2B Marketplace", "Advisory Practice"],
  },
  {
    segment: "Engineering",
    hues: ["#2563eb", "#0284c7", "#3b82f6"],
    shapes: ["split", "hex", "orbit"],
    cohortA: [
      { name: "Tomas Herrera", role: "VP Engineering", short_role: "VP Eng", context: "Scale-up · 85 devs", budget: 95, sensitivity: 0.42, priorities: ["Native GitHub/CI workflows", "Devs adopt without nagging"], red_flags: ["Forces extra meetings", "Slow UI"], voice: "Cares if engineers genuinely use it on Monday." },
      { name: "Jonas Lindqvist", role: "Staff Engineer", short_role: "Staff", context: "Open-Source Maintainer", budget: 35, sensitivity: 0.65, priorities: ["Keyboard-first speed", "Open export & CLI/API"], red_flags: ["Heavy UI lag", "Proprietary lock-in"], voice: "Laconic senior dev; respects crisp speed." },
      { name: "Priya Nair", role: "Staff ML Engineer", short_role: "ML Eng", context: "AI Infra Startup", budget: 65, sensitivity: 0.52, priorities: ["Reproducible outputs", "Clean API & webhooks"], red_flags: ["Black-box AI fluff", "No API"], voice: "Skeptical of AI hype; wants real benchmarks." },
      { name: "Alexei Volkov", role: "Principal Architect", short_role: "Arch", context: "Cloud Platform · 400 eng", budget: 110, sensitivity: 0.38, priorities: ["Sub-100ms latency", "Zero-friction auth & SDKs"], red_flags: ["Fragile webhooks", "Poor docs"], voice: "Judges software by API ergonomics and latency." },
      { name: "Keiko Tanaka", role: "Engineering Manager", short_role: "Eng Mgr", context: "Series B · 3 squads", budget: 75, sensitivity: 0.48, priorities: ["Clear sprint visibility", "Low admin busywork"], red_flags: ["Jira-style bloat", "Noisy alerts"], voice: "Wants visibility without turning devs into clerks." },
      { name: "Samir Patel", role: "Platform Lead", short_role: "Plat", context: "FinTech · Kubernetes", budget: 85, sensitivity: 0.45, priorities: ["Terraform/IaC support", "Predictable reliability"], red_flags: ["Click-ops only", "No status page"], voice: "Automates everything; rejects click-only tools." },
      { name: "Mina Kwon", role: "Senior Frontend Eng", short_role: "FE Eng", context: "Design-led SaaS", budget: 40, sensitivity: 0.58, priorities: ["Snappy UI craft", "Clean Figma/GitHub links"], red_flags: ["Janky UI", "Cluttered sidebars"], voice: "Spots sloppy UX in three seconds." },
      { name: "Lucas Berg", role: "DevOps Director", short_role: "DevOps", context: "E-Commerce · 120 eng", budget: 90, sensitivity: 0.46, priorities: ["Fast incident triage", "Clean SSO & audit logs"], red_flags: ["SSO paywall", "Brittle webhooks"], voice: "Hates paying enterprise tax just for SSO." },
      { name: "Darius Grant", role: "Tech Lead", short_role: "Lead", context: "Series A · 14 devs", budget: 55, sensitivity: 0.54, priorities: ["Live in 10 minutes", "Replaces 2 messy tools"], red_flags: ["Book-a-demo wall", "Steep config"], voice: "Ships fast; bounces on sales gates." },
      { name: "Sonia Rossi", role: "QA & Release Lead", short_role: "QA Lead", context: "B2B SaaS · 60 devs", budget: 60, sensitivity: 0.5, priorities: ["Clean bug triage", "Zero duplicate tracking"], red_flags: ["Fragmented context", "Weak search"], voice: "Lives in issue queues; loves crisp triage." },
    ],
    cohortBNames: ["Benji Park", "Chiara Conti", "Declan Byrne", "Esha Verma", "Felix Brandt", "Gina Delgado", "Hiroshi Mori", "Ida Sorensen", "Jarek Nowak", "Kira Osei"],
    cohortBRegions: ["Berlin Scale-up", "London FinTech", "Dublin Cloud", "Bangalore SaaS", "Zurich AI Lab", "Austin DevTools", "Tokyo Robotics", "Stockholm Gaming", "Warsaw Infra", "Toronto AI"],
  },
  {
    segment: "Security & IT",
    hues: ["#0369a1", "#4338ca", "#1d4ed8"],
    shapes: ["rings", "grid", "hex"],
    cohortA: [
      { name: "Nadia Petrov", role: "Security CISO", short_role: "CISO", context: "Regulated FinTech", budget: 160, sensitivity: 0.3, priorities: ["SOC-2 Type II & ISO-27001", "Zero AI model training"], red_flags: ["Vague data policy", "Missing SOC-2"], voice: "Paranoid by profession; vetoes vague security." },
      { name: "Kenji Sato", role: "IT Director", short_role: "IT Dir", context: "Healthcare · 600 seats", budget: 90, sensitivity: 0.52, priorities: ["Okta SCIM provisioning", "HIPAA BAA availability"], red_flags: ["SSO paywall", "No BAA"], voice: "Protects helpdesk load; hates SSO tax." },
      { name: "Omar Farooq", role: "Head of InfoSec", short_role: "InfoSec", context: "Series C · Cloud AI", budget: 140, sensitivity: 0.35, priorities: ["Granular RBAC & audit logs", "Data residency controls"], red_flags: ["Broad OAuth scopes", "No audit export"], voice: "Checks OAuth scopes and audit logs first." },
      { name: "Brenda Jenkins", role: "VP IT Operations", short_role: "VP IT", context: "Enterprise · 2,000 seats", budget: 125, sensitivity: 0.44, priorities: ["Zero-touch Okta/Azure AD", "License reclamation"], red_flags: ["Shadow IT signups", "Orphaned paid seats"], voice: "Cuts tools that create license sprawl." },
      { name: "Sven Lindberg", role: "Data Privacy Officer", short_role: "DPO", context: "EU SaaS · GDPR Lead", budget: 115, sensitivity: 0.48, priorities: ["EU hosting & GDPR DPA", "Clear sub-processor list"], red_flags: ["No DPA", "Unclear AI sub-processors"], voice: "Blocks US-only tools lacking clear GDPR terms." },
      { name: "Tessa Morales", role: "AppSec Architect", short_role: "AppSec", context: "Payments Platform", budget: 130, sensitivity: 0.36, priorities: ["Isolated sandboxing", "Least-privilege tokens"], red_flags: ["Shared multi-tenant exec", "Static API keys"], voice: "Loves real kernel isolation; hates static keys." },
      { name: "Victor Mensah", role: "Compliance Lead", short_role: "Comply", context: "GovTech · FedRAMP", budget: 145, sensitivity: 0.38, priorities: ["Verifiable compliance badge", "Immutable change history"], red_flags: ["No security trust center", "Missing logs"], voice: "Needs a public trust center before day 1." },
      { name: "Anika Verma", role: "Cloud SecOps Lead", short_role: "SecOps", context: "Series B · 180 staff", budget: 100, sensitivity: 0.45, priorities: ["SIEM log streaming", "Short-lived tokens"], red_flags: ["No webhook logs", "Weak MFA"], voice: "Wants clean logs and zero permanent secrets." },
      { name: "Greg Kowalski", role: "Enterprise IT Admin", short_role: "IT Adm", context: "Mid-Market · 350 seats", budget: 70, sensitivity: 0.58, priorities: ["Simple seat management", "Responsive support"], red_flags: ["Confusing billing tiers", "Slow tickets"], voice: "Runs a 3-person IT team; needs zero drama." },
      { name: "Mei-Ling Zhou", role: "AI Governance Lead", short_role: "AI Gov", context: "Fortune 500 Bank", budget: 155, sensitivity: 0.32, priorities: ["Zero-retention inference", "Model provenance"], red_flags: ["Opaque AI training", "No guardrails"], voice: "Approves AI only with zero-retention proof." },
    ],
    cohortBNames: ["Arthur Vance", "Celine Dupont", "Deepak Rao", "Ewa Zielinska", "Frank Costello", "Giselle Silva", "Hassan Ali", "Ingrid Holm", "Jonah Kim", "Kendra Cole"],
    cohortBRegions: ["Swiss Bank", "NHS Health", "US FinServ", "EU InsurTech", "Defense Prime", "Cloud Telecom", "BioPharma", "Nordic Gov", "APAC Payments", "Global Legal"],
  },
  {
    segment: "Startup Founders",
    hues: ["#4f46e5", "#6d28d9", "#7c3aed"],
    shapes: ["orbit", "diamond", "rings"],
    cohortA: [
      { name: "Maya Patel", role: "Series A Founder", short_role: "Founder", context: "18-person AI SaaS", budget: 75, sensitivity: 0.52, priorities: ["Live in 5 minutes", "Saves team hours this week"], red_flags: ["Book-a-demo wall", "Enterprise bloat"], voice: "Time-starved founder; tries self-serve immediately." },
      { name: "Elena Rostova", role: "VC Principal", short_role: "VC", context: "Seed & Series A Fund", budget: 120, sensitivity: 0.35, priorities: ["10x better than incumbent", "Clear workflow wedge"], red_flags: ["Thin wrapper feel", "No clear ICP"], voice: "Spots vitamin vs painkiller in 5 seconds." },
      { name: "Liam O'Connor", role: "YC Seed Founder", short_role: "YC CEO", context: "5-person DevTool", budget: 45, sensitivity: 0.62, priorities: ["Generous startup tier", "Ship faster today"], red_flags: ["Sales calls", "High seat minimums"], voice: "Moves at warp speed; allergic to sales demos." },
      { name: "Aisha Al-Rashid", role: "Co-Founder & CTO", short_role: "Co-CTO", context: "Seed · 11 staff", budget: 65, sensitivity: 0.54, priorities: ["Zero ops babysitting", "Clean docs & API"], red_flags: ["Slow onboarding", "Hidden fees"], voice: "Technical founder optimizing eng velocity." },
      { name: "Noah Friedman", role: "Series B CEO", short_role: "CEO", context: "65-person B2B SaaS", budget: 110, sensitivity: 0.44, priorities: ["Team alignment", "Scales from 65 to 250"], red_flags: ["Outgrown quickly", "Missing SSO"], voice: "Wants startup speed that won't break at Series C." },
      { name: "Chloe Tan", role: "Consumer App Founder", short_role: "App CEO", context: "Pre-Seed · 4 staff", budget: 35, sensitivity: 0.68, priorities: ["Instant free trial", "Looks great in investor updates"], red_flags: ["Credit card upfront", "Clunky UI"], voice: "Cash-conscious; loves fast self-serve trials." },
      { name: "Mateusz Krol", role: "AI Startup Founder", short_role: "AI CEO", context: "Seed · 9 engineers", budget: 60, sensitivity: 0.55, priorities: ["Fast iteration loop", "No vendor sprawl"], red_flags: ["Wiring 4 API keys", "Flaky latency"], voice: "Hates gluing 4 vendors together." },
      { name: "Zara Mensah", role: "HealthTech Founder", short_role: "CEO", context: "Series A · 24 staff", budget: 85, sensitivity: 0.48, priorities: ["Trust & compliance path", "Clear pricing"], red_flags: ["No SOC-2 roadmap", "Opaque enterprise tier"], voice: "Needs startup UX with credible security." },
      { name: "Julian Park", role: "Bootstrapped Founder", short_role: "Bootstr", context: "$1.8M ARR · 7 staff", budget: 50, sensitivity: 0.66, priorities: ["High ROI per dollar", "No forced seat upgrades"], red_flags: ["Seat creep", "Enterprise bloat"], voice: "Pays happily for tools that protect margin." },
      { name: "Sofia Alvarez", role: "Seed Investor", short_role: "Partner", context: "Operator Angel · 40 deals", budget: 100, sensitivity: 0.4, priorities: ["Immediate aha moment", "Strong organic pull"], red_flags: ["Confusing pitch", "Crowded feature parity"], voice: "Evaluates whether portfolio founders will adopt it." },
    ],
    cohortBNames: ["Amir Haddad", "Bianca Costa", "Callum Reid", "Devika Sen", "Emil Novak", "Freya Holm", "Gustavo Lima", "Hana Kim", "Ilias Papadopoulos", "Jada Brooks"],
    cohortBRegions: ["SF Seed AI", "NYC FinTech", "London B2B", "Bengaluru DevTool", "Berlin SaaS", "Stockholm AI", "Sao Paulo FinTech", "Seoul Consumer", "Athens Infra", "LA CreatorTech"],
  },
  {
    segment: "Product & Design",
    hues: ["#7c3aed", "#9333ea", "#a855f7"],
    shapes: ["orbit", "split", "diamond"],
    cohortA: [
      { name: "Hannah Park", role: "VP of Design", short_role: "Des VP", context: "Public Tech · 45 designers", budget: 85, sensitivity: 0.4, priorities: ["Craft & keyboard speed", "Free viewer seats"], red_flags: ["Clunky UX", "Viewer seat tax"], voice: "Obsessed with craft; hates viewer seat taxes." },
      { name: "Samir Haddad", role: "Senior PM", short_role: "Sr PM", context: "Series B · B2B Workflow", budget: 55, sensitivity: 0.48, priorities: ["Clear roadmap visibility", "Fast stakeholder buy-in"], red_flags: ["Feature creep", "Messy notifications"], voice: "Focuses on team adoption and roadmap clarity." },
      { name: "Clara Lind", role: "Head of Product", short_role: "Head PM", context: "Series C · 12 PMs", budget: 95, sensitivity: 0.42, priorities: ["Customer feedback loop", "Clean eng handoff"], red_flags: ["Disconnected specs", "Slow search"], voice: "Links customer insights directly to shipping." },
      { name: "Devon Morales", role: "Design Systems Lead", short_role: "DesSys", context: "Enterprise SaaS", budget: 70, sensitivity: 0.46, priorities: ["Consistent tokens & polish", "Low visual clutter"], red_flags: ["Dated UI", "Inconsistent layouts"], voice: "Judges product rigor by typography and motion." },
      { name: "Yuki Watanabe", role: "Staff Product Designer", short_role: "Staff D", context: "Consumer Tech", budget: 50, sensitivity: 0.54, priorities: ["Fast prototyping", "Effortless sharing"], red_flags: ["Lagging canvas", "Login wall for reviewers"], voice: "Wants zero friction sharing links with PMs." },
      { name: "Rachel Bennett", role: "Group PM", short_role: "GPM", context: "Marketplace · 150 staff", budget: 80, sensitivity: 0.45, priorities: ["Cross-team dependencies", "Executive digests"], red_flags: ["Manual status decks", "Weak filtering"], voice: "Hates building Friday status slides by hand." },
      { name: "Theo Laurent", role: "UX Research Lead", short_role: "UXR", context: "Mid-Market SaaS", budget: 65, sensitivity: 0.52, priorities: ["Fast customer signal", "Traceable quotes"], red_flags: ["Synthetic fluff", "No segment filtering"], voice: "Checks whether feedback sounds like real humans." },
      { name: "Nora Gallagher", role: "Director of Product", short_role: "Dir PM", context: "FinTech · 80 staff", budget: 90, sensitivity: 0.44, priorities: ["Spec-to-launch velocity", "SOC-2 approval"], red_flags: ["Security delays", "No Jira import"], voice: "Needs effortless import from existing trackers." },
      { name: "Kai Zimmerman", role: "Product Ops Manager", short_role: "ProdOps", context: "Scale-up · 220 staff", budget: 75, sensitivity: 0.49, priorities: ["Clean templates & rollups", "Automations"], red_flags: ["Tool fragmentation", "Weak permissions"], voice: "Standardizes workflows across 10 squads." },
      { name: "Amina Diallo", role: "Lead Product Designer", short_role: "Lead D", context: "Series A · 20 staff", budget: 45, sensitivity: 0.56, priorities: ["Minimal learning curve", "Fair startup pricing"], red_flags: ["Paying for PM viewers", "Heavy chrome"], voice: "Loves fast tools that stay out of the way." },
    ],
    cohortBNames: ["Ava Rossi", "Bram De Vries", "Camila Ortiz", "Danilo Silva", "Elsa Bergstrom", "Farid Mansour", "Greta Weber", "Hugo Martin", "Iris Chen", "Jules Moreau"],
    cohortBRegions: ["Milan Studio", "Amsterdam SaaS", "Madrid Tech", "Lisbon Product", "Gothenburg UX", "Dubai Digital", "Munich B2B", "Paris SaaS", "Singapore Tech", "Montreal Games"],
  },
  {
    segment: "Agencies",
    hues: ["#d97706", "#ea580c", "#b45309"],
    shapes: ["hex", "rings", "split"],
    cohortA: [
      { name: "Leo Brooks", role: "Agency Owner", short_role: "Agency", context: "12-person Design Studio", budget: 70, sensitivity: 0.6, priorities: ["Free client guest seats", "Looks sharp in client demos"], red_flags: ["Charging full seats for clients", "Per-project fees"], voice: "Margin-conscious owner; hates client seat taxes." },
      { name: "Camille Moreau", role: "Creative Director", short_role: "CD", context: "Brand Agency · 28 staff", budget: 85, sensitivity: 0.54, priorities: ["Client-ready presentation", "Multi-brand workspaces"], red_flags: ["Ugly shared links", "No white-label"], voice: "Needs every client touchpoint to look bespoke." },
      { name: "Derrick Simmons", role: "Dev Shop Founder", short_role: "DevShop", context: "20-person Consultancy", budget: 80, sensitivity: 0.58, priorities: ["Multi-client repos & boards", "Predictable seat cost"], red_flags: ["Per-workspace billing", "Slow onboarding"], voice: "Runs 8 client engagements at once." },
      { name: "Tanya Alverez", role: "Performance Agency Lead", short_role: "Perf Ag", context: "Paid Growth · 15 staff", budget: 65, sensitivity: 0.62, priorities: ["Fast landing-page testing", "Clear ROI proof for clients"], red_flags: ["Hard to show client lift", "No exports"], voice: "Sells measurable conversion lift to clients." },
      { name: "Oliver Grant", role: "Digital Consultancy Partner", short_role: "Partner", context: "45-person Firm", budget: 105, sensitivity: 0.48, priorities: ["Enterprise client compliance", "Clean handoff"], red_flags: ["Missing SOC-2", "No guest roles"], voice: "Enterprise clients audit every tool his firm uses." },
      { name: "Sienna Cho", role: "Webflow Studio Founder", short_role: "Studio", context: "6-person Web Studio", budget: 45, sensitivity: 0.68, priorities: ["Fast client feedback", "Affordable small-team plan"], red_flags: ["$100+ minimums", "Seat creep"], voice: "Wants crisp client collaboration without bloat." },
      { name: "Rohan Kapoor", role: "Product Studio CTO", short_role: "St CTO", context: "MVP Factory · 30 eng", budget: 90, sensitivity: 0.52, priorities: ["Rapid prototyping", "Clean client transfer"], red_flags: ["Vendor lock-in", "Clumsy permissions"], voice: "Ships 12 startup MVPs a year." },
      { name: "Megan Foster", role: "Account Director", short_role: "AcctDir", context: "PR & Strategy Agency", budget: 60, sensitivity: 0.6, priorities: ["Simple client links", "Zero login friction"], red_flags: ["Forcing clients to register", "Tech jargon"], voice: "Clients abandon anything requiring a new password." },
      { name: "Nikos Pappas", role: "UX Consultancy Lead", short_role: "UX Ag", context: "8-person Research Shop", budget: 55, sensitivity: 0.64, priorities: ["Fast pitch validation", "Shareable scorecards"], red_flags: ["Generic insights", "High per-run fees"], voice: "Uses rapid user-testing tools on every pitch." },
      { name: "Whitney Brooks", role: "Fractional CMO Agency", short_role: "CMO Ag", context: "10-person GTM Team", budget: 75, sensitivity: 0.56, priorities: ["Positioning & messaging tests", "Fast A/B copy checks"], red_flags: ["Slow turnaround", "Fuzzy verdicts"], voice: "Tests positioning before spending client ad budgets." },
    ],
    cohortBNames: ["Andre Costa", "Bella Rossi", "Connor Walsh", "Dina Haddad", "Enzo Marino", "Flora Chen", "Gavin Reid", "Holly Park", "Imran Malik", "Jade Meyer"],
    cohortBRegions: ["LA Brand Shop", "London DevStudio", "Toronto Growth", "Austin UX Shop", "Sydney Digital", "Chicago GTM", "Miami Creative", "Berlin Studio", "Singapore Agency", "Dublin Consult"],
  },
  {
    segment: "SMB Owners",
    hues: ["#b45309", "#0f766e", "#ca8a04"],
    shapes: ["rings", "grid", "diamond"],
    cohortA: [
      { name: "Rosa Morales", role: "Small Business Owner", short_role: "Cafe", context: "3 Specialty Cafes", budget: 45, sensitivity: 0.8, priorities: ["Zero tech jargon", "Saves weekend hours or cash"], red_flags: ["Tech-bro copy", "Complex setup"], voice: "Practical operator; zero patience for SaaS buzzwords." },
      { name: "Tanya Kowalski", role: "Operations Manager", short_role: "Ops Mgr", context: "Regional Logistics · 40 staff", budget: 65, sensitivity: 0.68, priorities: ["Dead-simple staff training", "Flat predictable pricing"], red_flags: ["Needs an engineer", "Per-user price shock"], voice: "Asks if non-technical staff will actually use it." },
      { name: "Arthur Pendelton", role: "Fractional Exec", short_role: "Advisor", context: "Independent Consultant", budget: 60, sensitivity: 0.55, priorities: ["Executive-ready output", "Fair solo tier"], red_flags: ["5-seat minimum", "Forced team onboarding"], voice: "Pays gladly for leverage, refuses seat minimums." },
      { name: "Dante Ricci", role: "E-Commerce Founder", short_role: "Shopify", context: "$4M DTC Home Goods", budget: 75, sensitivity: 0.64, priorities: ["Direct margin impact", "Fast setup"], red_flags: ["Slow ROI", "Requires custom dev"], voice: "Watches every monthly SaaS line item like a hawk." },
      { name: "Linda O'Malley", role: "Dental Practice Owner", short_role: "Clinic", context: "2 Clinics · 18 staff", budget: 55, sensitivity: 0.72, priorities: ["Simple front-desk UX", "Reliable phone/chat support"], red_flags: ["Steep learning curve", "No human support"], voice: "Zero IT staff; needs plug-and-play clarity." },
      { name: "Carlos Vega", role: "HVAC Company Owner", short_role: "Trades", context: "22 Field Techs", budget: 60, sensitivity: 0.74, priorities: ["Works cleanly on mobile", "Cuts admin paperwork"], red_flags: ["Desktop-only", "Silicon Valley jargon"], voice: "Runs business from his truck; hates jargon." },
      { name: "Hellen Nyambura", role: "Boutique Law Partner", short_role: "Law", context: "9-Attorney Firm", budget: 90, sensitivity: 0.56, priorities: ["Client confidentiality", "Clear flat pricing"], red_flags: ["Unclear AI privacy", "No audit trail"], voice: "Strict on confidentiality and billing predictability." },
      { name: "Frankie Russo", role: "Restaurant Group GM", short_role: "Rest GM", context: "4 Neighborhood Bistros", budget: 50, sensitivity: 0.78, priorities: ["Saves manager hours", "No long-term lock-in"], red_flags: ["Annual contract", "Overbuilt software"], voice: "Thin margins; buys only obvious time-savers." },
      { name: "Patrice Laurent", role: "Real Estate Broker", short_role: "Broker", context: "14-Agent Office", budget: 70, sensitivity: 0.62, priorities: ["Looks impressive to clients", "Easy agent adoption"], red_flags: ["Complicated dashboards", "Hidden add-ons"], voice: "Agents drop anything that takes >5 minutes to learn." },
      { name: "Samira Khan", role: "Accounting Firm Owner", short_role: "CPA", context: "11-Person Tax Practice", budget: 85, sensitivity: 0.58, priorities: ["Accurate numbers", "Clean client portal"], red_flags: ["Hallucinated math", "Weak exports"], voice: "Zero tolerance for sloppy math or flaky exports." },
    ],
    cohortBNames: ["Arturo Diaz", "Bethany Cole", "Craig Miller", "Doris Vance", "Elias Stone", "Fatima Zahra", "George Papadakis", "Heidi Braun", "Isaac Levy", "Joanne Wu"],
    cohortBRegions: ["Bakery Chain", "Freight Co", "Solo CPA", "DTC Apparel", "Vet Clinic", "Solar Installer", "IP Law Firm", "Catering Co", "Property Mgmt", "Bookkeeping"],
  },
  {
    segment: "Creators & Solo",
    hues: ["#059669", "#db2777", "#0891b2"],
    shapes: ["split", "orbit", "diamond"],
    cohortA: [
      { name: "Devon Kim", role: "Indie Hacker", short_role: "Indie", context: "3 Bootstrapped Micro-SaaS", budget: 25, sensitivity: 0.84, priorities: ["Generous free tier", "Ship in 10 minutes"], red_flags: ["$50+ starter", "Can build it in a weekend"], voice: "Thrifty builder; benchmarks against DIY." },
      { name: "Mateo Silva", role: "Freelance Designer", short_role: "FreeDes", context: "Brand & Product Solo", budget: 30, sensitivity: 0.76, priorities: ["Fair solo price", "Beautiful output"], red_flags: ["Seat creep", "Cancel friction"], voice: "Watches monthly subscriptions closely." },
      { name: "Chloe Beaumont", role: "Growth Marketer", short_role: "Growth", context: "DTC Brand · Lifecycle", budget: 50, sensitivity: 0.56, priorities: ["Fast experiments", "Clear conversion lift"], red_flags: ["Hard to prove lift", "Generic templates"], voice: "Metric-driven; asks what conversion number moves." },
      { name: "Zoe Alvarez", role: "Gen-Z Creator", short_role: "Creator", context: "480k TikTok · Lifestyle", budget: 22, sensitivity: 0.76, priorities: ["Instant payoff on mobile", "Free trial without card"], red_flags: ["Feels corporate", "Too many forms"], voice: "Fast-scrolling creator; zero tolerance for boring UX." },
      { name: "Kieran Doyle", role: "Newsletter Writer", short_role: "Writer", context: "85k Substack Subs", budget: 35, sensitivity: 0.68, priorities: ["Clean research & writing flow", "Easy link embeds"], red_flags: ["Cluttered UI", "AI-slop tone"], voice: "Hates robotic AI prose; pays for crisp craft." },
      { name: "Mina Sato", role: "YouTube Producer", short_role: "YouTube", context: "220k Tech Channel", budget: 40, sensitivity: 0.64, priorities: ["Fast workflow speed", "Visual polish for demos"], red_flags: ["Slow exports", "Watermarks"], voice: "Looks for things that pop on screen." },
      { name: "Toby Mercer", role: "Solo AI Developer", short_role: "SoloDev", context: "Ships Weekly Apps", budget: 30, sensitivity: 0.78, priorities: ["Zero API key juggling", "Pay-as-you-go pricing"], red_flags: ["$99/mo floor", "Complex billing"], voice: "Loves single-platform speed and usage pricing." },
      { name: "Aaliyah Brooks", role: "Notion & Ops Creator", short_role: "OpsSolo", context: "Templates + Consulting", budget: 28, sensitivity: 0.74, priorities: ["Clean templates", "Shareable client views"], red_flags: ["Ugly embeds", "Paywalled sharing"], voice: "Obsessed with clean visual organization." },
      { name: "Rafael Gomez", role: "Podcast Host", short_role: "Podcast", context: "B2B Founder Show", budget: 35, sensitivity: 0.7, priorities: ["Saves prep hours", "Simple solo pricing"], red_flags: ["Team-only tiers", "Bloat"], voice: "Pays for tools that save 3 hours every week." },
      { name: "Linnea Holm", role: "Solo Copywriter", short_role: "Copy", context: "SaaS Landing Pages", budget: 32, sensitivity: 0.72, priorities: ["Honest buyer objections", "Zero fluff"], red_flags: ["Generic AI praise", "Overpriced"], voice: "Uses buyer objections to write sharper headlines." },
    ],
    cohortBNames: ["Arjun Rao", "Brooke Lane", "Caleb Cruz", "Dahlia Moon", "Ezra Klein", "Faye Lin", "Gabe Torres", "Hazel Bell", "Ian Cho", "Juno Park"],
    cohortBRegions: ["Micro-SaaS EU", "UI Freelancer", "Lifecycle Solo", "IG Creator", "Tech Blogger", "Short-form Ed", "OSS Indie", "Solopreneur", "Course Maker", "Pitch Coach"],
  },
  {
    segment: "Everyday Consumers",
    hues: ["#e11d48", "#ca8a04", "#0284c7"],
    shapes: ["rings", "split", "grid"],
    cohortA: [
      { name: "Ethan Brooks", role: "College Junior", short_role: "Student", context: "CS & Econ Major", budget: 12, sensitivity: 0.94, priorities: ["Free student tier", "Saves serious time"], red_flags: ["Over $10/mo", "Free alternative exists"], voice: "Broke smart student; compares to free tools." },
      { name: "Grace Chen", role: "Everyday Commuter", short_role: "RN", context: "Nurse · Side Hustler", budget: 24, sensitivity: 0.82, priorities: ["Simple mobile UX", "1-tap cancel anytime"], red_flags: ["Renewal traps", "Overpriced"], voice: "Practical everyday buyer; tests mass-market appeal." },
      { name: "Jordan Hayes", role: "Busy Parent", short_role: "Parent", context: "Dual-Income · 2 Kids", budget: 28, sensitivity: 0.74, priorities: ["Removes weeknight chaos", "Zero setup homework"], red_flags: ["Another app to babysit", "Over $25/mo"], voice: "Exhausted parent; buys only real daily relief." },
      { name: "Walter Jenkins", role: "Retired Engineer", short_role: "Retiree", context: "Active Investor · 67", budget: 35, sensitivity: 0.68, priorities: ["Crystal-clear plain English", "Trustworthy billing"], red_flags: ["Tiny text", "Hypey marketing"], voice: "No-nonsense consumer who reads fine print." },
      { name: "Brianna Carter", role: "High School Teacher", short_role: "Teacher", context: "Public School · Busy", budget: 15, sensitivity: 0.88, priorities: ["Educator discount", "Dead simple"], red_flags: ["$20+/mo", "Complex menus"], voice: "Tight budget; loves clear free/educator plans." },
      { name: "Diego Ramirez", role: "Grad Student", short_role: "PhD", context: "Bioinformatics Lab", budget: 14, sensitivity: 0.9, priorities: ["Free academic tier", "Reliable output"], red_flags: ["Paywall on day 1", "No export"], voice: "Lives on stipend; won't pay without free trial." },
      { name: "Ashley Kim", role: "Young Professional", short_role: "Analyst", context: "First Job · Urban Apt", budget: 25, sensitivity: 0.78, priorities: ["Saves daily friction", "Clean mobile app"], red_flags: ["Subscription fatigue", "Feels like work"], voice: "Already pays for 6 apps; strict cut line." },
      { name: "Malcolm Davis", role: "Fitness Coach", short_role: "Coach", context: "Personal Trainer", budget: 26, sensitivity: 0.76, priorities: ["Quick daily utility", "Easy phone access"], red_flags: ["Desktop-only", "Tech jargon"], voice: "Practical consumer; wants instant daily value." },
      { name: "Nadia Benali", role: "New Homeowner", short_role: "Home", context: "Suburban Household", budget: 30, sensitivity: 0.74, priorities: ["Saves real household cash", "Family sharing"], red_flags: ["Per-person family fees", "Gimmicky"], voice: "Pays only if it saves more than it costs." },
      { name: "Lucas Nguyen", role: "Rideshare & Gig Worker", short_role: "Gig", context: "Flexible Schedule", budget: 16, sensitivity: 0.88, priorities: ["Immediate practical value", "Under $15/mo"], red_flags: ["Expensive monthly fee", "Corporate fluff"], voice: "Every dollar counts; hates fluff." },
    ],
    cohortBNames: ["Abby Clark", "Brandon Lee", "Chloe Park", "Damian Ortiz", "Eva Novak", "Finn Walsh", "Gemma Reid", "Henry Zhao", "Isla Fraser", "Jayden Ross"],
    cohortBRegions: ["Undergrad", "ER Nurse", "Working Dad", "Retiree", "Middle School", "MBA Student", "City Renter", "Yoga Studio", "Young Family", "Delivery Pro"],
  },
];

function makeMonogram(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function buildAll200Personas(): BuyerPersona[] {
  const cohort100: BuyerPersona[] = [];
  const cohort200: BuyerPersona[] = [];

  for (let segIdx = 0; segIdx < SEGMENT_BLUEPRINTS.length; segIdx += 1) {
    const bp = SEGMENT_BLUEPRINTS[segIdx];
    for (let i = 0; i < 10; i += 1) {
      const seed = bp.cohortA[i];
      const hue = bp.hues[i % bp.hues.length];
      const shape = bp.shapes[i % bp.shapes.length];

      cohort100.push({
        index: cohort100.length,
        id: `${slugify(SEGMENT_SHORT_LABELS[bp.segment])}-${slugify(seed.name)}`,
        name: seed.name,
        monogram: makeMonogram(seed.name),
        role: seed.role,
        short_role: seed.short_role,
        context: seed.context,
        segment: bp.segment,
        avatar_shape: shape,
        avatar_hue: hue,
        budget_monthly_usd: seed.budget,
        price_sensitivity: seed.sensitivity,
        priorities: [...seed.priorities],
        red_flags: [...seed.red_flags],
        voice_hint: seed.voice,
      });

      const altName = bp.cohortBNames[i];
      const altRegion = bp.cohortBRegions[i];
      const altBudget = Math.max(8, Math.round(seed.budget * (i % 2 === 0 ? 0.92 : 1.08)));
      const altSensitivity = Math.min(0.95, Math.max(0.2, Math.round((seed.sensitivity + (i % 2 === 0 ? 0.04 : -0.04)) * 100) / 100));

      cohort200.push({
        index: 100 + cohort200.length,
        id: `${slugify(SEGMENT_SHORT_LABELS[bp.segment])}-${slugify(altName)}`,
        name: altName,
        monogram: makeMonogram(altName),
        role: seed.role,
        short_role: seed.short_role,
        context: altRegion,
        segment: bp.segment,
        avatar_shape: bp.shapes[(i + 1) % bp.shapes.length],
        avatar_hue: bp.hues[(i + 1) % bp.hues.length],
        budget_monthly_usd: altBudget,
        price_sensitivity: altSensitivity,
        priorities: [...seed.priorities],
        red_flags: [...seed.red_flags],
        voice_hint: `${seed.voice} (${altRegion} perspective.)`,
      });
    }
  }

  return [...cohort100, ...cohort200];
}

export const ALL_200_PERSONAS: readonly BuyerPersona[] = buildAll200Personas();

/**
 * Selects a balanced cohort across all 10 market segments:
 * - 50 buyers  -> 5 per segment (ordered cleanly by segment!)
 * - 100 buyers -> 10 per segment (default 10x10 Stadium Matrix!)
 * - 200 buyers -> 20 per segment (20x10 Mega Stadium Matrix!)
 */
export function selectPersonasForScale(scale: BuyerScale): BuyerPersona[] {
  const perSegment = scale / 10;
  const selected: BuyerPersona[] = [];
  for (const segment of SEGMENT_ORDER) {
    const segPool = ALL_200_PERSONAS.filter((p) => p.segment === segment).slice(0, perSegment);
    for (const p of segPool) {
      selected.push({ ...p, index: selected.length });
    }
  }
  return selected;
}

export const BUYER_PERSONAS_100: readonly BuyerPersona[] = selectPersonasForScale(100);

/**
 * Python micro-script seeded ONCE into the parent Firecracker VM (/workspace/buyer/eval_buyer.py)
 * and executed inside every forked child VM (egress: deny) to verify real microVM kernel isolation
 * and compute each buyer's isolated ROI & price-elasticity curve.
 */
export const BUYER_VM_EVAL_SCRIPT = `#!/usr/bin/env python3
import json
import math
import socket
import sys

def probe_egress_denied() -> bool:
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(0.12)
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

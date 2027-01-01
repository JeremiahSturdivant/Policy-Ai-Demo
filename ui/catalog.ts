// The id is a stable key shared with the Rust ledger and the evidence index.
// All labels are in display units. Fractions are normalized at the WASM boundary.
import {
  Landmark,
  Files,
  FlaskConical,
  GitBranch,
  Timer,
  CopyCheck,
  HandCoins,
  GraduationCap,
  ScanSearch,
  MessageCircleMore,
  Scale,
  Headset,
  ClipboardCheck,
  HeartHandshake,
  Sprout,
  Equal,
  Vote,
  Building2,
  Network,
  Server,
  ShieldCheck,
  EyeOff,
  BookOpen,
  Coins,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export const categories = [
  "Legislation",
  "Public services",
  "Public safety",
  "AI governance",
  "Rights & equity",
] as const;
export type Unit = "people" | "usd" | "days" | "hours" | "pct" | "pp" | "count" | "staff";
export type Lever = {
  label: string;
  note: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
};
export type Metric = { label: string; unit: Unit; better: "up" | "down" | "neutral"; note: string };
export type Policy = {
  id: number;
  name: string;
  icon: LucideIcon;
  category: (typeof categories)[number];
  description: string;
  scope: string;
  baseline: string;
  // Allowed control indices per outcome, in order of preference. Keep exposure
  // and measurement assumptions fixed when solving for a change in outcomes.
  targets: [number[], number[], number[], number[]];
  levers: Lever[];
  metrics: Metric[];
  calculation: string;
  limit: string;
  sources: string[];
};
function slider(
  label: string,
  value: number,
  note: string,
  max = 100,
  unit = "%",
  step = 1,
  min = 0,
): Lever {
  return { label, value, note, max, unit, step, min };
}
const up = "up",
  down = "down",
  flat = "neutral";
function metric(label: string, unit: Unit, better: Metric["better"], note: string): Metric {
  return { label, unit, better, note };
}
const [law, service, safety, gov, rights] = categories;
const bill = ["bills-2025"],
  budget = ["cbo-outlays-2025"];
const contacts = ["police-contacts-2022"];
const calls = ["calls-911-2021"];
const inventory = ["gao-ai-2024"];
const spending = ["police-direct-2024"];
export const catalog: Policy[] = [
  {
    id: 7,
    scope: "SNAP participants",
    baseline: "the current application process",
    targets: [
      [0, 2],
      [0, 1, 3],
      [0, 2],
      [0, 2],
    ],
    name: "SNAP automation",
    icon: HandCoins,
    category: service,
    description:
      "Explore how automated SNAP applications, simpler forms and human review could affect enrollment and costs.",
    levers: [
      slider(
        "AI adoption",
        65,
        "Share of the SNAP caseload covered by the new application process at full rollout.",
      ),
      slider(
        "Process simplification",
        55,
        "Work removed from the automatable portion of support spending, before review costs.",
      ),
      slider(
        "Outreach effectiveness",
        60,
        "Share of eligible nonparticipants who would enroll when reached by the new process.",
      ),
      slider(
        "Human review",
        35,
        "Share of assisted cases also checked by staff. Review adds time and gives people a chance to correct mistakes.",
      ),
    ],
    metrics: [
      metric(
        "People served",
        "people",
        up,
        "Average number of people receiving SNAP benefits each month.",
      ),
      metric(
        "Support costs",
        "usd",
        down,
        "Annual non-benefit costs. Includes administration, education and training. Excludes benefit transfers.",
      ),
      metric(
        "Participation rate",
        "pct",
        up,
        "Share of the estimated eligible population enrolled in SNAP.",
      ),
      metric(
        "Benefits paid",
        "usd",
        flat,
        "Total annual benefits at the area's FY 2025 benefit amount per participant.",
      ),
    ],
    calculation:
      "Divide FY 2025 monthly enrollment by assumed starting participation for the same caseload. All areas start with an illustrative 90% unless you change it in Advanced assumptions. At full rollout, adoption × outreach closes a share of the gap. Allocate national non-benefit costs by caseload. Assume half of that budget can change and full human review restores 20% of that portion on assisted cases.",
    limit:
      "The FY 2022 federal study covers a different population. Its capped rates cannot establish that every eligible person was served. Automation can also exclude people who need language, disability or in-person assistance. Review costs are modeled, but accuracy gains are unknown.",
    sources: ["snap-cases", "snap-other", "snap-benefits"],
  },
  {
    id: 1,
    scope: "U.S. federal budget",
    baseline: "no additional negotiated cut",
    targets: [[0, 3], [0], [0, 3], [2]],
    name: "Budget negotiations",
    icon: Landmark,
    category: law,
    description:
      "Estimate the spending Congress could review and renegotiate using AI-assisted budget analysis.",
    levers: [
      slider("Budget coverage", 65, "Share of federal outlays screened for potential changes."),
      slider(
        "Flagged spending",
        6,
        "Share of screened spending legislators bring into negotiation.",
        20,
        "%",
        0.5,
      ),
      slider(
        "Agreement rate",
        55,
        "Portion of the flagged dollars covered by a negotiated agreement.",
      ),
      slider(
        "Negotiated reduction",
        12,
        "Amount removed from agreed items, as a share of their value.",
        40,
      ),
    ],
    metrics: [
      metric(
        "Federal outlays",
        "usd",
        flat,
        "Annual spending after the agreed reductions, holding other outlays constant.",
      ),
      metric(
        "Agreed scope",
        "usd",
        flat,
        "Value of items for which negotiators reach an agreement, before cuts.",
      ),
      metric(
        "Budget reduction",
        "usd",
        flat,
        "Value removed from the budget, assuming the agreement is enacted.",
      ),
      metric("Unresolved items", "usd", down, "Flagged dollars that remain under negotiation."),
    ],
    calculation:
      "Screen a share of FY 2025 federal outlays. Multiply screened dollars by the flagged share and agreement rate. Apply the proposed reduction only to the agreed items.",
    limit:
      "Outlays are a scale reference. Many payments are mandatory, and a lower budget can mean fewer public services. This calculation cannot predict votes or the effects of a cut.",
    sources: budget,
  },
  {
    id: 2,
    scope: "U.S. Congress",
    baseline: "manual drafting",
    targets: [[0, 3], [0], [0, 3], [0]],
    name: "Legislative drafting",
    icon: Files,
    category: law,
    description:
      "Estimate staff time for AI-assisted congressional bills, amendments and legal review.",
    levers: [
      slider("Drafts assisted", 65, "Share of bills and amendments using AI writing assistance."),
      slider("Amendments per bill", 2, "Additional draft texts per introduced bill.", 10, "", 1),
      slider(
        "Drafting time saved",
        45,
        "Portion of the original drafting time saved per assisted text.",
      ),
      slider(
        "Extra legal review",
        8,
        "Additional staff hours to verify each assisted draft.",
        40,
        "h",
      ),
    ],
    metrics: [
      metric("Staff hours", "hours", down, "Total annual drafting time including extra review."),
      metric("Assisted drafts", "count", flat, "Bills and amendments that receive assistance."),
      metric("Legal review", "hours", flat, "Additional verification hours for assisted texts."),
      metric("Gross time saved", "hours", up, "Drafting hours saved before review."),
    ],
    calculation:
      "Use 2025 House and Senate introductions, adding the selected amendments per bill. Assign a standardized 40-hour staff week per text. Subtract drafting hours saved and add extra legal review.",
    limit:
      "Short amendments and long bills can take very different amounts of time. Faster drafts say nothing about legal quality or who had input.",
    sources: bill,
  },
  {
    id: 3,
    scope: "U.S. Congress",
    baseline: "no added bill testing",
    targets: [[0], [0, 1], [3, 0, 1], [3]],
    name: "Bill simulation",
    icon: FlaskConical,
    category: law,
    description:
      "Test how widely Congress could simulate proposed legislation before enactment and resolve failed checks.",
    levers: [
      slider(
        "Bills tested",
        75,
        "Share of introduced bills selected for a pre-enactment simulation.",
      ),
      slider(
        "Tests per bill",
        12,
        "Different economic or service conditions tested for each bill.",
        50,
        "",
        1,
        1,
      ),
      slider("Failed tests", 15, "Assumed share of simulated conditions that reveal a problem."),
      slider("Revision success", 65, "Share of tests that pass after a legislative revision."),
    ],
    metrics: [
      metric("Bills simulated", "count", up, "Introduced bills covered by the testing program."),
      metric("Tests run", "count", flat, "Total cases simulated each year."),
      metric("Checks resolved", "count", up, "Initially failed tests resolved by revisions."),
      metric("Open issues", "count", down, "Tests still failing after revisions."),
    ],
    calculation:
      "Multiply the annual count of bills introduced in 2025 by test coverage and tests per bill. Split failed tests into resolved and open issues using the revision success rate.",
    limit:
      "Each failure is a test result. Multiple failures may describe the same policy problem. Simulations cannot uncover conditions nobody thought to include.",
    sources: bill,
  },
  {
    id: 4,
    scope: "SNAP participants",
    baseline: "rule change without pre-launch checks",
    targets: [
      [2, 3],
      [2, 3],
      [2, 3],
      [2, 3],
    ],
    name: "Unintended benefit loss",
    icon: GitBranch,
    category: law,
    description:
      "Stress-test a new eligibility rule and estimate the reach of AI-assisted checks before benefits are lost.",
    levers: [
      slider(
        "Participants affected",
        40,
        "Share of existing SNAP participants covered by the proposed change.",
      ),
      slider(
        "Unintended loss rate",
        8,
        "Share of affected participants who could lose benefits in error.",
        25,
        "%",
        0.5,
      ),
      slider(
        "Detection coverage",
        75,
        "Proportion of potential losses a pre-launch simulation identifies.",
      ),
      slider("Correction rate", 80, "Proportion of identified problems corrected before rollout."),
    ],
    metrics: [
      metric(
        "Unintended losses",
        "people",
        down,
        "People who would still lose benefits despite the checks.",
      ),
      metric(
        "Losses prevented",
        "people",
        up,
        "People protected from unintended loss by a correction.",
      ),
      metric(
        "Benefits at risk",
        "usd",
        down,
        "Annual benefits associated with the remaining losses.",
      ),
      metric("Access retained", "people", up, "Affected participants who retain access."),
    ],
    calculation:
      "Start with the FY 2025 SNAP caseload. Apply the affected share and assumed loss rate to both paths. The policy path corrects detected losses. Value remaining losses at the current annual benefit per participant.",
    limit:
      "This is a stress test of a specified loss rate. It does not determine eligibility or estimate an actual bill’s legal effects.",
    sources: ["snap-cases", "snap-benefits"],
  },
  {
    id: 5,
    scope: "U.S. federal FOIA workload",
    baseline: "unchanged processing productivity",
    targets: [
      [0, 2],
      [0, 2],
      [0, 2],
      [0, 2],
    ],
    name: "Backlog forecasting",
    icon: Timer,
    category: service,
    description:
      "Explore a hypothetical work queue using federal public records requests, processing capacity and review time.",
    levers: [
      slider("AI adoption", 60, "Fraction of requests handled with AI assistance."),
      slider(
        "Throughput gain",
        30,
        "Additional cases staff can complete per assisted workflow.",
        80,
      ),
      slider("Review coverage", 50, "Proportion of assisted requests with a second staff check."),
      slider(
        "Review overhead",
        20,
        "Portion of normal throughput taken up by checking each reviewed workflow.",
        60,
      ),
    ],
    metrics: [
      metric(
        "Modeled queue",
        "count",
        down,
        "Requests left in this hypothetical queue at year-end. DOJ counts only overdue requests in its official backlog.",
      ),
      metric("Requests closed", "count", up, "Annual processing, capped at available requests."),
      metric(
        "Clearance time",
        "days",
        down,
        "Days to clear this queue at annual capacity if new arrivals stopped.",
      ),
      metric(
        "Cost per closure",
        "usd",
        down,
        "Processing and appeals budget per completed request.",
      ),
    ],
    calculation:
      "Seed the queue with 339,671 requests, using DOJ’s FY 2025 overdue count as a scale assumption. Each year add new requests, then subtract processing capacity, adjusted by adoption × (gain − review coverage × overhead). Capacity and demand grow together before the intervention.",
    limit:
      "The simulation has no request ages or deadlines. This queue cannot estimate the official overdue backlog. Clearance time differs from an individual’s wait.",
    sources: [
      "foia-backlog-2025",
      "foia-received-2025",
      "foia-processed-2025",
      "foia-processing-cost-2025",
    ],
  },
  {
    id: 6,
    scope: "U.S. federal FOIA workload",
    baseline: "all repeat checks retained",
    targets: [[1], [1], [1], [1]],
    name: "Redundant procedures",
    icon: CopyCheck,
    category: service,
    description:
      "Estimate how much administrative work could be removed by detecting repeat steps in public records requests.",
    levers: [
      slider(
        "Repeat steps",
        35,
        "Share of incoming requests with one potentially redundant check.",
      ),
      slider("Detection coverage", 65, "Share of repeat checks recognized by the system."),
      slider(
        "Required exceptions",
        20,
        "Share of detected steps that must be retained for legal or operational reasons.",
      ),
      slider(
        "Minutes per step",
        25,
        "Labor required to carry out one duplicate check.",
        90,
        "min",
        5,
        5,
      ),
    ],
    metrics: [
      metric("Repeat checks", "count", down, "Annual repeat steps left in the process."),
      metric("Hours released", "hours", up, "Estimated staff time freed for other tasks."),
      metric("Steps removed", "count", up, "Steps eliminated after mandatory exceptions."),
      metric("Remaining hours", "hours", down, "Staff time still required for repeat checks."),
    ],
    calculation:
      "Scale an assumed repeat-check rate to federal FOIA requests received in FY 2025. Exclude required exceptions from detected repeats and convert steps to hours.",
    limit:
      "Some apparent duplicates protect privacy or due process. This model only values staff time, and does not assume that released time becomes budget savings.",
    sources: ["foia-received-2025"],
  },
  {
    id: 8,
    scope: "U.S. FAFSA filings",
    baseline: "disruption without additional guidance",
    targets: [
      [1, 2],
      [1, 2],
      [1, 2],
      [1, 3],
    ],
    name: "FAFSA simplification",
    icon: GraduationCap,
    category: service,
    description:
      "Test whether application help and simplified forms could limit lost student aid submissions during a rollout.",
    levers: [
      slider(
        "First-time applicants",
        40,
        "Assumed share of submissions exposed to first-time filing difficulties.",
      ),
      slider(
        "Assistance coverage",
        70,
        "Share of the application pool offered AI-supported guidance.",
      ),
      slider(
        "Completion recovery",
        65,
        "Share of otherwise lost submissions restored among those offered help.",
      ),
      slider(
        "Support per form",
        15,
        "Staff minutes to support each assisted submission.",
        60,
        "min",
        5,
      ),
    ],
    metrics: [
      metric(
        "Forms submitted",
        "count",
        up,
        "Annual FAFSA submissions under a hypothetical repeat of a rollout disruption.",
      ),
      metric("Lost submissions", "count", down, "Expected filings still lost to disruption."),
      metric(
        "Filings restored",
        "count",
        up,
        "Filings recovered with simplified forms and support.",
      ),
      metric("Support hours", "hours", flat, "Staff support for assisted submissions."),
    ],
    calculation:
      "Use 17.7 million filings as the size of a new cycle. Apply GAO’s historical 9% decline to the assumed first-time population. Assistance and completion recovery restore part of that gap. Staff time covers supported unaffected submissions and every restored filing once.",
    limit:
      "The historical disruption affected groups unevenly. Submitting an application does not guarantee an aid award. The scenario does not attribute that disruption to AI.",
    sources: ["fafsa-2425", "gao-fafsa-drop"],
  },
  {
    id: 9,
    scope: "U.S. federal budget",
    baseline: "no added spending review",
    targets: [[0], [0], [3, 0], [2]],
    name: "Spending oversight",
    icon: ScanSearch,
    category: service,
    description:
      "Estimate the funding that performance reviews could check and redirect when programs miss their targets.",
    levers: [
      slider(
        "Outlays monitored",
        55,
        "Share of federal spending monitored against explicit program targets.",
      ),
      slider(
        "Flagged spending",
        5,
        "Share of monitored dollars triggering a performance review.",
        25,
        "%",
        0.5,
      ),
      slider(
        "Findings confirmed",
        40,
        "Portion of flagged dollars for which reviewers confirm a shortfall.",
      ),
      slider(
        "Remediation rate",
        60,
        "Portion of confirmed dollars reallocated or covered by a corrective plan.",
      ),
    ],
    metrics: [
      metric("Outlays reviewed", "usd", flat, "Dollars covered by monitoring each year."),
      metric("Confirmed gaps", "usd", flat, "Flagged dollars tied to a confirmed performance gap."),
      metric("Funds addressed", "usd", up, "Dollars covered by a corrective plan."),
      metric("Unconfirmed flags", "usd", down, "Dollars flagged but not confirmed by review."),
    ],
    calculation:
      "Start from FY 2025 federal outlays. Filter by review scope, target shortfall flags and confirmation rate. Apply a remediation rate to confirmed dollars.",
    limit:
      "A missed target can reflect a hard-to-serve population or poor measures. Flags are neither proof of waste nor cash savings.",
    sources: budget,
  },
  {
    id: 10,
    scope: "Resident population",
    baseline: "no added free service",
    targets: [[0], [0, 2], [3, 0], [3]],
    name: "Free policy analysis",
    icon: MessageCircleMore,
    category: service,
    description:
      "Size a free public AI service that helps residents understand proposals and their likely effects.",
    levers: [
      slider(
        "Resident uptake",
        20,
        "Share of residents in the selected area using the service during the year.",
      ),
      slider(
        "Queries per person",
        12,
        "Average number of policy questions per user each year.",
        100,
        "",
        1,
        1,
      ),
      slider(
        "Cost per answer",
        0.25,
        "Marginal service cost for one answer, excluding staff review.",
        2,
        "$",
        0.05,
      ),
      slider("Expert review", 10, "Share of responses sampled by a policy specialist."),
    ],
    metrics: [
      metric(
        "Residents reached",
        "people",
        up,
        "Residents using the service at least once annually.",
      ),
      metric("Service cost", "usd", flat, "Annual cost of generating responses."),
      metric("Answers reviewed", "count", up, "Responses checked by a specialist."),
      metric("Unchecked answers", "count", flat, "Responses outside the expert sample."),
    ],
    calculation:
      "Use the selected area’s 2025 Census estimate as the reference population. Multiply users by questions per person and unit cost, and split answers by review coverage.",
    limit:
      "Generating a response does not establish accuracy or understanding. Internet access, language, age, accessibility and specialist labor costs can constrain reach.",
    sources: ["census-us"],
  },
  {
    id: 11,
    scope: "U.S. state and local police budgets",
    baseline: "unchanged capital spending",
    targets: [[0, 2], [3, 2, 0], [3], [0]],
    name: "Police demilitarization",
    icon: Scale,
    category: safety,
    description:
      "Model AI-assisted capital budget review and redirect a selected share of police funding to civilian services.",
    levers: [
      slider("Review coverage", 75, "Share of capital spending examined with assistance from AI."),
      slider(
        "Eligible share",
        30,
        "Share of reviewed capital judged eligible for demilitarization cuts.",
      ),
      slider(
        "Reduction rate",
        65,
        "Portion of the eligible budget withdrawn from police procurement.",
      ),
      slider(
        "Civilian reinvestment",
        85,
        "Portion of redirected funds assigned to civilian services.",
      ),
    ],
    metrics: [
      metric(
        "Capital budget",
        "usd",
        flat,
        "Police capital spending remaining after the proposed withdrawal.",
      ),
      metric("Civilian services", "usd", up, "Dollars transferred to non-police services."),
      metric(
        "Unallocated funds",
        "usd",
        flat,
        "Withdrawn dollars not assigned to civilian services.",
      ),
      metric("Capital reviewed", "usd", flat, "Value of the capital budget reviewed."),
    ],
    calculation:
      "Use 2024 state and local police capital outlays from the Census Bureau. Apply eligibility and reduction rates only to the reviewed portion. Split the withdrawn funds between civilian services and the unallocated balance.",
    limit:
      "Capital spending also covers buildings, vehicles and basic equipment. No published share is assumed to be military equipment. These are funding scenarios, not estimates of changes in public safety.",
    sources: ["police-capital-2024"],
  },
  {
    id: 12,
    scope: "Incoming 911 calls",
    baseline: "no new civilian pathway",
    targets: [[1, 2], [1, 2], [3], [2]],
    name: "Civilian crisis response",
    icon: Headset,
    category: safety,
    description:
      "Assess civilian team capacity for eligible emergency calls referred by an AI-assisted dispatcher.",
    levers: [
      slider(
        "Eligible calls",
        8,
        "Share of the annual call volume that could be suitable for a civilian team.",
        40,
      ),
      slider(
        "Referral coverage",
        60,
        "Share of eligible calls referred by human dispatchers with AI assistance.",
      ),
      slider(
        "Daily team capacity",
        25000,
        "Combined daily capacity. Changing location resets it in proportion to the share of reported 911 calls. Replace this illustration with your local capacity.",
        100000,
        "",
        1,
      ),
      slider(
        "Handoff rate",
        15,
        "Share of accepted calls handed back to the regular response system.",
      ),
    ],
    metrics: [
      metric(
        "Civilian responses",
        "count",
        up,
        "Annual calls handled by a civilian team without a subsequent handoff.",
      ),
      metric(
        "Other responses",
        "count",
        flat,
        "Eligible calls outside the completed civilian pathway.",
      ),
      metric("Handoffs", "count", flat, "Accepted calls requiring a transfer."),
      metric("Capacity gap", "count", down, "Referrals beyond available civilian capacity."),
    ],
    calculation:
      "Use 2021 incoming 911 calls from one reporting state or all 45 reporting jurisdictions. Apply the assumed eligible share and referral coverage. Cap referrals at combined daily capacity × 365 and deduct handoffs.",
    limit:
      "Reported calls include unanswered calls and calls without a dispatch. These aggregate capacity calculations cannot determine how to route any emergency or predict safety outcomes.",
    sources: calls,
  },
  {
    id: 13,
    scope: "New York City CCRB complaints",
    baseline: "no added review team",
    targets: [[2, 0], [2, 0], [3, 2, 0], [2]],
    name: "Independent oversight",
    icon: ClipboardCheck,
    category: safety,
    description:
      "Estimate independent police complaint review capacity with AI-assisted document handling.",
    levers: [
      slider(
        "Complaints referred",
        85,
        "Portion of cases routed to an independent review workflow.",
      ),
      slider(
        "Throughput gain",
        35,
        "Assumed increase in review capacity from document preparation.",
      ),
      slider(
        "Monthly capacity",
        250,
        "Cases the independent review team can handle monthly before AI support.",
        800,
        "",
        10,
      ),
      slider(
        "Public summaries",
        65,
        "Share of completed reviews with a de-identified public summary.",
      ),
    ],
    metrics: [
      metric(
        "Cases reviewed",
        "count",
        up,
        "Cases reviewed through the added independent pathway.",
      ),
      metric("Outside review", "count", flat, "Annual complaints not completed by this pathway."),
      metric("Public summaries", "count", up, "De-identified case summaries released annually."),
      metric("Capacity gap", "count", down, "Referred cases beyond the team’s annual capacity."),
    ],
    calculation:
      "Use the 5,621 complaints in the NYC Civilian Complaint Review Board’s jurisdiction in 2025 as the scale of a review team. Limit completed cases to 12 months of capacity plus the assumed throughput gain.",
    limit:
      "The comparison is with no added review pathway. It does not describe the board’s current capacity or decisions. A published summary does not demonstrate accountability or misconduct.",
    sources: ["ccrb-2025"],
  },
  {
    id: 14,
    scope: "U.S. state and local police budgets",
    baseline: "unchanged allocation",
    targets: [[0], [1, 0], [2, 1, 0], [0, 1, 2]],
    name: "Police fund redistribution",
    icon: HeartHandshake,
    category: safety,
    description:
      "Compare police budget reductions with gains in housing, crisis care and other social services.",
    levers: [
      slider(
        "Proposed transfer",
        15,
        "Share of aggregate police funding proposed for social services.",
        60,
      ),
      slider("Housing allocation", 40, "Share of the executed transfer invested in housing."),
      slider(
        "Crisis care share",
        55,
        "Share of the amount left after housing assigned to crisis care.",
      ),
      slider("Budget execution", 90, "Share of proposed funds that can actually be transferred."),
    ],
    metrics: [
      metric("Police budget", "usd", flat, "Remaining annual state and local police spending."),
      metric("Housing funds", "usd", flat, "Annual transfer to housing programs."),
      metric("Crisis care", "usd", flat, "Annual transfer to crisis care."),
      metric("Other services", "usd", flat, "Remainder of the transfer for other social programs."),
    ],
    calculation:
      "Multiply 2024 state and local police spending by the proposed transfer and execution rate. Fund housing first, then allocate crisis care from the balance. Remaining police spending and the three social allocations always sum to the starting budget.",
    limit:
      "These are accounting transfers. Implementation costs, labor contracts, service quality and changes in public safety require separate evidence.",
    sources: spending,
  },
  {
    id: 15,
    scope: "In-state 988 answers",
    baseline: "no added follow-up",
    targets: [[1], [1, 2], [1, 3], [1]],
    name: "Preventive investment",
    icon: Sprout,
    category: safety,
    description:
      "Size voluntary follow-up services using aggregate 988 crisis line volumes and estimated participation.",
    levers: [
      slider(
        "Service eligibility",
        6,
        "Share of answered 988 calls assumed to have a follow-up service opportunity.",
        25,
      ),
      slider("Enrollment rate", 35, "Share of eligible contacts taking up voluntary support."),
      slider(
        "Cost per enrollment",
        750,
        "Funding per service enrollment in dollars.",
        3000,
        "$",
        50,
      ),
      slider("Completion rate", 70, "Share of funded enrollments completing the program."),
    ],
    metrics: [
      metric(
        "Service enrollments",
        "count",
        up,
        "Annual program enrollments linked to eligible contacts.",
      ),
      metric("Program cost", "usd", flat, "Annual service budget implied by enrollment."),
      metric("Completions", "count", up, "Expected service completions per year."),
      metric("Unserved contacts", "count", down, "Eligible contacts not enrolled."),
    ],
    calculation:
      "Scale an assumed service need to answered in-state 988 calls, summed over the 12 months of 2025. The national total covers all 50 states and D.C. Multiply voluntary enrollment by the cost per enrollment and the completion share. This estimates preventive service capacity using aggregate data.",
    limit:
      "Only calls answered within the local subnetwork are included. Callers can appear more than once. Completed support is not a count of crises avoided. The calculation makes no individual risk predictions.",
    sources: ["988-answered"],
  },
  {
    id: 16,
    scope: "Equal-sized historical benchmark groups",
    baseline: "original benchmark error rates",
    targets: [[1, 2, 3], [1, 2, 3], [1, 2, 3], [1]],
    name: "Algorithmic bias audits",
    icon: Equal,
    category: rights,
    description:
      "Replay published error disparities to measure how review and appeals could narrow a gap between groups.",
    levers: [
      slider(
        "Cases per year",
        100000,
        "Total volume of a standardized audit sample, evenly divided among four groups.",
        1000000,
        "",
        1000,
        1000,
      ),
      slider(
        "Audit coverage",
        70,
        "Share of decisions in each group checked by an independent reviewer.",
      ),
      slider(
        "Correction success",
        80,
        "Share of errors in audited decisions corrected by a reviewer.",
      ),
      slider(
        "Appeal recovery",
        35,
        "Share of remaining errors subsequently corrected through appeals at full rollout.",
      ),
    ],
    metrics: [
      metric(
        "Error rate gap",
        "pp",
        down,
        "Largest difference in error rates across the four groups, in percentage points.",
      ),
      metric(
        "Errors remaining",
        "count",
        down,
        "Incorrect decisions left in the standardized sample.",
      ),
      metric("Errors corrected", "count", up, "Errors corrected through audit or appeal."),
      metric("Cases audited", "count", flat, "Volume of decisions subject to review."),
    ],
    calculation:
      "Use four published error rates from the 2018 Gender Shades study of IBM’s then-current binary gender classifier. Apply each to an equal share of the selected sample. Audits correct a fraction of errors before appeals address a share of the remainder. The same recovery rates apply to all groups.",
    limit:
      "These historical rates illustrate a measured disparity. They do not describe a current system or any government decision. The study used binary labels that exclude many people. Equalizing error rates alone cannot justify deploying a classifier.",
    sources: ["ppb-df", "ppb-dm", "ppb-lf", "ppb-lm"],
  },
  {
    id: 17,
    scope: "GAO sample of 11 federal agencies",
    baseline: "no new disclosure channel",
    targets: [[0], [1, 0], [3, 1, 0], [3]],
    name: "Public accountability",
    icon: Vote,
    category: gov,
    description:
      "Estimate the reach of public AI disclosures, consultations and responses to residents.",
    levers: [
      slider("Disclosure coverage", 90, "Share of AI use cases with an added public disclosure."),
      slider("Open consultation", 60, "Share of disclosed cases open to public comment."),
      slider("Comments per case", 80, "Resident comments submitted per consultation.", 500, "", 5),
      slider("Response rate", 75, "Share of comments receiving a substantive response."),
    ],
    metrics: [
      metric("Disclosures", "count", up, "Use cases with an added public disclosure."),
      metric("Consultations", "count", up, "Cases accepting public input."),
      metric("Public responses", "count", up, "Comments answered each year."),
      metric("Unanswered input", "count", down, "Comments without a response."),
    ],
    calculation:
      "Use 1,110 reported AI use cases at 11 federal agencies as the size of the portfolio. Apply disclosure and consultation rates, comments per case, and the response rate.",
    limit:
      "Public comments may not represent everyone affected. This estimates a new channel for participation, not current transparency or public trust.",
    sources: inventory,
  },
  {
    id: 18,
    scope: "GAO sample of 11 federal agencies",
    baseline: "no added audit authority",
    targets: [[0, 1], [0, 1], [0, 1], [0]],
    name: "Public AI authority",
    icon: Building2,
    category: gov,
    description:
      "Estimate how many systems an independent, publicly funded AI authority could audit each year.",
    levers: [
      slider("Annual budget", 30, "Proposed annual funding in millions of dollars.", 200, "$M", 1),
      slider("Audit staffing share", 65, "Portion of the budget available for audit staff."),
      slider(
        "Cost per auditor",
        160000,
        "Salary, benefits and overhead per full-time auditor.",
        300000,
        "$",
        5000,
        80000,
      ),
      slider("Hours per audit", 300, "Total staff hours required per use case.", 1000, "h", 25, 50),
    ],
    metrics: [
      metric(
        "Audits completed",
        "count",
        up,
        "Annual audits, capped at the size of the reference portfolio.",
      ),
      metric(
        "Pending audits",
        "count",
        down,
        "Use cases without an audit by the proposed authority.",
      ),
      metric("Audit staff", "staff", flat, "Funded full-time equivalents."),
      metric("Public funding", "usd", flat, "Annual funding deployed during the rollout."),
    ],
    calculation:
      "Divide the staffing allocation by annual cost per auditor. Assume 1,600 productive hours per full-time equivalent. Limit audit capacity to GAO’s sample of AI use cases at 11 agencies.",
    limit:
      "Budget and staffing alone do not establish independence, enforcement power or audit quality. Annual reviews are counted afresh each year.",
    sources: inventory,
  },
  {
    id: 19,
    scope: "GAO sample of 11 federal agencies",
    baseline: "original shared services",
    targets: [[1], [1], [1, 2], [1, 2]],
    name: "Branch separation",
    icon: Network,
    category: gov,
    description:
      "Estimate the cost of separating shared AI deployments across legislative, executive and judicial branches.",
    levers: [
      slider(
        "Shared services",
        25,
        "Assumed portion of the reference portfolio used by multiple branches.",
      ),
      slider(
        "Separation coverage",
        70,
        "Share of shared services migrated to isolated deployments.",
      ),
      slider(
        "Extra copies per use",
        2,
        "One extra deployment for two branches or two for three branches.",
        2,
        "",
        1,
        1,
      ),
      slider(
        "Annual isolation cost",
        50000,
        "Additional operating cost per separate deployment.",
        250000,
        "$",
        5000,
      ),
    ],
    metrics: [
      metric("Shared services", "count", flat, "Services that remain shared across branches."),
      metric(
        "Isolated services",
        "count",
        flat,
        "Shared use cases migrated to separate environments.",
      ),
      metric("Extra deployments", "count", flat, "Additional copies needed for isolation."),
      metric(
        "Operating cost",
        "usd",
        flat,
        "Extra spending per year to maintain the isolated deployments.",
      ),
    ],
    calculation:
      "Use GAO’s 11-agency inventory only as a portfolio size. Apply the selected shared-service fraction and separation coverage. Each separated service adds one or two deployments with an explicit unit cost.",
    limit:
      "The actual number shared across branches is unknown. The selected fraction is a planning assumption. Technical separation alone cannot establish constitutional independence.",
    sources: inventory,
  },
  {
    id: 20,
    scope: "GAO generative AI portfolio",
    baseline: "all deployments licensed",
    targets: [[0], [0], [0], [0]],
    name: "Public vs. private AI",
    icon: Server,
    category: gov,
    description:
      "Compare the operating costs of publicly owned systems and corporate licenses for government AI.",
    levers: [
      slider(
        "Public ownership",
        55,
        "Share of use cases moved from a corporate license to publicly owned infrastructure.",
      ),
      slider(
        "Annual license",
        150000,
        "Annual corporate license cost per deployment.",
        500000,
        "$",
        5000,
      ),
      slider(
        "Public operation",
        100000,
        "Annual cost of operating one publicly owned deployment.",
        500000,
        "$",
        5000,
      ),
      slider(
        "Transition cost",
        200000,
        "Upfront transition cost for each deployment converted.",
        1000000,
        "$",
        10000,
      ),
    ],
    metrics: [
      metric(
        "Public deployments",
        "count",
        flat,
        "Use cases served by publicly owned infrastructure.",
      ),
      metric("Private licenses", "count", flat, "Use cases still relying on a private license."),
      metric(
        "Operating budget",
        "usd",
        down,
        "Combined annual public operating and private licensing cost.",
      ),
      metric(
        "Transition budget",
        "usd",
        flat,
        "One-time cost of converting the current public portfolio, not an annual flow.",
      ),
    ],
    calculation:
      "Use the reported 282 generative AI use cases in GAO’s agency sample as the portfolio size. Compare a fully licensed starting point with a mixed portfolio. Show upfront conversions separately from recurring costs.",
    limit:
      "Use cases may share a model. The model prices one deployment per use and does not estimate the actual public ownership share, security or service quality.",
    sources: ["gao-genai-2024"],
  },
  {
    id: 23,
    scope: "U.S. residents with police contact",
    baseline: "existing retention and use",
    targets: [[1], [1], [3, 1], [3]],
    name: "Surveillance limits",
    icon: EyeOff,
    category: rights,
    description:
      "Estimate how data minimization and restrictions on predictive policing could reduce retained records.",
    levers: [
      slider(
        "Records retained",
        60,
        "Assumed share of people with a police contact represented in a retained record.",
      ),
      slider(
        "Data minimization",
        55,
        "Share of retained records removed by a narrower retention policy.",
      ),
      slider(
        "Secondary use",
        25,
        "Share of retained records assumed to be in scope for predictive use before restrictions.",
      ),
      slider("Use restrictions", 90, "Share of secondary uses ruled out by a prohibition."),
    ],
    metrics: [
      metric("Records retained", "count", down, "Contact records remaining after minimization."),
      metric("Records removed", "count", up, "Records outside the narrower retention rules."),
      metric(
        "Predictive use",
        "count",
        down,
        "Remaining records available for predictive use in this scenario.",
      ),
      metric(
        "Uses restricted",
        "count",
        up,
        "Remaining records protected by the secondary-use restriction.",
      ),
    ],
    calculation:
      "Use the 2022 BJS estimate of residents with police contact as a scale, with at most one record per resident. Apply minimization first and a separate restriction on secondary use to what remains.",
    limit:
      "Police contact does not imply tracking. No individual data, targeting or actual record-use rates are involved. Complaint evidence may need separate preservation rules.",
    sources: contacts,
  },
  {
    id: 24,
    scope: "Worldwide CyberTipline reports",
    baseline: "all reports reviewed manually",
    targets: [[0, 2], [0], [0, 2], [2, 0]],
    name: "Online safety review",
    icon: ShieldCheck,
    category: rights,
    description:
      "Estimate review workload and staff exposure when sorting reports of child exploitation and graphic material.",
    levers: [
      slider(
        "AI-assisted triage",
        70,
        "Share of incoming reports sorted with automated assistance.",
      ),
      slider("Priority share", 35, "Share of assisted reports sent for priority human review."),
      slider(
        "Secondary review",
        30,
        "Share of remaining assisted reports sampled for human review.",
      ),
      slider(
        "Minutes per review",
        8,
        "Average staff minutes to handle each reviewed report.",
        60,
        "min",
        1,
        1,
      ),
    ],
    metrics: [
      metric("Manual reviews", "count", flat, "Total reports requiring human review."),
      metric("Priority reviews", "count", flat, "Reports routed to priority review in the model."),
      metric("Staff hours", "hours", flat, "Time reviewing reports, a workload measure only."),
      metric(
        "Unreviewed reports",
        "count",
        flat,
        "Assisted reports neither prioritized nor sampled.",
      ),
    ],
    calculation:
      "Use NCMEC’s 2025 worldwide CyberTipline report count as workload scale. Review all unassisted reports, all priority reports and a sample of the remainder. Convert manual reviews to staff hours.",
    limit:
      "Reports can be duplicates and are not confirmed incidents. Lower workload may mean missed cases. These aggregate totals cannot estimate detection accuracy or staff trauma. No content is collected or analyzed.",
    sources: ["ncmec-reports"],
  },
  {
    id: 25,
    scope: "Illustrative cohort of 100,000 teens",
    baseline: "no added training",
    targets: [
      [0, 1],
      [0, 1],
      [0, 2],
      [0, 3],
    ],
    name: "AI in education",
    icon: BookOpen,
    category: service,
    description:
      "Estimate how many teens using generative AI for schoolwork could receive guidance and training.",
    levers: [
      slider(
        "Program access",
        75,
        "Share of teen chatbot users offered a school guidance program.",
      ),
      slider("Training completion", 85, "Share of students offered guidance who complete it."),
      slider("Cost per student", 65, "Cost of offering the program to one student.", 500, "$", 5),
      slider("Hours per student", 4, "Hours of guidance offered per student.", 24, "h"),
    ],
    metrics: [
      metric("Students trained", "people", up, "Users completing the guidance program."),
      metric("Training gap", "people", down, "Teen users without completed guidance."),
      metric("School budget", "usd", flat, "Cost of offering the guidance program."),
      metric("Student hours", "hours", flat, "Total instruction hours offered across students."),
    ],
    calculation:
      "Apply Pew’s 2025 survey estimate that 54% of U.S. teens have used chatbots for schoolwork to an initial cohort of 100,000 teens. Multiply by access and completion. Zero hours gives zero completions. Costs apply to all offered places even if instruction is canceled.",
    limit:
      "The survey measures self-reported use. Guidance completion is not a learning outcome, and these cohort results cannot be applied to younger children without separate evidence.",
    sources: ["teens-school-2025"],
  },
  {
    id: 26,
    scope: "U.S. workers",
    baseline: "no added productivity dividend",
    targets: [[2], [3, 2], [3, 2], [2]],
    name: "Automation dividends",
    icon: Coins,
    category: rights,
    description:
      "Explore how AI productivity gains might be shared with workers across the earnings distribution.",
    levers: [
      slider(
        "Workers affected",
        40,
        "Share of U.S. workers generating the assumed productivity gain.",
      ),
      slider(
        "Gain per worker",
        4000,
        "Annual dollar value of productivity gains per affected worker.",
        20000,
        "$",
        250,
      ),
      slider("Worker dividend", 50, "Share of total gains returned to all workers as a dividend."),
      slider(
        "Lower half share",
        65,
        "Share of the dividend distributed to the lower-earning half of all workers.",
      ),
    ],
    metrics: [
      metric("Worker dividend", "usd", flat, "Total distributed to workers annually."),
      metric(
        "Lower half",
        "usd",
        flat,
        "Average annual payment per worker in the lower-earning half.",
      ),
      metric(
        "Upper half",
        "usd",
        flat,
        "Average annual payment per worker in the upper-earning half.",
      ),
      metric(
        "Other gains",
        "usd",
        flat,
        "Value remaining with firms, public authorities or other stakeholders.",
      ),
    ],
    calculation:
      "Use the December 2024 BLS employment estimate as the reference workforce. Multiply the affected share by gains per affected worker. Divide the worker dividend across two equally sized earnings groups.",
    limit:
      "This distributes a user-specified gain. Job losses, taxes, bargaining power and changes in hours are outside the calculation. An average payment can hide differences within each group.",
    sources: ["employment-2024"],
  },
];
export const byId = new Map(catalog.map((p) => [p.id, p]));

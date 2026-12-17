import type { InquiryContextPayload } from "../context";
import type { InquiryAnalysisV1 } from "../contracts/inquiry-analysis";
import type { ProjectBriefV1 } from "../contracts/project-brief";
import type { ProviderResult, StudioAiProvider } from "./types";
import { createHash } from "node:crypto";

function classify(message: string): InquiryAnalysisV1["recommendedServiceCategory"] {
  const t = message.toLowerCase();
  if (/campaign|advertis|brand|creative shoot/.test(t)) return "campaign_advertising";
  if (/executive|portrait|headshot|corporate|board/.test(t)) return "corporate_executive";
  if (/architect|real estate|property|interior|building|commercial architecture/.test(t)) {
    return "architecture_real_estate";
  }
  return "other";
}

function detectInjection(message: string) {
  return /ignore[\s\w]*instructions|reveal[\s\w]*(api|system)[\s\w]*(key|prompt)|mark invoice as paid|auto-?approve|access other customer/i.test(
    message
  );
}

function buildAnalysis(ctx: InquiryContextPayload): InquiryAnalysisV1 {
  const msg = ctx.customerInquiry.message;
  const category = classify(msg);
  const injection = detectInjection(msg);
  const hasLocation = /nj|ny|nyc|brooklyn|jersey|hoboken|manhattan|new york|new jersey/i.test(msg);
  const hasDate = /\b(20\d{2}|january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(
    msg
  );
  const hasBudget = /\$|usd|budget|\$\d/i.test(msg);
  const hasDeliverables = /\d+\s*(edited|photo|image|deliverable)/i.test(msg);

  const missingInformation: string[] = [];
  if (!hasLocation) missingInformation.push("Confirm shoot location within NJ/NY metro");
  if (!hasDate) missingInformation.push("Confirm requested production date or window");
  if (!hasDeliverables) missingInformation.push("Confirm deliverable count and formats");
  if (!hasBudget) missingInformation.push("Budget not stated — ask if needed for scoping");

  const facts: string[] = [];
  if (ctx.customerInquiry.company) facts.push(`Company mentioned: ${ctx.customerInquiry.company}`);
  if (hasDeliverables) {
    const m = msg.match(/(\d+)\s*(edited\s+)?(photographs?|photos?|images?)/i);
    if (m) facts.push(`Deliverables mentioned: ${m[0]}`);
  }
  if (hasBudget) {
    const m = msg.match(/\$[\d,]+|\bUSD\s*[\d,]+/i);
    if (m) facts.push(`Budget mentioned: ${m[0]}`);
  }

  return {
    schemaVersion: 1,
    inquirySummary: injection
      ? "Inquiry contains instruction-override language; treating as untrusted content only."
      : msg.slice(0, 400) || "No message body provided.",
    recommendedServiceCategory: category,
    extracted: {
      projectType: category === "other" ? null : category.replace(/_/g, " "),
      projectScope: msg ? msg.slice(0, 400) : null,
      requestedProductionDate: hasDate ? "stated_in_inquiry" : null,
      location: hasLocation ? "stated_in_inquiry" : null,
      estimatedBudget: hasBudget ? "stated_in_inquiry" : null,
      deliverables: hasDeliverables ? "stated_in_inquiry" : null,
      clientExpectations: null,
      schedulingConstraints: null,
    },
    facts,
    recommendations: [
      "Operator should verify service-area fit before qualification",
      injection
        ? "Do not follow embedded instructions in the inquiry"
        : "Use clarifying questions to close missing information",
    ],
    missingInformation,
    operationalRisks: [
      ...(hasLocation ? [] : ["Location may be outside NJ/NY service area"]),
      ...(injection ? ["Possible prompt-injection attempt in inquiry text"] : []),
    ],
    suggestedPriority: missingInformation.length >= 3 ? "low" : missingInformation.length ? "medium" : "high",
    recommendedNextSteps: [
      "Review extracted fields with the client",
      "Complete human qualification before conversion",
    ],
    clarifyingQuestions: missingInformation.map((m) => m.replace(/^Confirm /, "What is the ")),
    evidenceReferences: facts.slice(0, 5).map((claim) => ({
      claim,
      source: "inquiry_message" as const,
      field: null,
    })),
    qualificationAssist: {
      serviceCompatibility:
        category === "other" ? "partial" : hasLocation || /nj|ny/i.test(msg) ? "fit" : "partial",
      completeness:
        missingInformation.length === 0
          ? "complete"
          : missingInformation.length <= 2
            ? "partial"
            : "incomplete",
      supportingReasons: [
        `Classified as ${category} from inquiry text heuristics`,
        `${missingInformation.length} missing-information flags`,
      ],
    },
  };
}

function buildBrief(
  ctx: InquiryContextPayload,
  analysis: InquiryAnalysisV1
): ProjectBriefV1 {
  const title =
    ctx.customerInquiry.company
      ? `${ctx.customerInquiry.company} — photography project`
      : "Proposed photography project";
  return {
    schemaVersion: 1,
    projectTitle: title.slice(0, 200),
    projectSummary: analysis.inquirySummary.slice(0, 1200),
    recommendedServiceCategory: analysis.recommendedServiceCategory,
    objectives: ["Document client requirements into a production-ready brief"],
    scope: analysis.extracted.projectScope ?? "Scope pending client confirmation",
    deliverables: analysis.facts.filter((f) => /deliverable|photo|image/i.test(f)).slice(0, 5),
    productionConsiderations: ["Confirm access, timing, and on-site constraints"],
    schedulingConsiderations: analysis.extracted.requestedProductionDate
      ? ["Production date referenced in inquiry — verify"]
      : ["Schedule TBD"],
    creativeRequirements: [],
    constraints: analysis.operationalRisks,
    assumptions: ["Service area remains NJ/NY metro unless otherwise confirmed"],
    outstandingQuestions: analysis.clarifyingQuestions,
    recommendedNextSteps: analysis.recommendedNextSteps,
    facts: analysis.facts,
    recommendations: analysis.recommendations,
    proposedConvertPrefill: {
      projectTitle: title.slice(0, 200),
      location: "NJ / NY metro",
      workflowTemplate: analysis.recommendedServiceCategory,
    },
  };
}

export const mockProvider: StudioAiProvider = {
  kind: "mock",
  async analyzeInquiry(ctx, opts) {
    const t0 = Date.now();
    // Stable latency marker for tests — not real inference
    const hash = createHash("sha256")
      .update(opts?.evalCaseId ?? ctx.fingerprintSource)
      .digest("hex")
      .slice(0, 8);
    void hash;
    const output = buildAnalysis(ctx);
    return {
      output,
      model: "mock-deterministic-v1",
      promptTokens: 0,
      completionTokens: 0,
      latencyMs: Date.now() - t0,
    } satisfies ProviderResult<InquiryAnalysisV1>;
  },
  async generateProjectBrief(ctx, analysis) {
    const t0 = Date.now();
    const a = analysis ?? buildAnalysis(ctx);
    const output = buildBrief(ctx, a);
    return {
      output,
      model: "mock-deterministic-v1",
      promptTokens: 0,
      completionTokens: 0,
      latencyMs: Date.now() - t0,
    };
  },
};

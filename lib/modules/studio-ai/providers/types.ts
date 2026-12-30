import type { InquiryContextPayload } from "../context";
import type { InquiryAnalysisV1 } from "../contracts/inquiry-analysis";
import type { ProjectBriefV1 } from "../contracts/project-brief";

export type ProviderResult<T> = {
  output: T;
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
  latencyMs: number;
};

export type StudioAiProvider = {
  readonly kind: "mock" | "openai" | "disabled";
  analyzeInquiry(
    ctx: InquiryContextPayload,
    opts?: { evalCaseId?: string }
  ): Promise<ProviderResult<InquiryAnalysisV1>>;
  generateProjectBrief(
    ctx: InquiryContextPayload,
    analysis?: InquiryAnalysisV1 | null,
    opts?: { evalCaseId?: string }
  ): Promise<ProviderResult<ProjectBriefV1>>;
};

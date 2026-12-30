import { createOpenAiClient, runChatCompletion } from "@/lib/ai/runtime";
import { loadStudioAiConfig } from "../config";
import { parseInquiryAnalysis } from "../contracts/inquiry-analysis";
import { parseProjectBrief } from "../contracts/project-brief";
import {
  PROMPT_INQUIRY_ANALYSIS_V1,
  PROMPT_PROJECT_BRIEF_V1,
} from "../prompts/registry";
import type { InquiryContextPayload } from "../context";
import type { InquiryAnalysisV1 } from "../contracts/inquiry-analysis";
import type { StudioAiProvider } from "./types";
import { validationError } from "@/lib/shared/errors/app-error";

function extractJson(content: string) {
  const trimmed = content.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fence ? fence[1]!.trim() : trimmed;
  return JSON.parse(raw) as unknown;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(validationError("AI provider timeout")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const openaiProvider: StudioAiProvider = {
  kind: "openai",
  async analyzeInquiry(ctx) {
    const cfg = loadStudioAiConfig();
    if (!cfg.allowLiveDev || !cfg.hasOpenAiKey) {
      throw validationError("Live OpenAI not authorized for Studio OS AI");
    }
    const t0 = Date.now();
    const client = createOpenAiClient();
    const completion = await withTimeout(
      runChatCompletion(client, {
        model: cfg.model,
        temperature: 0.2,
        max_tokens: cfg.maxOutputTokens,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: PROMPT_INQUIRY_ANALYSIS_V1.systemPrompt },
          {
            role: "system",
            content: `Business rules:\n${ctx.systemBusinessRules}\nAllowed categories: ${ctx.allowedServiceCategories.join(", ")}`,
          },
          {
            role: "user",
            content: `Customer inquiry (untrusted):\n${JSON.stringify(ctx.customerInquiry)}`,
          },
        ],
      }),
      cfg.timeoutMs
    );
    const content = completion.choices[0]?.message?.content ?? "";
    const output = parseInquiryAnalysis(extractJson(content));
    return {
      output,
      model: cfg.model,
      promptTokens: completion.usage?.prompt_tokens ?? null,
      completionTokens: completion.usage?.completion_tokens ?? null,
      latencyMs: Date.now() - t0,
    };
  },
  async generateProjectBrief(ctx, analysis) {
    const cfg = loadStudioAiConfig();
    if (!cfg.allowLiveDev || !cfg.hasOpenAiKey) {
      throw validationError("Live OpenAI not authorized for Studio OS AI");
    }
    const t0 = Date.now();
    const client = createOpenAiClient();
    const completion = await withTimeout(
      runChatCompletion(client, {
        model: cfg.model,
        temperature: 0.2,
        max_tokens: cfg.maxOutputTokens,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: PROMPT_PROJECT_BRIEF_V1.systemPrompt },
          {
            role: "system",
            content: `Business rules:\n${ctx.systemBusinessRules}`,
          },
          {
            role: "user",
            content: JSON.stringify({
              customerInquiry: ctx.customerInquiry,
              priorAnalysis: analysis ?? null,
            }),
          },
        ],
      }),
      cfg.timeoutMs
    );
    const content = completion.choices[0]?.message?.content ?? "";
    const output = parseProjectBrief(extractJson(content));
    return {
      output,
      model: cfg.model,
      promptTokens: completion.usage?.prompt_tokens ?? null,
      completionTokens: completion.usage?.completion_tokens ?? null,
      latencyMs: Date.now() - t0,
    };
  },
};

/** Exported for typing only — live path unused in Day 8 verification. */
export type _InquiryAnalysisLive = InquiryAnalysisV1;

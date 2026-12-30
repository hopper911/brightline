import type { StudioAiProvider } from "./types";
import { validationError } from "@/lib/shared/errors/app-error";

export const disabledProvider: StudioAiProvider = {
  kind: "disabled",
  async analyzeInquiry() {
    throw validationError("Studio AI is disabled");
  },
  async generateProjectBrief() {
    throw validationError("Studio AI is disabled");
  },
};

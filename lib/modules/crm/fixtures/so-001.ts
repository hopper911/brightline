/** Synthetic SO-001 fixtures — never use real customer data. */
export const SO_001 = {
  clientName: "Example Architecture LLC",
  projectTitle: "Commercial architecture photography",
  serviceCategory: "architecture_real_estate" as const,
  projectValueUsd: "2500.00",
  deliverableCount: 25,
  lead: {
    name: "Jordan Example",
    email: "jordan@example-architecture.test",
    company: "Example Architecture LLC",
    message:
      "We need 25 edited commercial architecture photographs for a Tri-State property marketing package. Budget about $2500.",
    serviceCategory: "architecture_real_estate" as const,
    inquirySource: "so-001-synthetic",
    correlationId: "00000000-0000-4000-8000-000000000001",
  },
} as const;

export interface TutorialStep {
  target: string;
  title: string;
  content: string;
}

export interface TutorialConfig {
  screenId: string;
  steps: TutorialStep[];
}

export function buildEntityFormTutorial(entityType: "Customer" | "Vendor"): TutorialConfig {
  const label = entityType === "Customer" ? "customer" : "vendor";

  return {
    screenId: `add-${label}`,
    steps: [
      {
        target: '[data-tutorial="entity-profile-picture"]',
        title: "Profile picture",
        content: "Optional — shown on dashboards and cards.",
      },
      {
        target: '[data-tutorial="entity-name"]',
        title: `${entityType} name`,
        content: `Enter the ${label}'s full name or trading name.`,
      },
      {
        target: '[data-tutorial="entity-phone"]',
        title: "Phone number",
        content: "A direct contact number for this account.",
      },
      {
        target: '[data-tutorial="entity-email"]',
        title: "Email address",
        content: "Used for order confirmations and correspondence.",
      },
      {
        target: '[data-tutorial="entity-shipping-method"]',
        title: "Shipping method",
        content: "Pick from recent methods or type a new one.",
      },
      {
        target: '[data-tutorial="entity-billing-address"]',
        title: "Billing address",
        content: "This appears on invoices and statements.",
      },
      {
        target: '[data-tutorial="entity-shipping-address"]',
        title: "Shipping address",
        content: 'Tick "Same as Billing" if deliveries go to the same place.',
      },
      {
        target: '[data-tutorial="entity-payment-terms"]',
        title: "Payment terms",
        content: "Sets the default terms for future orders.",
      },
      {
        target: '[data-tutorial="entity-poc-section"]',
        title: "Points of contact",
        content: "Add the people you can reach at this account.",
      },
      {
        target: '[data-tutorial="entity-documents-section"]',
        title: "Documents",
        content: "Attach contracts or supporting files here.",
      },
      {
        target: '[data-tutorial="entity-save-button"]',
        title: "Save",
        content: `Once you're done, save to create the ${label} record.`,
      },
    ],
  };
}

export function getStep(config: TutorialConfig, stepId: string): TutorialStep | undefined {
  return config.steps.find((s) => s.target === `[data-tutorial="${stepId}"]`);
}

export function getFieldHelpText(config: TutorialConfig, stepId: string): string | undefined {
  return getStep(config, stepId)?.content;
}

/** Build a lookup map from data-tutorial id → help content for wiring every field. */
export function buildHelpMap(config: TutorialConfig): Record<string, string> {
  const map: Record<string, string> = {};
  for (const step of config.steps) {
    const match = step.target.match(/data-tutorial="([^"]+)"/);
    if (match?.[1]) map[match[1]] = step.content;
  }
  return map;
}

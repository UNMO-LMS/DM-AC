describe("isCustomerFeedbackDisabled", () => {
  const env = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...env };
    delete process.env.ENABLE_CUSTOMER_FEEDBACK_EMAIL;
    delete process.env.DISABLE_CUSTOMER_FEEDBACK_EMAIL;
    delete process.env.DISABLE_CUSTOMER_FEEDBACK_UNTIL;
  });

  afterAll(() => {
    process.env = env;
  });

  it("defaults to disabled (no customer feedback emails)", () => {
    const { isCustomerFeedbackDisabled } = require("../utils/customerFeedbackKillSwitch");
    expect(isCustomerFeedbackDisabled()).toBe(true);
  });

  it("enables when ENABLE_CUSTOMER_FEEDBACK_EMAIL=true", () => {
    process.env.ENABLE_CUSTOMER_FEEDBACK_EMAIL = "true";
    const { isCustomerFeedbackDisabled } = require("../utils/customerFeedbackKillSwitch");
    expect(isCustomerFeedbackDisabled()).toBe(false);
  });

  it("respects DISABLE_CUSTOMER_FEEDBACK_EMAIL=true over enable flag", () => {
    process.env.ENABLE_CUSTOMER_FEEDBACK_EMAIL = "true";
    process.env.DISABLE_CUSTOMER_FEEDBACK_EMAIL = "true";
    const { isCustomerFeedbackDisabled } = require("../utils/customerFeedbackKillSwitch");
    expect(isCustomerFeedbackDisabled()).toBe(true);
  });
});

import { describe, expect, it, afterEach } from "@jest/globals";
import {
  clearRememberedPublicOrigin,
  feedbackFormUrl,
  rememberPublicOrigin,
  resolveFeedbackFormBaseUrl,
} from "../utils/urlHelper";

function mockReq(host: string, proto = "https") {
  return {
    get(name: string) {
      if (name === "host" || name === "x-forwarded-host") return host;
      if (name === "x-forwarded-proto") return proto;
      return undefined;
    },
    protocol: proto,
  } as any;
}

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  clearRememberedPublicOrigin();
});

describe("feedback form URL stays on the sending server", () => {
  it("points a local send at localhost even when APP_URL is strategic", () => {
    delete process.env.NODE_ENV;
    process.env.APP_URL = "https://strategic.ampracore.com";
    process.env.PUBLIC_APP_URL = "https://strategic.ampracore.com";
    process.env.PORT = "4000";

    expect(feedbackFormUrl(1)).toBe("http://localhost:4000/feedback/sales-order/1");
  });

  it("uses the local request host when the form is opened locally", () => {
    process.env.NODE_ENV = "development";
    process.env.APP_URL = "https://ampracore.com";

    expect(resolveFeedbackFormBaseUrl(mockReq("localhost:4000", "http"))).toBe(
      "http://localhost:4000"
    );
  });

  it("uses the strategic host when that server sends the email", () => {
    process.env.NODE_ENV = "production";
    process.env.APP_URL = "https://ampracore.com";

    expect(resolveFeedbackFormBaseUrl(mockReq("strategic.ampracore.com"))).toBe(
      "https://strategic.ampracore.com"
    );
  });

  it("uses the ampracore host when that server sends the email", () => {
    process.env.NODE_ENV = "production";
    process.env.APP_URL = "https://strategic.ampracore.com";

    expect(feedbackFormUrl(42, mockReq("ampracore.com"))).toBe(
      "https://ampracore.com/feedback/sales-order/42"
    );
  });

  it("remembers the host this production process actually served", () => {
    process.env.NODE_ENV = "production";
    delete process.env.APP_URL;
    delete process.env.FRONTEND_URL;
    delete process.env.PUBLIC_APP_URL;
    delete process.env.API_BASE_URL;

    rememberPublicOrigin(mockReq("strategic.ampracore.com"));

    expect(resolveFeedbackFormBaseUrl()).toBe("https://strategic.ampracore.com");
  });

  it("does not borrow another site when production has no URL yet", () => {
    process.env.NODE_ENV = "production";
    delete process.env.APP_URL;
    delete process.env.FRONTEND_URL;
    delete process.env.PUBLIC_APP_URL;
    delete process.env.API_BASE_URL;
    clearRememberedPublicOrigin();

    expect(resolveFeedbackFormBaseUrl()).toBeNull();
  });
});

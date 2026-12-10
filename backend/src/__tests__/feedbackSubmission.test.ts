import { describe, expect, it, jest } from "@jest/globals";
import { buildFeedbackMailBody, handleFeedbackSubmission } from "../utils/feedbackSubmission";

describe("feedback submission helpers", () => {
    it("builds a readable mail body without crashing when ratings are missing", () => {
        const result = buildFeedbackMailBody({
            orderId: 106,
            name: "Test User",
            email: "test@example.com",
            position: "Manager",
            company: "Acme",
            comments: "",
            ratings: { customerService: "3" },
        });

        expect(result).toContain("Order ID: 106");
        expect(result).toContain("customerService: Average");
        expect(result).toContain("Comments:\n(none)");
    });

    it("does not throw when the email sending step is skipped or fails", async () => {
        const result = await handleFeedbackSubmission(
            106,
            {
                name: "Test User",
                email: "test@example.com",
                comments: "Works",
                ratings: { customerService: "3" },
            },
            {
                saveSubmission: async () => { },
                sendMail: async () => {
                    throw new Error("SMTP unavailable");
                },
            }
        );

        expect(result.ok).toBe(true);
        expect(result.emailSent).toBe(false);
        expect(result.message).toContain("submitted successfully");
    });
});

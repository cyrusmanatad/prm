import { describe, it, expect } from "vitest";
import { z } from "zod";

// --- Zod 4 schema tests --------------------------------------------------

const leadSchema = z.object({
    name: z.string().min(1, "Name is required"),
    email: z.string().email("Invalid email"),
    value: z.number().int().positive("Value must be positive"),
});

type Lead = z.infer<typeof leadSchema>;

describe("leadSchema (Zod 4)", () => {
    it("validates a correct lead", () => {
        const result = leadSchema.safeParse({
            name: "Acme Corp",
            email: "contact@acme.com",
            value: 25000,
        } satisfies Lead);
        expect(result.success).toBe(true);
    });

    it("rejects an empty name", () => {
        const result = leadSchema.safeParse({
            name: "",
            email: "contact@acme.com",
            value: 25000,
        });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(result.error.issues[0].message).toBe("Name is required");
        }
    });

    it("rejects an invalid email", () => {
        const result = leadSchema.safeParse({
            name: "Acme",
            email: "not-an-email",
            value: 25000,
        });
        expect(result.success).toBe(false);
    });

    it("rejects a non-positive value", () => {
        const result = leadSchema.safeParse({
            name: "Acme",
            email: "contact@acme.com",
            value: -1,
        });
        expect(result.success).toBe(false);
    });
});

// --- Zod 4 new features ---------------------------------------------------

const taggedSchema = z.discriminatedUnion("type", [
    z.object({ type: z.literal("brand"), brandId: z.string() }),
    z.object({ type: z.literal("partner"), partnerId: z.string() }),
]);

describe("discriminatedUnion (Zod 4)", () => {
    it("matches the brand variant", () => {
        const result = taggedSchema.safeParse({ type: "brand", brandId: "b1" });
        expect(result.success).toBe(true);
    });

    it("rejects an unknown type", () => {
        const result = taggedSchema.safeParse({ type: "unknown" });
        expect(result.success).toBe(false);
    });
});

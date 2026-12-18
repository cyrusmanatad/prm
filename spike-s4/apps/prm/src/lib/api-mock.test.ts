/**
 * MSW 2.15 node server test.
 * Verifies that setupServer / http handler / HttpResponse work correctly with
 * Node 24's native fetch.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

interface LeadList {
    items: Array<{ id: string; name: string }>;
    total: number;
}

const server = setupServer(
    http.get("http://test.local/api/leads", () => {
        return HttpResponse.json<LeadList>({
            items: [
                { id: "1", name: "Acme Corp" },
                { id: "2", name: "Beta Inc" },
            ],
            total: 2,
        });
    }),

    http.get("http://test.local/api/leads/:id", ({ params }) => {
        const { id } = params as { id: string };
        return HttpResponse.json({ id, name: `Lead ${id}` });
    }),

    http.post("http://test.local/api/leads", async ({ request }) => {
        const body = (await request.json()) as { name: string };
        return HttpResponse.json({ id: "new", name: body.name }, { status: 201 });
    }),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("MSW 2.15 node server", () => {
    it("intercepts GET /api/leads", async () => {
        const res = await fetch("http://test.local/api/leads");
        expect(res.ok).toBe(true);
        const data = (await res.json()) as LeadList;
        expect(data.items).toHaveLength(2);
        expect(data.total).toBe(2);
    });

    it("intercepts GET /api/leads/:id with path param", async () => {
        const res = await fetch("http://test.local/api/leads/42");
        const data = (await res.json()) as { id: string; name: string };
        expect(data.id).toBe("42");
    });

    it("intercepts POST /api/leads", async () => {
        const res = await fetch("http://test.local/api/leads", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "New Lead" }),
        });
        expect(res.status).toBe(201);
        const data = (await res.json()) as { id: string; name: string };
        expect(data.name).toBe("New Lead");
    });

    it("throws on unhandled requests", async () => {
        await expect(
            fetch("http://test.local/api/unknown"),
        ).rejects.toThrow();
    });
});

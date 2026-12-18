/**
 * Spike S4 — dnd-kit core 6.x keyboard drag test.
 *
 * Proves that KeyboardSensor with a custom coordinateGetter enables
 * keyboard-driven drag-and-drop:
 *   1. Navigate to /board.
 *   2. Focus the draggable item.
 *   3. Press Space to activate drag (aria-pressed becomes true via dnd-kit).
 *   4. Press ArrowDown twice to skip Zone A and move the item over Zone B.
 *   5. Press Space to drop.
 *   6. Assert the drop-result message shows "zone-b".
 *
 * The Board component is in apps/prm/src/components/Board.tsx.
 * Zone B is positioned directly below Zone A (flex-col layout).
 * Layout: item → Zone A (h-40) → gap-8 → Zone B (h-40).
 *
 * Geometry (with 150 px per keypress):
 *   - 1 ArrowDown: item overlaps Zone A — skipped.
 *   - 2 ArrowDown (+300 px): item is below Zone A and over Zone B.
 */
import { test, expect } from "@playwright/test";

test.describe("dnd-kit core 6 — keyboard drag", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto("/board");
    });

    test("renders the board with draggable item and drop zones", async ({
        page,
    }) => {
        await expect(page.getByTestId("draggable-item")).toBeVisible();
        await expect(page.getByTestId("drop-zone-zone-a")).toBeVisible();
        await expect(page.getByTestId("drop-zone-zone-b")).toBeVisible();
        await expect(page.getByTestId("drop-result")).not.toBeVisible();
    });

    test("keyboard drag: pick up → move → drop into zone-b", async ({
        page,
    }) => {
        const item = page.getByTestId("draggable-item");

        // Focus the draggable item
        await item.focus();
        await expect(item).toBeFocused();

        // Press Space to activate drag
        await item.press("Space");

        // dnd-kit sets data-dragging="true" while dragging
        await expect(item).toHaveAttribute("data-dragging", "true");

        // Move down 2 × 150 px = 300 px.
        // 1 press lands in Zone A's vertical range; 2 presses clear Zone A
        // (h-40 = 160 px + gap-8 = 32 px) and reach Zone B below it.
        await item.press("ArrowDown");
        await item.press("ArrowDown");

        // Drop with Space
        await item.press("Space");

        // After drop, data-dragging is false again
        await expect(item).toHaveAttribute("data-dragging", "false");

        // The drop result should show zone-b
        const result = page.getByTestId("drop-result");
        await expect(result).toBeVisible();
        await expect(result).toContainText("zone-b");
    });

    test("keyboard drag: Escape cancels drag without dropping", async ({
        page,
    }) => {
        const item = page.getByTestId("draggable-item");
        await item.focus();
        await item.press("Space");
        await expect(item).toHaveAttribute("data-dragging", "true");

        // Cancel drag with Escape
        await item.press("Escape");
        await expect(item).toHaveAttribute("data-dragging", "false");
        await expect(page.getByTestId("drop-result")).not.toBeVisible();
    });
});

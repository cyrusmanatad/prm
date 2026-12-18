/**
 * Drag-and-drop Board using @dnd-kit/core 6.x.
 * Proves keyboard dragging works via KeyboardSensor with a custom coordinateGetter.
 *
 * Layout:
 *   - One draggable item starts in Zone A
 *   - Zone B is below Zone A
 *   - Keyboard: Space to pick up, ArrowDown to move, Space to drop
 *   - After a successful drop into Zone B, a result message appears
 */
import { useState } from "react";
import {
    DndContext,
    type DragEndEvent,
    KeyboardSensor,
    PointerSensor,
    useDraggable,
    useDroppable,
    useSensor,
    useSensors,
} from "@dnd-kit/core";

/** Minimal coordinates type (mirrors @dnd-kit/utilities Coordinates). */
interface Coordinates {
    x: number;
    y: number;
}

/** Move by 150 px per arrow key press — large enough to clear Zone A and reach Zone B. */
function keyboardCoordinateGetter(
    event: KeyboardEvent,
    { currentCoordinates }: { currentCoordinates: Coordinates },
): Coordinates | undefined {
    const delta = 150;
    switch (event.code) {
        case "ArrowRight":
            return { ...currentCoordinates, x: currentCoordinates.x + delta };
        case "ArrowLeft":
            return { ...currentCoordinates, x: currentCoordinates.x - delta };
        case "ArrowDown":
            return { ...currentCoordinates, y: currentCoordinates.y + delta };
        case "ArrowUp":
            return { ...currentCoordinates, y: currentCoordinates.y - delta };
        default:
            return undefined;
    }
}

function DraggableItem({ id }: { id: string }) {
    const { attributes, listeners, setNodeRef, transform, isDragging } =
        useDraggable({ id });

    const style: React.CSSProperties = transform
        ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
        : {};

    return (
        <div
            ref={setNodeRef}
            style={style}
            {...listeners}
            {...attributes}
            data-testid="draggable-item"
            data-dragging={isDragging ? "true" : "false"}
            className="inline-flex items-center justify-center rounded border-2 border-blue-500 bg-blue-100 px-4 py-2 font-semibold cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Drag me (Space to pick up, Arrow keys to move, Space to drop)"
        >
            Drag me
        </div>
    );
}

function DropZone({
    id,
    label,
    isActive,
}: {
    id: string;
    label: string;
    isActive: boolean;
}) {
    const { isOver, setNodeRef } = useDroppable({ id });

    return (
        <div
            ref={setNodeRef}
            data-testid={`drop-zone-${id}`}
            data-over={isOver ? "true" : "false"}
            data-active={isActive ? "true" : "false"}
            className={[
                "flex h-40 w-64 items-center justify-center rounded border-2 border-dashed transition-colors",
                isOver
                    ? "border-green-500 bg-green-50"
                    : "border-gray-300 bg-gray-50",
            ].join(" ")}
            aria-label={`Drop zone: ${label}`}
        >
            <span className="text-sm text-gray-500">
                {label}
                {isActive && " (item here)"}
            </span>
        </div>
    );
}

export function Board() {
    const [lastDroppedZone, setLastDroppedZone] = useState<string | null>(null);

    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
            coordinateGetter: keyboardCoordinateGetter,
        }),
    );

    function handleDragEnd(event: DragEndEvent) {
        if (event.over) {
            setLastDroppedZone(String(event.over.id));
        }
    }

    return (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <div className="space-y-6">
                <p className="text-sm text-gray-600">
                    Focus the item below, press{" "}
                    <kbd className="rounded border px-1">Space</kbd> to pick up,
                    use{" "}
                    <kbd className="rounded border px-1">↓</kbd> to move down,
                    press <kbd className="rounded border px-1">Space</kbd> again
                    to drop into Zone B.
                </p>

                {/* The draggable item starts above the drop zones */}
                <div className="mb-4">
                    <DraggableItem id="item-1" />
                </div>

                <div className="flex flex-col gap-8">
                    <DropZone
                        id="zone-a"
                        label="Zone A (above)"
                        isActive={lastDroppedZone === "zone-a"}
                    />
                    <DropZone
                        id="zone-b"
                        label="Zone B (below)"
                        isActive={lastDroppedZone === "zone-b"}
                    />
                </div>

                {lastDroppedZone && (
                    <p
                        data-testid="drop-result"
                        className="mt-4 font-semibold text-green-700"
                        role="status"
                    >
                        Dropped in: {lastDroppedZone}
                    </p>
                )}
            </div>
        </DndContext>
    );
}

import { Board } from "../components/Board";

export function BoardPage() {
    return (
        <div className="space-y-4">
            <h1 className="text-2xl font-bold">
                Board — dnd-kit Core 6.x Keyboard Drag Demo
            </h1>
            <Board />
        </div>
    );
}

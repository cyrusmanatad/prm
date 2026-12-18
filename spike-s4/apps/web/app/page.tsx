import { Button } from "@weavdash/ui/button";

export default function Home() {
    return (
        <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
            <h1 className="text-4xl font-bold tracking-tight">WeavDash</h1>
            <p className="max-w-lg text-center text-muted-foreground">
                Creator Brand Platform — Spike S4 static export. This page
                verifies the shared <code>@weavdash/ui</code> Button component
                compiles correctly in Next.js 16 with{" "}
                <code>transpilePackages</code>.
            </p>
            <div className="flex gap-4">
                <Button>Get Started</Button>
                <Button variant="outline">Learn More</Button>
            </div>
            <p className="text-xs text-gray-400">
                React 19.3.1 · Next.js 16.5.1 · TypeScript 6.0.3 · Tailwind
                4.3.3
            </p>
        </main>
    );
}

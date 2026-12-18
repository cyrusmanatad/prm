import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
    title: "WeavDash — Creator Brand Platform",
    description:
        "Find, pitch, onboard and retain brand partners. Spike S4 — dependency compatibility check.",
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en">
            <body className="min-h-screen bg-white text-gray-900 antialiased">
                {children}
            </body>
        </html>
    );
}

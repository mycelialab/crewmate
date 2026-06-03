import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import "./globals.css";
import { CrewmateShell } from "@/components/crewmate-shell";
import { isClerkActive } from "@/lib/env";

const fontVariables: CSSProperties = {
  "--font-space-grotesk": "'Space Grotesk', 'Inter', 'Segoe UI', system-ui, sans-serif",
  "--font-ibm-plex-mono": "'IBM Plex Mono', 'SFMono-Regular', 'Menlo', monospace",
} as CSSProperties;

export const metadata: Metadata = {
  title: "Crewmate",
  description: "Agent-native contacts and topics for focused AI collaboration.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const shell = <CrewmateShell>{children}</CrewmateShell>;

  return (
    <html
      lang="en"
      className="h-full antialiased"
      style={fontVariables}
    >
      <body className="min-h-full">
        {isClerkActive ? <ClerkProvider>{shell}</ClerkProvider> : shell}
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import "animate.css/animate.min.css";
import "./globals.css";
import { AppShell } from "@/components/layout/app-shell";
import { ChatWorkspaceProvider } from "@/components/chat-workspace-provider";
import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: "GitSteward-AI · 研发协作智能工作台",
  description: "GitHub PR / Issue / CI engineering collaboration & governance AI workbench"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="bg-background font-sans text-foreground antialiased">
        <ThemeProvider>
          <ChatWorkspaceProvider>
            <AppShell>{children}</AppShell>
          </ChatWorkspaceProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

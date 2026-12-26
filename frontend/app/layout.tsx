import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/layout/app-shell";

import { ThemeProvider } from "@/components/theme-provider";

export const metadata: Metadata = {
  title: "GitSteward-AI · 研发协作智能工作台",
  description: "GitHub PR / Issue / CI engineering collaboration & governance AI workbench"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `(function(){
          var theme;
          try {
            theme = localStorage.getItem('gitsteward-theme');
            document.documentElement.dataset.finish = localStorage.getItem('gitsteward-finish') || 'glass';
            document.documentElement.dataset.motion = localStorage.getItem('gitsteward-motion') || 'auto';
          } catch {}
          document.documentElement.classList.toggle('dark', theme === 'dark' ||
            (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches));
        })()` }} />
      </head>
      <body className="bg-background font-sans text-foreground antialiased">
        <ThemeProvider>
          <AppShell>{children}</AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}

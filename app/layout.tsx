import "./globals.css";
import type { Metadata } from "next";
import Shell from "@/components/Shell";
import { AppProvider } from "@/components/AppContext";

export const metadata: Metadata = { title: "SafeSewer Admin Dashboard", description: "SafeSewer manhole monitoring admin dashboard (demo)" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppProvider>
          <Shell>{children}</Shell>
        </AppProvider>
      </body>
    </html>
  );
}

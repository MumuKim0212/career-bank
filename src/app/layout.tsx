import type { Metadata } from "next";
import { DM_Mono, DM_Sans } from "next/font/google";
import { Suspense } from "react";
import "../../design/v2.css";
import "../../design/v2-existing.css";
import "../../design/v2-real-cover.css";
import "../../design/v2-home.css";
import "../../design/v2-claims.css";
import AccountMenu from "./account-menu";
import AppNavigation from "./app-navigation";

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });
const dmMono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-dm-mono" });

export const metadata: Metadata = {
  title: "career-db",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${dmSans.variable} ${dmMono.variable}`}>
      <body className="v2app">
        <Suspense fallback={null}>
          <AppNavigation
            account={
              <Suspense fallback={null}>
                <AccountMenu />
              </Suspense>
            }
          />
        </Suspense>
        {children}
      </body>
    </html>
  );
}

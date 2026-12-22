import type { Metadata } from "next";
import { Suspense } from "react";
import { version } from "../../package.json";
import "../../design/v2.css";
import "../../design/v2-existing.css";
import "../../design/v2-real-cover.css";
import "../../design/v2-home.css";
import "../../design/v2-claims.css";
import AccountMenu from "./account-menu";
import AppNavigation from "./app-navigation";

export const metadata: Metadata = {
  title: "career-db",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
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
        <footer className="v2version">이전 버전 v{version}</footer>
      </body>
    </html>
  );
}

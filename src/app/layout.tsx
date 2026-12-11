import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "career-db",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}

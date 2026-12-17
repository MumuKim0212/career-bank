"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  ["/experiences", "경험"],
  ["/import", "가져오기"],
  ["/claims", "수치 확인"],
  ["/cover-letters", "자소서"],
] as const;

export default function AppNavigation({ account }: { account: ReactNode }) {
  const pathname = usePathname();
  return (
    <header className="v2nav">
      <Link className="v2logo" href="/">
        career<span>·</span>db
      </Link>
      <nav aria-label="주요 메뉴">
        {items.map(([href, label]) => (
          <Link key={href} className={pathname.startsWith(href) ? "is-active" : ""} href={href}>
            {label}
          </Link>
        ))}
      </nav>
      {account}
    </header>
  );
}

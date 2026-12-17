import Link from "next/link";
import { connection } from "next/server";
import { auth, signOut } from "@/auth";

// Top-right account area: user name, my page, logout. Hidden when signed out.
export default async function AccountMenu() {
  await connection();
  const session = await auth();
  if (!session?.user) return null;
  return (
    <div className="v2account">
      <span className="v2account-name">{session.user.name ?? session.user.email}</span>
      <Link href="/account">마이페이지</Link>
      <form
        action={async () => {
          "use server";
          await signOut();
        }}
      >
        <button type="submit">로그아웃</button>
      </form>
    </div>
  );
}

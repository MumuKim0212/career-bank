import { useEffect } from "react";
import { Link, NavLink, Navigate, Outlet, ScrollRestoration, createBrowserRouter, useLocation } from "react-router";
import { version } from "../package.json";
import { LOGIN, type Me, api, useApi, useMe } from "./api";
import { AcceptPage } from "./pages/accept";
import { AccountPage } from "./pages/account";
import {
  AdminErrorsPage,
  AdminOverviewPage,
  AdminQualityPage,
  AdminSettingsPage,
  AdminUsagePage,
  AdminUserPage,
  AdminUsersPage,
  AdminVisitsPage,
} from "./pages/admin";
import { ClaimsPage } from "./pages/claims";
import { ConsentPage } from "./pages/consent";
import { CoverLetterPage } from "./pages/cover-letter";
import { CoverLettersPage } from "./pages/cover-letters";
import { ExperiencePage, NewExperiencePage } from "./pages/experience";
import { ExperiencesPage } from "./pages/experiences";
import { HomePage } from "./pages/home";
import { ImportPage } from "./pages/import";
import { ImportStatusPage } from "./pages/import-status";
import { PrivacyPage, TermsPage } from "./pages/legal";
import { MarkdownImportPage } from "./pages/markdown-import";
import { NewStoryPage, StoryPage } from "./pages/story";
import { Broken, Icon, Loaded, NotFound } from "./ui";

const MENU = [
  ["/experiences", "경험", "layers"],
  ["/import", "가져오기", "tray"],
  ["/claims", "수치 확인", "gauge"],
  ["/cover-letters", "자소서", "doc"],
] as const;
const OPEN_TO_ALL = ["/", "/privacy", "/terms"];

function Logo() {
  return (
    <Link className="logo" to="/">
      <svg viewBox="0 0 26 26" aria-hidden="true">
        <rect width="26" height="26" rx="7" />
        <path d="M7 8.5h12M7 13h4.5M12 16.5l2.6 2.6 5-5.8" />
      </svg>
      career-bank
    </Link>
  );
}

// How many rows a menu item leads to. The numbers to confirm are a task, so only the open ones count.
function Count({ to }: { to: "/experiences" | "/claims" | "/cover-letters" }) {
  const { pathname } = useLocation();
  const { data, refetch } = useApi<{ status?: string }[]>(`/api${to}`);
  // The menu stays on screen while rows come and go, also without a request from this page (an import), so each move reads them again.
  useEffect(() => void refetch({ cancelRefetch: false }), [pathname, refetch]);
  const todo = to === "/claims";
  const count = todo ? data?.filter((c) => c.status === "unconfirmed").length : data?.length;
  return count ? <b className={todo ? "is-todo" : undefined}>{count}</b> : null;
}

function Rail({ me }: { me?: Me }) {
  return (
    <header className="rail">
      <Logo />
      <nav aria-label="주요 메뉴">
        <ul>
          {MENU.map(([to, label, icon]) => (
            <li key={to}>
              <NavLink to={to}>
                <Icon name={icon} />
                {label}
                {me && to !== "/import" && <Count to={to} />}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <NavLink className="rail-me" to="/account">
        <Icon name="user" />
        <span>
          {me?.name ?? me?.email}
          <small>마이페이지</small>
        </span>
      </NavLink>
    </header>
  );
}

function Layout() {
  const me = useMe().data;
  const { pathname } = useLocation();
  const accepted = me?.termsAccepted;
  // Visit record. The page does not wait for it, and a failure is not the user's concern.
  useEffect(() => {
    if (accepted && !pathname.startsWith("/admin")) api("/api/visits", "POST", { path: pathname }).catch(() => {});
  }, [accepted, pathname]);
  // Until /api/me answers, a page of the app already has the menu, so nothing jumps when it does.
  const menu = me === undefined ? !OPEN_TO_ALL.includes(pathname) : accepted;
  return (
    <>
      {menu ? (
        <Rail me={me ?? undefined} />
      ) : (
        <header className="topbar">
          <Logo />
          {me === null && (
            <a className="button secondary" href={LOGIN}>
              로그인
            </a>
          )}
          {me && (
            <Link className="button secondary" to="/account">
              마이페이지
            </Link>
          )}
        </header>
      )}
      {me?.notice && (
        <p className="site-notice" role="status">
          {me.notice}
        </p>
      )}
      <Outlet />
      <footer className="site-foot">
        <Link to="/terms">이용약관</Link>
        <Link to="/privacy">개인정보처리방침</Link>
        <span>v{version}</span>
      </footer>
      <ScrollRestoration />
    </>
  );
}

// `early` pages load data of their own: they render while /api/me is loading, so the requests run side by side.
// The API refuses a signed-out visitor either way.
// `terms={false}` pages stay open before the terms are accepted.
function RequireUser({ consent = false, early = false, terms = true }: { consent?: boolean; early?: boolean; terms?: boolean }) {
  const me = useMe();
  const { pathname } = useLocation();
  const user = me.data;
  if (user === undefined && !(early && me.isPending)) return <Loaded query={me}>{() => null}</Loaded>;
  if (user === null) return <Navigate to="/" replace />;
  if (terms && user && !user.termsAccepted) return <Navigate to="/accept" replace state={{ from: pathname }} />;
  if (consent && user && !user.llmConsent) return <Navigate to="/consent" replace state={{ from: pathname }} />;
  return <Outlet />;
}

export const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <Broken retry={() => window.location.reload()} />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/privacy", element: <PrivacyPage /> },
      { path: "/terms", element: <TermsPage /> },
      {
        element: <RequireUser terms={false} />, // the account can be deleted without accepting
        children: [
          { path: "/accept", element: <AcceptPage /> },
          { path: "/account", element: <AccountPage /> },
        ],
      },
      {
        element: <RequireUser />,
        children: [
          { path: "/consent", element: <ConsentPage /> },
          { path: "/experiences/new", element: <NewExperiencePage /> },
          { path: "/experiences/import", element: <MarkdownImportPage /> },
        ],
      },
      {
        element: <RequireUser early />,
        children: [
          { path: "/claims", element: <ClaimsPage /> },
          { path: "/experiences", element: <ExperiencesPage /> },
          { path: "/experiences/:id", element: <ExperiencePage /> },
          { path: "/experiences/:id/stories/new", element: <NewStoryPage /> },
          { path: "/stories/:id", element: <StoryPage /> },
          { path: "/import/:id", element: <ImportStatusPage /> },
          { path: "/cover-letters/:id", element: <CoverLetterPage /> },
        ],
      },
      {
        element: <RequireUser consent />, // user text goes to Google Gemini
        children: [{ path: "/import", element: <ImportPage /> }],
      },
      {
        element: <RequireUser consent early />,
        children: [{ path: "/cover-letters", element: <CoverLettersPage /> }],
      },
      // Outside RequireUser: signed-out visitors get "not found" too.
      { path: "/admin", element: <AdminOverviewPage /> },
      { path: "/admin/users", element: <AdminUsersPage /> },
      { path: "/admin/users/:id", element: <AdminUserPage /> },
      { path: "/admin/usage", element: <AdminUsagePage /> },
      { path: "/admin/errors", element: <AdminErrorsPage /> },
      { path: "/admin/visits", element: <AdminVisitsPage /> },
      { path: "/admin/quality", element: <AdminQualityPage /> },
      { path: "/admin/settings", element: <AdminSettingsPage /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

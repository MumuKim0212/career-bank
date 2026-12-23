import { useEffect } from "react";
import { Link, NavLink, Navigate, Outlet, ScrollRestoration, createBrowserRouter, useLocation } from "react-router";
import { version } from "../package.json";
import { api, useAction, useMe } from "./api";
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
import { Broken, Loaded, NotFound } from "./ui";

const items = [
  ["/experiences", "경험"],
  ["/import", "가져오기"],
  ["/claims", "수치 확인"],
  ["/cover-letters", "자소서"],
] as const;

function Layout() {
  const me = useMe().data;
  const { pathname } = useLocation();
  const accepted = me?.termsAccepted;
  // Visit record. The page does not wait for it, and a failure is not the user's concern.
  useEffect(() => {
    if (accepted && !pathname.startsWith("/admin")) api("/api/visits", "POST", { path: pathname }).catch(() => {});
  }, [accepted, pathname]);
  // A full load drops everything cached for the signed-out user.
  const logout = useAction(
    () => api("/auth/logout", "POST"),
    () => window.location.assign("/"),
  );
  return (
    <>
      <header className="v2nav">
        <Link className="v2logo" to="/">
          career<span>·</span>db
        </Link>
        <nav aria-label="주요 메뉴">
          {items.map(([to, label]) => (
            <NavLink key={to} to={to} className={({ isActive }) => (isActive ? "is-active" : "")}>
              {label}
            </NavLink>
          ))}
        </nav>
        {me && (
          <div className="v2account">
            <span className="v2account-name">{me.name ?? me.email}</span>
            <Link to="/account">마이페이지</Link>
            <button type="button" onClick={() => logout.mutate()}>
              로그아웃
            </button>
          </div>
        )}
      </header>
      {me?.notice && (
        <p className="site-notice" role="status">
          {me.notice}
        </p>
      )}
      <Outlet />
      <footer className="v2version">
        <Link to="/privacy">개인정보처리방침</Link>
        <Link to="/terms">이용약관</Link>v{version}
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
  if (consent && user && !user.llmConsent) return <Navigate to="/consent" replace />;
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

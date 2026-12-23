import { Link, NavLink, Navigate, Outlet, ScrollRestoration, createBrowserRouter } from "react-router";
import { version } from "../package.json";
import { api, useAction, useMe } from "./api";
import { AccountPage } from "./pages/account";
import { AdminErrorsPage } from "./pages/admin-errors";
import { ClaimsPage } from "./pages/claims";
import { ConsentPage } from "./pages/consent";
import { CoverLetterPage } from "./pages/cover-letter";
import { CoverLettersPage } from "./pages/cover-letters";
import { ExperiencePage, NewExperiencePage } from "./pages/experience";
import { ExperiencesPage } from "./pages/experiences";
import { HomePage } from "./pages/home";
import { ImportPage } from "./pages/import";
import { ImportStatusPage } from "./pages/import-status";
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
      <Outlet />
      <footer className="v2version">v{version}</footer>
      <ScrollRestoration />
    </>
  );
}

// `early` pages load data of their own: they render while /api/me is loading, so the requests run side by side.
// The API refuses a signed-out visitor either way.
function RequireUser({ consent = false, early = false }: { consent?: boolean; early?: boolean }) {
  const me = useMe();
  const user = me.data;
  if (user === undefined && !(early && me.isPending)) return <Loaded query={me}>{() => null}</Loaded>;
  if (user === null) return <Navigate to="/" replace />;
  if (consent && user && !user.llmConsent) return <Navigate to="/consent" replace />;
  return <Outlet />;
}

export const router = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <Broken retry={() => window.location.reload()} />,
    children: [
      { path: "/", element: <HomePage /> },
      {
        element: <RequireUser />,
        children: [
          { path: "/account", element: <AccountPage /> },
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
      { path: "/admin/errors", element: <AdminErrorsPage /> }, // outside RequireUser: signed-out visitors get "not found" too
      { path: "*", element: <NotFound /> },
    ],
  },
]);

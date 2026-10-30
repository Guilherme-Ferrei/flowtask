import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { SessionProvider, useSession } from "./context";
import { Layout } from "./components/Layout";
import { Loading } from "./components/common";
import { AuthPage, RecoveryPage } from "./pages/Auth";
import { Projects, ProjectDetail } from "./pages/Projects";
import {
  Organizations,
  Members,
  Notifications,
  Profile,
  Settings,
  Invitations,
} from "./pages/Workspace";
const Dashboard = lazy(() =>
  import("./pages/Dashboard").then((m) => ({ default: m.Dashboard })),
);
const Kanban = lazy(() =>
  import("./pages/Kanban").then((m) => ({ default: m.Kanban })),
);
const TaskDetail = lazy(() =>
  import("./pages/TaskDetail").then((m) => ({ default: m.TaskDetail })),
);
import "./styles.css";
const client = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 15000, refetchOnWindowFocus: true },
  },
});
if (localStorage.getItem("flowtask.theme") === "dark")
  document.documentElement.classList.add("dark");
function Guard() {
  const { user, ready } = useSession();
  const location = useLocation();
  return !ready ? (
    <Loading />
  ) : user ? (
    <Outlet />
  ) : (
    <Navigate
      to="/login"
      state={{ from: location.pathname + location.search }}
      replace
    />
  );
}
export function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage registering />} />
        <Route path="/forgot-password" element={<RecoveryPage />} />
        <Route path="/reset-password" element={<RecoveryPage />} />
        <Route element={<Guard />}>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="projects" element={<Projects />} />
            <Route path="projects/:id" element={<ProjectDetail />} />
            <Route path="projects/:id/board" element={<Kanban />} />
            <Route path="tasks/:id" element={<TaskDetail />} />
            <Route path="organizations" element={<Organizations />} />
            <Route path="members" element={<Members />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="profile" element={<Profile />} />
            <Route path="settings" element={<Settings />} />
            <Route path="invitations" element={<Invitations />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <SessionProvider>
          <App />
          <Toaster richColors position="bottom-right" />
        </SessionProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);

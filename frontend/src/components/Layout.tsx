import { useState } from "react";
import {
  NavLink,
  Outlet,
  Link,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  FolderKanban,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  Users,
  Building2,
  X,
} from "lucide-react";
import { useSession } from "../context";
import { toast } from "sonner";
const nav = [
  { to: "/", label: "Visão geral", icon: LayoutDashboard },
  { to: "/projects", label: "Projetos", icon: FolderKanban },
  { to: "/organizations", label: "Organizações", icon: Building2 },
  { to: "/members", label: "Equipe", icon: Users },
  { to: "/notifications", label: "Notificações", icon: Bell },
];
export function Layout() {
  const { user, org, orgs, selectOrg, logout } = useSession();
  const [mobile, setMobile] = useState(false);
  const [dark, setDark] = useState(
    localStorage.getItem("flowtask.theme") === "dark",
  );
  const location = useLocation();
  const navigate = useNavigate();
  const toggle = () => {
    const value = !dark;
    setDark(value);
    document.documentElement.classList.toggle("dark", value);
    localStorage.setItem("flowtask.theme", value ? "dark" : "light");
  };
  const title =
    nav.find((n) => n.to === location.pathname)?.label ||
    (location.pathname === "/profile"
      ? "Meu perfil"
      : location.pathname === "/settings"
        ? "Configurações"
        : "Projeto");
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? "open" : ""}`}>
        <Link to="/" className="brand">
          <span className="brand-mark">
            <Layers size={21} />
          </span>
          flowtask<span className="brand-dot">.</span>
        </Link>
        <button
          className="mobile-close icon-button"
          aria-label="Fechar menu"
          onClick={() => setMobile(false)}
        >
          <X />
        </button>
        <div className="workspace">
          <div className="workspace-avatar">
            {org?.name.slice(0, 2).toUpperCase() || "FT"}
          </div>
          <div>
            <small>WORKSPACE</small>
            <select
              aria-label="Organização ativa"
              value={org?.id || ""}
              onChange={(e) => {
                selectOrg(e.target.value);
                navigate("/");
              }}
            >
              {orgs.length ? (
                orgs.map((o) => (
                  <option value={o.id} key={o.id}>
                    {o.name}
                  </option>
                ))
              ) : (
                <option>Seu workspace</option>
              )}
            </select>
          </div>
          <ChevronDown size={14} />
        </div>
        <span className="nav-heading">PRINCIPAL</span>
        <nav>
          {nav.map((n) => (
            <NavLink
              end={n.to === "/"}
              key={n.to}
              to={n.to}
              onClick={() => setMobile(false)}
            >
              <n.icon size={18} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <NavLink to="/settings">
            <Settings size={18} />
            Configurações
          </NavLink>
          <a href="/api/docs/" target="_blank" rel="noreferrer">
            <CircleHelp size={18} />
            Documentação da API
          </a>
          <div className="user-card">
            <Link to="/profile" className="avatar">
              {user?.name.slice(0, 2).toUpperCase()}
            </Link>
            <Link to="/profile">
              <strong>{user?.name}</strong>
              <small>
                {org?.role === "ADMIN"
                  ? "Administrador"
                  : org?.role === "MANAGER"
                    ? "Gerente"
                    : "Membro"}
              </small>
            </Link>
            <button
              aria-label="Sair"
              className="icon-button"
              onClick={() => logout().catch((e) => toast.error(e.message))}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-wrap">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label="Abrir menu"
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <div className="breadcrumbs">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-actions">
            <form
              className="global-search"
              onSubmit={(e) => {
                e.preventDefault();
                const value = new FormData(e.currentTarget).get("q");
                navigate(
                  `/projects?search=${encodeURIComponent(String(value))}`,
                );
              }}
            >
              <Search size={16} />
              <input
                name="q"
                aria-label="Buscar projetos"
                placeholder="Buscar projetos…"
              />
              <kbd>↵</kbd>
            </form>
            <button
              aria-label="Alternar tema"
              className="icon-button"
              onClick={toggle}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Link
              aria-label="Notificações"
              className="icon-button"
              to="/notifications"
            >
              <Bell size={19} />
            </Link>
            <Link to="/profile" className="avatar small">
              {user?.name.slice(0, 2).toUpperCase()}
            </Link>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
        <footer className="app-footer">
          <span>FlowTask · Trabalho com propósito</span>
          <span className="status-dot">Workspace conectado</span>
        </footer>
      </div>
    </div>
  );
}

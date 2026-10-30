import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  api,
  allPages,
  clearTokens,
  post,
  refreshSession,
  setTokens,
} from "./lib/api";
import type { Org, User } from "./lib/types";
type Session = {
  user: User | null;
  updateUser: (user: User) => void;
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  orgs: Org[];
  org: Org | undefined;
  selectOrg: (id: string) => void;
  orgsLoading: boolean;
  orgsError: Error | null;
};
const Context = createContext<Session | null>(null);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [orgId, setOrgId] = useState(
    localStorage.getItem("flowtask.org") || "",
  );
  const client = useQueryClient();
  const organizations = useQuery({
    queryKey: ["organizations"],
    queryFn: () => allPages<Org>("/organizations/"),
    enabled: !!user,
  });
  const orgs = organizations.data || [];
  const org = orgs.find((o) => o.id === orgId) || orgs[0];
  useEffect(() => {
    let mounted = true;
    refreshSession()
      .then(async (valid) => {
        if (valid) {
          const data = await api<User>("/auth/me/");
          if (mounted) setUser(data);
        }
      })
      .catch(() => clearTokens())
      .finally(() => {
        if (mounted) setReady(true);
      });
    const end = () => {
      clearTokens();
      setUser(null);
      client.clear();
    };
    window.addEventListener("flowtask:logout", end);
    return () => {
      mounted = false;
      window.removeEventListener("flowtask:logout", end);
    };
  }, [client]);
  const login = async (email: string, password: string) => {
    setTokens(await post("/auth/login/", { email, password }));
    setUser(await api<User>("/auth/me/"));
    client.clear();
  };
  const logout = async () => {
    try {
      await post("/auth/logout/");
    } finally {
      clearTokens();
      setUser(null);
      client.clear();
    }
  };
  const selectOrg = (id: string) => {
    setOrgId(id);
    localStorage.setItem("flowtask.org", id);
  };
  return (
    <Context.Provider
      value={{
        user,
        updateUser: setUser,
        ready,
        login,
        logout,
        orgs,
        org,
        selectOrg,
        orgsLoading: organizations.isLoading,
        orgsError: organizations.error,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useSession() {
  const context = useContext(Context);
  if (!context) throw new Error("SessionProvider ausente");
  return context;
}

import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Building2,
  Check,
  Mail,
  Pencil,
  Plus,
  Shield,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useSession } from "../context";
import { api, patch, post } from "../lib/api";
import type { Member, Notice, Org, Page, User } from "../lib/types";
import { Button } from "../components/ui/button";
import { Modal } from "../components/ui/dialog";
import { Empty, ErrorState, Loading, Pagination } from "../components/common";
export function Organizations() {
  const { orgs, selectOrg, orgsLoading, orgsError } = useSession();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Org>();
  const [busy, setBusy] = useState(false);
  const client = useQueryClient();
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">CONECTE PESSOAS E IDEIAS</div>
          <h1>Organizações</h1>
          <p>Espaços independentes para cada equipe.</p>
        </div>
        <Button
          onClick={() => {
            setEditing(undefined);
            setOpen(true);
          }}
        >
          <Plus size={16} />
          Nova organização
        </Button>
      </div>
      {orgsLoading ? (
        <Loading />
      ) : orgsError ? (
        <ErrorState error={orgsError} />
      ) : orgs.length ? (
        <div className="projects-grid">
          {orgs.map((org) => (
            <article className="project-card" key={org.id}>
              <div className="project-card-top">
                <span className="project-icon tone-0">
                  <Building2 />
                </span>
                <span className="pill">
                  {org.role === "ADMIN"
                    ? "Administrador"
                    : org.role === "MANAGER"
                      ? "Gerente"
                      : "Membro"}
                </span>
              </div>
              <h2>{org.name}</h2>
              <p>
                {org.description || "Um espaço para trabalhar em sintonia."}
              </p>
              <p>
                <Users size={15} /> {org.member_count} membros
              </p>
              <div className="inline-actions">
                <Button asChild variant="outline">
                  <Link to="/" onClick={() => selectOrg(org.id)}>
                    Abrir workspace
                  </Link>
                </Button>
                {org.role === "ADMIN" && (
                  <Button
                    aria-label={`Editar ${org.name}`}
                    variant="ghost"
                    onClick={() => {
                      setEditing(org);
                      setOpen(true);
                    }}
                  >
                    <Pencil size={16} />
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty
          title="Vamos reunir sua equipe?"
          description="Crie uma organização para começar a gerenciar seus projetos."
        />
      )}
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={editing ? "Editar organização" : "Nova organização"}
      >
        <form
          key={editing?.id || "new"}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const data = Object.fromEntries(new FormData(e.currentTarget));
            try {
              const org = editing
                ? await patch<Org>(`/organizations/${editing.id}/`, data)
                : await post<Org>("/organizations/", data);
              selectOrg(org.id);
              await client.invalidateQueries();
              setOpen(false);
              toast.success("Organização salva");
            } catch (error) {
              toast.error((error as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Nome
            <input
              name="name"
              required
              maxLength={120}
              defaultValue={editing?.name}
            />
          </label>
          <label>
            Descrição
            <textarea
              name="description"
              maxLength={5000}
              defaultValue={editing?.description}
            />
          </label>
          <div className="form-actions">
            <Button disabled={busy}>Salvar organização</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
export function Members() {
  const { org } = useSession();
  const [invite, setInvite] = useState(false);
  const [removing, setRemoving] = useState<Member>();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const query = useQuery({
    queryKey: ["members", org?.id],
    queryFn: () => api<Member[]>(`/organizations/${org!.id}/members/`),
    enabled: !!org,
  });
  if (!org) return <Empty title="Selecione uma organização" />;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MELHORES ENTREGAS, JUNTOS</div>
          <h1>Equipe</h1>
          <p>As pessoas que fazem {org.name} acontecer.</p>
        </div>
        {org.role === "ADMIN" && (
          <Button onClick={() => setInvite(true)}>
            <Plus size={17} />
            Convidar pessoa
          </Button>
        )}
      </div>
      {query.isLoading ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} />
      ) : (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Pessoa</th>
                <th>E-mail</th>
                <th>Papel</th>
                <th>
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {query.data?.map((m) => (
                <tr key={m.id}>
                  <td>
                    <span className="member-name">
                      <span className="avatar">
                        {m.user.name.slice(0, 2).toUpperCase()}
                      </span>
                      <strong>{m.user.name}</strong>
                    </span>
                  </td>
                  <td>{m.user.email}</td>
                  <td>
                    {org.role === "ADMIN" ? (
                      <select
                        aria-label={`Papel de ${m.user.name}`}
                        value={m.role}
                        onChange={async (e) => {
                          try {
                            await patch(
                              `/organizations/${org.id}/members/${m.id}/`,
                              { role: e.target.value },
                            );
                            await client.invalidateQueries();
                            toast.success("Papel atualizado");
                          } catch (error) {
                            toast.error((error as Error).message);
                          }
                        }}
                      >
                        <option value="ADMIN">Administrador</option>
                        <option value="MANAGER">Gerente</option>
                        <option value="MEMBER">Membro</option>
                      </select>
                    ) : (
                      m.role
                    )}
                  </td>
                  <td>
                    {org.role === "ADMIN" && (
                      <Button
                        aria-label={`Remover ${m.user.name}`}
                        variant="ghost"
                        onClick={() => setRemoving(m)}
                      >
                        <Trash2 size={16} />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal
        open={invite}
        onOpenChange={setInvite}
        title="Convide alguém para a equipe"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await post(
                `/organizations/${org.id}/invite/`,
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              setInvite(false);
              toast.success("Convite enviado por e-mail");
            } catch (error) {
              toast.error((error as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            E-mail
            <input
              type="email"
              required
              name="email"
              placeholder="pessoa@empresa.com"
            />
          </label>
          <label>
            Papel
            <select name="role">
              <option value="MEMBER">Membro</option>
              <option value="MANAGER">Gerente</option>
            </select>
          </label>
          <p className="muted">
            O convite expira em 7 dias. A pessoa precisará entrar com o e-mail
            convidado.
          </p>
          <Button disabled={busy}>
            <Mail size={16} />
            Enviar convite
          </Button>
        </form>
      </Modal>
      <Modal
        open={!!removing}
        onOpenChange={() => setRemoving(undefined)}
        title="Remover da organização?"
      >
        <p>{removing?.user.name} perderá o acesso a este workspace.</p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemoving(undefined)}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              try {
                await api(`/organizations/${org.id}/members/${removing!.id}/`, {
                  method: "DELETE",
                });
                setRemoving(undefined);
                await client.invalidateQueries();
              } catch (error) {
                toast.error((error as Error).message);
              }
            }}
          >
            Remover membro
          </Button>
        </div>
      </Modal>
    </>
  );
}
export function Notifications() {
  const { org } = useSession();
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["notifications", org?.id, page],
    queryFn: () =>
      api<Page<Notice>>(`/notifications/?organization=${org!.id}&page=${page}`),
    enabled: !!org,
    refetchInterval: 30000,
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">FIQUE POR DENTRO</div>
          <h1>Notificações</h1>
          <p>Atualizações relevantes, sem perder o foco.</p>
        </div>
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await post("/notifications/read-all/");
              await client.invalidateQueries({ queryKey: ["notifications"] });
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}
        >
          <Check size={16} />
          Marcar todas como lidas
        </Button>
      </div>
      {query.isLoading ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} />
      ) : query.data?.results.length ? (
        <>
          <div className="panel notice-list">
            {query.data.results.map((n) => (
              <article
                key={n.id}
                className={`notice ${n.read_at ? "" : "unread"}`}
              >
                <span className="notice-icon">
                  <Bell size={18} />
                </span>
                <div>
                  {n.task ? (
                    <Link
                      to={`/tasks/${n.task}`}
                      onClick={() =>
                        post(`/notifications/${n.id}/read/`)
                          .then(() =>
                            client.invalidateQueries({
                              queryKey: ["notifications"],
                            }),
                          )
                          .catch((e) => toast.error(e.message))
                      }
                    >
                      <strong>{n.message}</strong>
                    </Link>
                  ) : (
                    <strong>{n.message}</strong>
                  )}
                  <small>
                    {new Date(n.created_at).toLocaleString("pt-BR")}
                  </small>
                </div>
                {!n.read_at && (
                  <Button
                    variant="ghost"
                    aria-label="Marcar como lida"
                    onClick={async () => {
                      try {
                        await post(`/notifications/${n.id}/read/`);
                        await client.invalidateQueries({
                          queryKey: ["notifications"],
                        });
                      } catch (e) {
                        toast.error((e as Error).message);
                      }
                    }}
                  >
                    <Check size={16} />
                  </Button>
                )}
              </article>
            ))}
          </div>
          <Pagination page={page} count={query.data.count} onChange={setPage} />
        </>
      ) : (
        <Empty
          title="Tudo em dia por aqui"
          description="Atribuições, comentários e alertas de prazo aparecerão aqui."
        />
      )}
    </>
  );
}
export function Profile() {
  const { user, updateUser } = useSession();
  const [busy, setBusy] = useState(false);
  const query = useQuery({
    queryKey: ["profile"],
    queryFn: () => api<User>("/auth/me/"),
  });
  const client = useQueryClient();
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">DO SEU JEITO</div>
          <h1>Meu perfil</h1>
          <p>Seus dados e sua presença no workspace.</p>
        </div>
      </div>
      <section className="panel profile-panel">
        <div className="profile-identity">
          <span className="avatar large">
            {user?.name.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <h2>{query.data?.name || user?.name}</h2>
            <p>{user?.email}</p>
          </div>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const updated = await patch<User>(
                "/auth/me/",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              updateUser(updated);
              await client.invalidateQueries();
              toast.success("Perfil atualizado");
            } catch (error) {
              toast.error((error as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Nome
            <input
              name="name"
              required
              maxLength={120}
              defaultValue={user?.name}
            />
          </label>
          <label>
            E-mail
            <input disabled value={user?.email || ""} />
          </label>
          <Button disabled={busy}>Salvar alterações</Button>
        </form>
      </section>
    </>
  );
}
export function Settings() {
  const { logout, org } = useSession();
  const [busy, setBusy] = useState(false);
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">SEU WORKSPACE, SUAS ESCOLHAS</div>
          <h1>Configurações</h1>
          <p>Cuide da sua conta e das preferências de trabalho.</p>
        </div>
      </div>
      <div className="settings-grid">
        <section className="panel">
          <h2>
            <Shield size={19} />
            Segurança da conta
          </h2>
          <p className="muted">
            Ao alterar a senha, todas as sessões serão encerradas.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await post(
                  "/auth/change-password/",
                  Object.fromEntries(new FormData(e.currentTarget)),
                );
                toast.success("Senha alterada. Entre novamente.");
                await logout();
              } catch (error) {
                toast.error((error as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Senha atual
              <input
                type="password"
                name="old_password"
                autoComplete="current-password"
                required
              />
            </label>
            <label>
              Nova senha
              <input
                type="password"
                name="new_password"
                autoComplete="new-password"
                required
                minLength={10}
              />
            </label>
            <Button disabled={busy}>Alterar senha</Button>
          </form>
        </section>
        <section className="panel">
          <h2>
            <Building2 size={19} />
            Workspace atual
          </h2>
          <p className="muted">{org?.name || "Nenhum workspace selecionado"}</p>
          <p>
            Gerencie os dados da organização e o acesso da sua equipe nas
            páginas dedicadas.
          </p>
          <div className="inline-actions">
            <Button variant="outline" asChild>
              <Link to="/organizations">Organizações</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/members">Equipe</Link>
            </Button>
          </div>
          <hr />
          <h2>Aparência</h2>
          <p className="muted">
            Use o ícone de sol ou lua no cabeçalho para alternar entre os modos
            claro e escuro. Sua escolha é salva neste navegador.
          </p>
        </section>
      </div>
    </>
  );
}
export function Invitations() {
  const [params] = useSearchParams();
  const { selectOrg } = useSession();
  const client = useQueryClient();
  const [done, setDone] = useState(false);
  return (
    <section className="panel">
      <h1>
        {done ? "Você já faz parte da equipe" : "Um convite para colaborar"}
      </h1>
      <p>
        Aceite para entrar na organização. O convite precisa corresponder ao
        e-mail da sua conta.
      </p>
      {done ? (
        <Button asChild>
          <Link to="/">Abrir workspace</Link>
        </Button>
      ) : (
        <Button
          disabled={!params.get("token")}
          onClick={async () => {
            try {
              const data = await post<{ organization: string }>(
                "/invitations/accept/",
                { token: params.get("token") },
              );
              selectOrg(data.organization);
              await client.invalidateQueries();
              setDone(true);
            } catch (error) {
              toast.error((error as Error).message);
            }
          }}
        >
          Aceitar convite
        </Button>
      )}
    </section>
  );
}

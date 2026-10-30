import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckSquare,
  Download,
  History,
  MessageSquare,
  Paperclip,
  Plus,
  Save,
  Tag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { allPages, api, download, patch, post } from "../lib/api";
import type { Label, Member, Page, Project, Task } from "../lib/types";
import { priorityName } from "../lib/utils";
import { Button } from "../components/ui/button";
import { Modal } from "../components/ui/dialog";
import { ErrorState, Loading, Pagination } from "../components/common";
type CheckItem = { id: string; title: string; done: boolean };
type Comment = {
  id: string;
  body: string;
  author_name: string;
  created_at: string;
};
type Attachment = { id: string; name: string; size: number };
type Activity = {
  id: string;
  actor_name: string;
  action: string;
  detail: Record<string, unknown>;
  created_at: string;
};
export function TaskDetail() {
  const { id } = useParams();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState(false);
  const [commentPage, setCommentPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const task = useQuery({
    queryKey: ["task", id],
    queryFn: () => api<Task>(`/tasks/${id}/`),
  });
  const project = useQuery({
    queryKey: ["project", task.data?.project],
    queryFn: () => api<Project>(`/projects/${task.data!.project}/`),
    enabled: !!task.data,
  });
  const members = useQuery({
    queryKey: ["members", project.data?.organization],
    queryFn: () =>
      api<Member[]>(`/organizations/${project.data!.organization}/members/`),
    enabled: !!project.data,
  });
  const checks = useQuery({
    queryKey: ["checklist", id],
    queryFn: () => api<CheckItem[]>(`/tasks/${id}/checklist/`),
  });
  const comments = useQuery({
    queryKey: ["comments", id, commentPage],
    queryFn: () =>
      api<Page<Comment>>(`/tasks/${id}/comments/?page=${commentPage}`),
  });
  const attachments = useQuery({
    queryKey: ["attachments", id],
    queryFn: () => api<Attachment[]>(`/tasks/${id}/attachments/`),
  });
  const history = useQuery({
    queryKey: ["history", id, historyPage],
    queryFn: () =>
      api<Page<Activity>>(`/tasks/${id}/history/?page=${historyPage}`),
  });
  const labels = useQuery({
    queryKey: ["labels", project.data?.organization],
    queryFn: () =>
      allPages<Label>(`/labels/?organization=${project.data!.organization}`),
    enabled: !!project.data,
  });
  const tasks = useQuery({
    queryKey: ["dependency-options", task.data?.project],
    queryFn: () => allPages<Task>(`/tasks/?project=${task.data!.project}`),
    enabled: !!task.data,
  });
  const refresh = () => client.invalidateQueries();
  const attempt = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await refresh();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };
  if (task.isLoading) return <Loading />;
  if (task.error) return <ErrorState error={task.error} />;
  const t = task.data!;
  return (
    <>
      <Link className="back-link" to={`/projects/${t.project}/board`}>
        <ArrowLeft size={16} />
        Voltar ao quadro
      </Link>
      <div className="page-heading">
        <div>
          <div className="eyebrow">DETALHES DA TAREFA · {t.id.slice(0, 8)}</div>
          <h1>{t.title}</h1>
          <p>
            {project.data?.name} ·{" "}
            {t.completed_at ? "Concluída" : "Em execução"}
          </p>
        </div>
        <Button variant="outline" onClick={() => setRemove(true)}>
          <Trash2 size={16} />
          Excluir tarefa
        </Button>
      </div>
      <div className="task-detail-grid">
        <div>
          <section className="panel">
            <form
              key={`${t.id}-${t.version}`}
              onSubmit={async (e) => {
                e.preventDefault();
                const values = Object.fromEntries(
                  new FormData(e.currentTarget),
                );
                setBusy(true);
                try {
                  await patch(`/tasks/${id}/`, {
                    ...values,
                    version: t.version,
                    assignee: values.assignee || null,
                    due_date: values.due_date || null,
                  });
                  await refresh();
                  toast.success("Tarefa atualizada");
                } catch (error) {
                  toast.error((error as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Título
                <input
                  name="title"
                  defaultValue={t.title}
                  required
                  maxLength={200}
                />
              </label>
              <label>
                Descrição
                <textarea
                  name="description"
                  defaultValue={t.description}
                  rows={6}
                />
              </label>
              <div className="form-grid">
                <label>
                  Responsável
                  <select name="assignee" defaultValue={t.assignee || ""}>
                    <option value="">Sem responsável</option>
                    {members.data?.map((m) => (
                      <option key={m.id} value={m.user.id}>
                        {m.user.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Prioridade
                  <select name="priority" defaultValue={t.priority}>
                    {Object.entries(priorityName).map(([v, n]) => (
                      <option key={v} value={v}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Prazo
                  <input
                    name="due_date"
                    type="date"
                    defaultValue={t.due_date || ""}
                  />
                </label>
              </div>
              <div className="form-actions">
                <Button disabled={busy}>
                  <Save size={16} />
                  Salvar alterações
                </Button>
              </div>
            </form>
          </section>
          <section className="panel">
            <h2>
              <CheckSquare size={18} />
              Subtarefas e checklist
            </h2>
            {checks.error ? (
              <ErrorState error={checks.error} />
            ) : (
              <div className="checklist">
                {checks.data?.map((item) => (
                  <div key={item.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={(e) =>
                          attempt(() =>
                            patch(`/tasks/${id}/checklist/${item.id}/`, {
                              done: e.target.checked,
                            }),
                          )
                        }
                      />
                      <span className={item.done ? "strikethrough" : ""}>
                        {item.title}
                      </span>
                    </label>
                    <button
                      className="icon-button"
                      aria-label={`Excluir ${item.title}`}
                      onClick={() =>
                        attempt(() =>
                          api(`/tasks/${id}/checklist/${item.id}/`, {
                            method: "DELETE",
                          }),
                        )
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <form
              className="inline-actions"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                void attempt(async () => {
                  await post(`/tasks/${id}/checklist/`, {
                    title: new FormData(form).get("title"),
                  });
                  form.reset();
                });
              }}
            >
              <input
                placeholder="Adicionar uma etapa…"
                aria-label="Nova subtarefa"
                name="title"
                required
                maxLength={200}
              />
              <Button variant="outline" aria-label="Adicionar subtarefa">
                <Plus size={16} />
              </Button>
            </form>
          </section>
          <section className="panel">
            <h2>
              <MessageSquare size={18} />
              Conversa da tarefa
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                void attempt(async () => {
                  await post(`/tasks/${id}/comments/`, {
                    body: new FormData(form).get("body"),
                  });
                  form.reset();
                });
              }}
            >
              <label className="sr-only" htmlFor="comment">
                Comentário
              </label>
              <textarea
                id="comment"
                name="body"
                placeholder="Compartilhe uma atualização com a equipe…"
                required
                rows={3}
                maxLength={10000}
              />
              <div className="form-actions">
                <Button>Comentar</Button>
              </div>
            </form>
            {comments.error ? (
              <ErrorState error={comments.error} />
            ) : (
              comments.data?.results.map((c) => (
                <article className="comment" key={c.id}>
                  <span className="avatar small">
                    {c.author_name.slice(0, 2).toUpperCase()}
                  </span>
                  <div>
                    <strong>{c.author_name}</strong>
                    <small>
                      {new Date(c.created_at).toLocaleString("pt-BR")}
                    </small>
                    <p>{c.body}</p>
                  </div>
                </article>
              ))
            )}
            <Pagination
              page={commentPage}
              count={comments.data?.count || 0}
              onChange={setCommentPage}
            />
          </section>
          <section className="panel">
            <h2>
              <History size={18} />
              Histórico de alterações
            </h2>
            {history.error ? (
              <ErrorState error={history.error} />
            ) : (
              history.data?.results.map((a) => (
                <div className="activity" key={a.id}>
                  <span className="tiny-dot" />
                  <div>
                    <strong>{a.actor_name}</strong>
                    <span>{activityName[a.action] || a.action}</span>
                    <small>
                      {new Date(a.created_at).toLocaleString("pt-BR")}
                    </small>
                    {Object.keys(a.detail).length > 0 && (
                      <details>
                        <summary>Ver detalhes</summary>
                        <pre>{JSON.stringify(a.detail, null, 2)}</pre>
                      </details>
                    )}
                  </div>
                </div>
              ))
            )}
            <Pagination
              page={historyPage}
              count={history.data?.count || 0}
              onChange={setHistoryPage}
            />
          </section>
        </div>
        <aside>
          <section className="panel">
            <h2>
              <Tag size={18} />
              Etiquetas
            </h2>
            <div className="checkbox-list vertical">
              {labels.data?.map((l) => (
                <label key={l.id}>
                  <input
                    type="checkbox"
                    checked={t.labels.includes(l.id)}
                    onChange={(e) =>
                      attempt(() =>
                        patch(`/tasks/${id}/`, {
                          version: t.version,
                          labels: e.target.checked
                            ? [...t.labels, l.id]
                            : t.labels.filter((id) => id !== l.id),
                        }),
                      )
                    }
                  />
                  <span style={{ color: l.color }}>{l.name}</span>
                </label>
              ))}
            </div>
            <form
              className="inline-actions"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                void attempt(async () => {
                  await post("/labels/", {
                    organization: project.data!.organization,
                    name: new FormData(form).get("name"),
                    color: "#7864e9",
                  });
                  form.reset();
                });
              }}
            >
              <input
                aria-label="Nova etiqueta"
                name="name"
                placeholder="Nova etiqueta"
                maxLength={60}
                required
              />
              <Button variant="outline" aria-label="Criar etiqueta">
                <Plus size={15} />
              </Button>
            </form>
          </section>
          <section className="panel">
            <h2>Dependências</h2>
            <p className="muted">
              Conclua estas tarefas antes de finalizar esta entrega.
            </p>
            <div className="checkbox-list vertical">
              {tasks.data
                ?.filter((item) => item.id !== t.id)
                .map((item) => (
                  <label key={item.id}>
                    <input
                      type="checkbox"
                      checked={t.dependencies.includes(item.id)}
                      onChange={(e) =>
                        attempt(() =>
                          api(`/tasks/${id}/dependencies/`, {
                            method: "PUT",
                            body: JSON.stringify({
                              ids: e.target.checked
                                ? [...t.dependencies, item.id]
                                : t.dependencies.filter((id) => id !== item.id),
                            }),
                          }),
                        )
                      }
                    />
                    <span>{item.title}</span>
                  </label>
                ))}
            </div>
            {tasks.data?.length === 1 && (
              <p className="muted">Nenhuma outra tarefa neste projeto.</p>
            )}
          </section>
          <section className="panel">
            <h2>
              <Paperclip size={18} />
              Anexos
            </h2>
            <p className="muted">PDF, PNG, JPEG ou TXT. Até 5 MB.</p>
            <label className="upload-zone">
              <Paperclip size={19} />
              <span>Selecionar arquivo</span>
              <input
                aria-label="Anexar arquivo"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.txt"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const data = new FormData();
                  data.set("file", file);
                  void attempt(() =>
                    api(`/tasks/${id}/attachments/`, {
                      method: "POST",
                      body: data,
                    }),
                  );
                  e.target.value = "";
                }}
              />
            </label>
            {attachments.error ? (
              <ErrorState error={attachments.error} />
            ) : (
              attachments.data?.map((a) => (
                <div className="attachment" key={a.id}>
                  <div>
                    <strong>{a.name}</strong>
                    <small>{Math.ceil(a.size / 1024)} KB</small>
                  </div>
                  <button
                    className="icon-button"
                    aria-label={`Baixar ${a.name}`}
                    onClick={() =>
                      download(
                        `/tasks/${id}/attachments/${a.id}/`,
                        a.name,
                      ).catch((e) => toast.error(e.message))
                    }
                  >
                    <Download size={15} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Excluir anexo ${a.name}`}
                    onClick={() =>
                      attempt(() =>
                        api(`/tasks/${id}/attachments/${a.id}/`, {
                          method: "DELETE",
                        }),
                      )
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))
            )}
          </section>
        </aside>
      </div>
      <Modal open={remove} onOpenChange={setRemove} title="Excluir tarefa?">
        <p>A tarefa e seus comentários, subtarefas e anexos serão removidos.</p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(false)}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              try {
                await api(`/tasks/${id}/`, { method: "DELETE" });
                await refresh();
                navigate(`/projects/${t.project}/board`);
              } catch (error) {
                toast.error((error as Error).message);
              }
            }}
          >
            Excluir tarefa
          </Button>
        </div>
      </Modal>
    </>
  );
}
const activityName: Record<string, string> = {
  TASK_CREATED: "criou a tarefa",
  TASK_UPDATED: "atualizou a tarefa",
  TASK_MOVED: "moveu a tarefa no quadro",
  COMMENT_ADDED: "adicionou um comentário",
  CHECKLIST_ADDED: "adicionou uma subtarefa",
  CHECKLIST_UPDATED: "atualizou o checklist",
  CHECKLIST_DELETED: "removeu uma subtarefa",
  DEPENDENCIES_UPDATED: "atualizou as dependências",
  ATTACHMENT_ADDED: "adicionou um anexo",
  ATTACHMENT_DELETED: "removeu um anexo",
};

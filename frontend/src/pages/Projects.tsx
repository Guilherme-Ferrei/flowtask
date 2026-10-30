import { useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Archive,
  ArrowLeft,
  CalendarDays,
  FolderKanban,
  LayoutGrid,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { api, patch, post } from "../lib/api";
import type { Member, Page, Project } from "../lib/types";
import { date, priorityName } from "../lib/utils";
import { useSession } from "../context";
import { Button } from "../components/ui/button";
import { Modal } from "../components/ui/dialog";
import { Empty, ErrorState, Loading, Pagination } from "../components/common";
const projectSchema = z.object({
  name: z.string().min(1, "Informe o nome").max(160),
  description: z.string().max(10000),
  priority: z.string(),
  status: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  owner: z.string(),
  participants: z.array(z.string()),
});
type ProjectValues = z.infer<typeof projectSchema>;
export function ProjectForm({
  project,
  onDone,
}: {
  project?: Project;
  onDone: () => void;
}) {
  const { org } = useSession();
  const client = useQueryClient();
  const members = useQuery({
    queryKey: ["members", org?.id],
    queryFn: () => api<Member[]>(`/organizations/${org!.id}/members/`),
    enabled: !!org,
  });
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProjectValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: project?.name || "",
      description: project?.description || "",
      priority: project?.priority || "MEDIUM",
      status: project?.status || "ACTIVE",
      start_date: project?.start_date || "",
      end_date: project?.end_date || "",
      owner: project?.owner || "",
      participants: project?.participants || [],
    },
  });
  return (
    <form
      className="form-grid"
      onSubmit={handleSubmit(async (values) => {
        try {
          const data = {
            ...values,
            organization: org!.id,
            start_date: values.start_date || null,
            end_date: values.end_date || null,
            owner: values.owner || null,
          };
          if (project) await patch(`/projects/${project.id}/`, data);
          else await post("/projects/", data);
          await client.invalidateQueries();
          toast.success(project ? "Projeto atualizado" : "Projeto criado");
          onDone();
        } catch (error) {
          toast.error((error as Error).message);
        }
      })}
    >
      <label className="span-2">
        Nome do projeto
        <input autoFocus {...register("name")} />
        {errors.name && (
          <small className="field-error">{errors.name.message}</small>
        )}
      </label>
      <label className="span-2">
        Descrição
        <textarea rows={3} {...register("description")} />
      </label>
      <label>
        Prioridade
        <select {...register("priority")}>
          {Object.entries(priorityName).map(([v, n]) => (
            <option value={v} key={v}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label>
        Status
        <select {...register("status")}>
          <option value="ACTIVE">Ativo</option>
          <option value="PLANNED">Planejado</option>
          <option value="ON_HOLD">Em pausa</option>
          <option value="COMPLETED">Concluído</option>
        </select>
      </label>
      <label>
        Data de início
        <input type="date" {...register("start_date")} />
      </label>
      <label>
        Data de conclusão
        <input type="date" {...register("end_date")} />
      </label>
      <label className="span-2">
        Responsável
        <select {...register("owner")}>
          <option value="">Sem responsável</option>
          {members.data?.map((m) => (
            <option key={m.id} value={m.user.id}>
              {m.user.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="span-2">
        <legend>Participantes</legend>
        <div className="checkbox-list">
          {members.data?.map((m) => (
            <label key={m.id}>
              <input
                type="checkbox"
                value={m.user.id}
                {...register("participants")}
              />
              {m.user.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="form-actions span-2">
        <Button variant="outline" type="button" onClick={onDone}>
          Cancelar
        </Button>
        <Button disabled={isSubmitting}>Salvar projeto</Button>
      </div>
    </form>
  );
}
export function Projects() {
  const { org } = useSession();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.get("new") === "1");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [archived, setArchived] = useState("false");
  const search = params.get("search") || "";
  const query = useQuery({
    queryKey: ["projects", org?.id, page, status, archived, search],
    queryFn: () =>
      api<Page<Project>>(
        `/projects/?organization=${org!.id}&page=${page}&archived=${archived}&status=${status}&search=${encodeURIComponent(search)}`,
      ),
    enabled: !!org,
  });
  if (!org)
    return (
      <Empty
        title="Crie uma organização primeiro"
        action={
          <Button asChild>
            <Link to="/organizations">Organizações</Link>
          </Button>
        }
      />
    );
  const manage = org.role !== "MEMBER";
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">DO PLANO À ENTREGA</div>
          <h1>Projetos</h1>
          <p>Um lugar para cada ideia. Um caminho para cada entrega.</p>
        </div>
        {manage && (
          <Button onClick={() => setOpen(true)}>
            <Plus size={17} />
            Novo projeto
          </Button>
        )}
      </div>
      <div className="filters">
        <label className="search-input">
          <Search size={17} />
          <input
            aria-label="Buscar projeto"
            placeholder="Buscar projeto…"
            value={search}
            onChange={(e) => {
              setPage(1);
              setParams(e.target.value ? { search: e.target.value } : {});
            }}
          />
        </label>
        <select
          aria-label="Filtrar status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Todos os status</option>
          <option value="ACTIVE">Ativos</option>
          <option value="PLANNED">Planejados</option>
          <option value="COMPLETED">Concluídos</option>
          <option value="ON_HOLD">Em pausa</option>
        </select>
        <select
          aria-label="Arquivamento"
          value={archived}
          onChange={(e) => {
            setArchived(e.target.value);
            setPage(1);
          }}
        >
          <option value="false">Em andamento</option>
          <option value="true">Arquivados</option>
        </select>
        <span className="muted">{query.data?.count || 0} projetos</span>
      </div>
      {query.isLoading ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => query.refetch()} />
      ) : query.data?.results.length ? (
        <>
          <div className="projects-grid">
            {query.data.results.map((p, i) => (
              <Link
                to={`/projects/${p.id}`}
                className="project-card"
                key={p.id}
              >
                <div className="project-card-top">
                  <span className={`project-icon tone-${i % 3}`}>
                    <FolderKanban size={23} />
                  </span>
                  <span className={`priority ${p.priority.toLowerCase()}`}>
                    {priorityName[p.priority]}
                  </span>
                </div>
                <h2>{p.name}</h2>
                <p>
                  {p.description || "Um novo projeto, cheio de possibilidades."}
                </p>
                <div className="project-progress-label">
                  <span>Progresso</span>
                  <strong>
                    {p.task_count
                      ? Math.round((p.completed_count / p.task_count) * 100)
                      : 0}
                    %
                  </strong>
                </div>
                <div className="progress">
                  <span
                    style={{
                      width: `${p.task_count ? (p.completed_count / p.task_count) * 100 : 0}%`,
                    }}
                  />
                </div>
                <div className="project-card-footer">
                  <span>
                    {p.completed_count}/{p.task_count} tarefas
                  </span>
                  <span>
                    <CalendarDays size={14} />
                    {date(p.end_date)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <Pagination count={query.data.count} page={page} onChange={setPage} />
        </>
      ) : (
        <Empty
          title={
            search
              ? "Nenhum projeto encontrado"
              : "Sua próxima entrega começa aqui"
          }
          description="Crie um projeto e transforme suas ideias em um plano claro."
          action={
            manage ? (
              <Button onClick={() => setOpen(true)}>
                <Plus size={16} />
                Criar projeto
              </Button>
            ) : undefined
          }
        />
      )}
      <Modal open={open} onOpenChange={setOpen} title="Novo projeto">
        <ProjectForm
          onDone={() => {
            setOpen(false);
            setParams({});
          }}
        />
      </Modal>
    </>
  );
}
export function ProjectDetail() {
  const { id } = useParams();
  const { orgs, selectOrg } = useSession();
  const [edit, setEdit] = useState(false);
  const [remove, setRemove] = useState(false);
  const client = useQueryClient();
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ["project", id],
    queryFn: () => api<Project>(`/projects/${id}/`),
  });
  if (query.isLoading) return <Loading />;
  if (query.error) return <ErrorState error={query.error} />;
  const p = query.data!;
  const org = orgs.find((o) => o.id === p.organization);
  const manage = org?.role !== "MEMBER";
  return (
    <>
      <Link className="back-link" to="/projects">
        <ArrowLeft size={16} />
        Todos os projetos
      </Link>
      <div className="page-heading">
        <div>
          <div className="eyebrow">PROJETO</div>
          <h1>{p.name}</h1>
          <p>{p.description || "Organize a próxima etapa deste projeto."}</p>
        </div>
        <div className="inline-actions">
          {manage && (
            <Button
              variant="outline"
              onClick={() => {
                selectOrg(p.organization);
                setEdit(true);
              }}
            >
              <Pencil size={16} />
              Editar
            </Button>
          )}
          <Button asChild>
            <Link to={`/projects/${id}/board`}>
              <LayoutGrid size={17} />
              Abrir Kanban
            </Link>
          </Button>
        </div>
      </div>
      <div className="stat-grid">
        <div className="stat-card">
          <span>Tarefas</span>
          <strong className="stat-value">{p.task_count}</strong>
        </div>
        <div className="stat-card">
          <span>Concluídas</span>
          <strong className="stat-value">{p.completed_count}</strong>
        </div>
        <div className="stat-card">
          <span>Início</span>
          <strong className="stat-value small-value">
            {date(p.start_date)}
          </strong>
        </div>
        <div className="stat-card">
          <span>Conclusão prevista</span>
          <strong className="stat-value small-value">{date(p.end_date)}</strong>
        </div>
      </div>
      <section className="panel">
        <h2>O próximo passo está no quadro</h2>
        <p className="muted">
          Acompanhe tarefas, distribua responsabilidades e mova o trabalho entre
          as etapas.
        </p>
        <Button asChild>
          <Link to={`/projects/${id}/board`}>Ir para o quadro</Link>
        </Button>
      </section>
      {manage && (
        <section className="panel danger-zone">
          <h2>Gerenciar projeto</h2>
          <div className="inline-actions">
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await patch(`/projects/${id}/`, { archived: !p.archived });
                  await client.invalidateQueries();
                  toast.success(
                    p.archived ? "Projeto restaurado" : "Projeto arquivado",
                  );
                } catch (e) {
                  toast.error((e as Error).message);
                }
              }}
            >
              <Archive size={16} />
              {p.archived ? "Restaurar" : "Arquivar"}
            </Button>
            <Button variant="destructive" onClick={() => setRemove(true)}>
              <Trash2 size={16} />
              Excluir projeto
            </Button>
          </div>
        </section>
      )}
      <Modal open={edit} onOpenChange={setEdit} title="Editar projeto">
        <ProjectForm project={p} onDone={() => setEdit(false)} />
      </Modal>
      <Modal
        open={remove}
        onOpenChange={setRemove}
        title="Excluir este projeto?"
      >
        <p>
          As tarefas e os dados relacionados serão excluídos. Esta ação não pode
          ser desfeita.
        </p>
        <div className="form-actions">
          <Button variant="outline" onClick={() => setRemove(false)}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              try {
                await api(`/projects/${id}/`, { method: "DELETE" });
                await client.invalidateQueries();
                navigate("/projects");
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          >
            Excluir definitivamente
          </Button>
        </div>
      </Modal>
    </>
  );
}

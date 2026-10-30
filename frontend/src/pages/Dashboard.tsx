import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  Clock3,
  FolderKanban,
  Plus,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useSession } from "../context";
import { api } from "../lib/api";
import type { Analytics, Page, Project, Task } from "../lib/types";
import { date, priorityName } from "../lib/utils";
import { Button } from "../components/ui/button";
import { Empty, ErrorState, Loading } from "../components/common";
export function Dashboard() {
  const { user, org, orgsLoading, orgsError } = useSession();
  const query = useQuery({
    queryKey: ["analytics", org?.id],
    queryFn: () => api<Analytics>(`/analytics/?organization=${org!.id}`),
    enabled: !!org,
  });
  const projects = useQuery({
    queryKey: ["recent-projects", org?.id],
    queryFn: () =>
      api<Page<Project>>(
        `/projects/?organization=${org!.id}&archived=false&ordering=-created_at`,
      ),
    enabled: !!org,
  });
  const tasks = useQuery({
    queryKey: ["my-tasks", org?.id, user?.id],
    queryFn: () =>
      api<Page<Task>>(
        `/tasks/?project__organization=${org!.id}&assignee=${user!.id}&completed=false&ordering=due_date`,
      ),
    enabled: !!org && !!user,
  });
  if (orgsLoading) return <Loading />;
  if (orgsError) return <ErrorState error={orgsError} />;
  if (!org)
    return (
      <Empty
        title="Seu trabalho, em um só lugar"
        description="Crie uma organização para reunir sua equipe e começar seus projetos."
        action={
          <Button asChild>
            <Link to="/organizations">
              <Plus size={16} />
              Criar organização
            </Link>
          </Button>
        }
      />
    );
  if (query.isLoading) return <Loading />;
  if (query.error)
    return <ErrorState error={query.error} retry={() => query.refetch()} />;
  const a = query.data!;
  const cards = [
    {
      name: "Projetos ativos",
      value: a.active_projects,
      icon: FolderKanban,
      color: "purple",
      detail: "Projetos em movimento",
    },
    {
      name: "Tarefas concluídas",
      value: a.completed_tasks,
      icon: CheckCheck,
      color: "green",
      detail: `de ${a.total_tasks} tarefas no workspace`,
    },
    {
      name: "Tarefas atrasadas",
      value: a.overdue_tasks,
      icon: TriangleAlert,
      color: "orange",
      detail: "Precisam da sua atenção",
    },
    {
      name: "Tempo médio de entrega",
      value: `${a.average_completion_hours}h`,
      icon: Clock3,
      color: "blue",
      detail: "Da criação até a conclusão",
    },
  ];
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">SEU DIA, COM MAIS CLAREZA</div>
          <h1>
            Olá, {user?.name.split(" ")[0]} <span className="wave">✦</span>
          </h1>
          <p>Acompanhe o que importa e mantenha o trabalho em movimento.</p>
        </div>
        <Button asChild>
          <Link to="/projects?new=1">
            <Plus size={17} />
            Novo projeto
          </Link>
        </Button>
      </div>
      <div className="overview-banner">
        <span className="banner-icon">
          <Sparkles size={21} />
        </span>
        <div>
          <strong>Uma visão de tudo. Foco no que vem a seguir.</strong>
          <p>
            {a.total_tasks
              ? `${a.completed_tasks} entregas concluídas no workspace ${org.name}. Continue construindo.`
              : "Seu workspace está pronto. Crie um projeto para dar o primeiro passo."}
          </p>
        </div>
        <span className="workspace-badge">{org.name}</span>
      </div>
      <div className="stat-grid">
        {cards.map((card) => (
          <div className="stat-card" key={card.name}>
            <div className="stat-title">
              <span>{card.name}</span>
              <span className={`stat-icon ${card.color}`}>
                <card.icon size={18} />
              </span>
            </div>
            <strong className="stat-value">{card.value}</strong>
            <small>
              <span className={card.color}>
                {card.name === "Tarefas atrasadas" ? (
                  <ArrowDownRight size={13} />
                ) : (
                  <ArrowUpRight size={13} />
                )}
              </span>
              {card.detail}
            </small>
          </div>
        ))}
      </div>
      <div className="chart-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Ritmo de entregas</h2>
              <p>Tarefas concluídas por semana</p>
            </div>
            <span className="pill">Últimas 8 semanas</span>
          </div>
          {a.weekly_productivity.length ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={a.weekly_productivity}>
                  <defs>
                    <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor="#7864e9"
                        stopOpacity={0.25}
                      />
                      <stop offset="100%" stopColor="#7864e9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="4 4" />
                  <XAxis
                    dataKey="week"
                    tickFormatter={date}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    width={30}
                  />
                  <Tooltip labelFormatter={(v) => date(String(v))} />
                  <Area
                    type="monotone"
                    dataKey="count"
                    name="Entregas"
                    stroke="#7864e9"
                    strokeWidth={3}
                    fill="url(#area)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty
              title="Seu ritmo aparece aqui"
              description="Conclua tarefas para acompanhar a evolução das entregas."
            />
          )}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Trabalho em andamento</h2>
              <p>Distribuição por etapa de execução</p>
            </div>
            <span className="tiny-dot" />
          </div>
          {a.bottlenecks.length ? (
            <div className="chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart layout="vertical" data={a.bottlenecks}>
                  <CartesianGrid horizontal={false} strokeDasharray="4 4" />
                  <XAxis type="number" allowDecimals={false} hide />
                  <YAxis
                    type="category"
                    dataKey="column__name"
                    width={105}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip />
                  <Bar
                    dataKey="count"
                    name="Tarefas"
                    fill="#8e80e8"
                    radius={[0, 5, 5, 0]}
                    barSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty
              title="Nenhuma tarefa pendente"
              description="As etapas do Kanban aparecerão aqui."
            />
          )}
        </section>
      </div>
      <div className="chart-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Projetos recentes</h2>
              <p>Da ideia à próxima entrega</p>
            </div>
            <Link className="text-link" to="/projects">
              Ver todos
              <ArrowRight size={15} />
            </Link>
          </div>
          {projects.error ? (
            <ErrorState error={projects.error} />
          ) : projects.data?.results.length ? (
            <div className="project-list">
              {projects.data.results.slice(0, 4).map((p, i) => (
                <Link
                  key={p.id}
                  to={`/projects/${p.id}`}
                  className="project-row"
                >
                  <span className={`project-icon tone-${i % 3}`}>
                    <FolderKanban size={19} />
                  </span>
                  <div>
                    <strong>{p.name}</strong>
                    <small>
                      {p.completed_count}/{p.task_count} tarefas concluídas
                    </small>
                  </div>
                  <div className="mini-progress">
                    <span
                      style={{
                        width: `${p.task_count ? (p.completed_count / p.task_count) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  <Chevron />
                </Link>
              ))}
            </div>
          ) : (
            <Empty
              title="Seu primeiro projeto está por vir"
              action={
                <Link to="/projects" className="text-link">
                  Criar projeto
                  <ArrowRight size={15} />
                </Link>
              }
            />
          )}
        </section>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Minhas próximas tarefas</h2>
              <p>Um passo de cada vez</p>
            </div>
            <span className="pill">{tasks.data?.count || 0} atribuídas</span>
          </div>
          {tasks.error ? (
            <ErrorState error={tasks.error} />
          ) : tasks.data?.results.length ? (
            <div className="task-list">
              {tasks.data.results
                .filter((t) => !t.completed_at)
                .slice(0, 4)
                .map((t) => (
                  <Link key={t.id} to={`/tasks/${t.id}`} className="task-row">
                    <span className="task-check" />
                    <div>
                      <strong>{t.title}</strong>
                      <small>{date(t.due_date)}</small>
                    </div>
                    <span className={`priority ${t.priority.toLowerCase()}`}>
                      {priorityName[t.priority]}
                    </span>
                  </Link>
                ))}
            </div>
          ) : (
            <Empty
              title="Sua agenda está livre"
              description="As tarefas atribuídas a você aparecerão aqui."
            />
          )}
        </section>
      </div>
      <section className="panel distribution">
        <div className="panel-heading">
          <div>
            <h2>Distribuição por responsável</h2>
            <p>Visibilidade para equilibrar a carga da equipe</p>
          </div>
        </div>
        <div className="assignee-list">
          {a.by_assignee.length ? (
            a.by_assignee.map((item) => (
              <div key={item.assignee__name || "none"}>
                <span className="avatar small">
                  {item.assignee__name?.slice(0, 2).toUpperCase() || "–"}
                </span>
                <span>{item.assignee__name || "Sem responsável"}</span>
                <strong>{item.count} tarefas</strong>
              </div>
            ))
          ) : (
            <p className="muted">
              Crie tarefas para acompanhar a distribuição.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
function Chevron() {
  return <ArrowRight size={16} className="muted" />;
}

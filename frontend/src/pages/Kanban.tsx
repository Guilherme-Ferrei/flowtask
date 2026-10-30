import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDroppable,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCheck,
  GripVertical,
  Plus,
  Search,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { api, post, patch } from "../lib/api";
import type { Board, Column, Member, Project, Task } from "../lib/types";
import { date, priorityName } from "../lib/utils";
import { useSession } from "../context";
import { Button } from "../components/ui/button";
import { Modal } from "../components/ui/dialog";
import { Empty, ErrorState, Loading } from "../components/common";
export function TaskForm({
  project,
  column,
  onDone,
}: {
  project: Project;
  column: string;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const client = useQueryClient();
  const members = useQuery({
    queryKey: ["members", project.organization],
    queryFn: () =>
      api<Member[]>(`/organizations/${project.organization}/members/`),
  });
  return (
    <form
      className="form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        setBusy(true);
        try {
          await post("/tasks/", {
            ...data,
            project: project.id,
            column,
            assignee: data.assignee || null,
            due_date: data.due_date || null,
          });
          await client.invalidateQueries();
          toast.success("Tarefa criada");
          onDone();
        } catch (error) {
          toast.error((error as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="span-2">
        Título
        <input
          name="title"
          required
          maxLength={200}
          autoFocus
          placeholder="O que precisa ser feito?"
        />
      </label>
      <label className="span-2">
        Descrição
        <textarea name="description" rows={3} />
      </label>
      <label>
        Responsável
        <select name="assignee">
          <option value="">Sem responsável</option>
          {members.data?.map((m) => (
            <option value={m.user.id} key={m.id}>
              {m.user.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Prioridade
        <select name="priority" defaultValue="MEDIUM">
          {Object.entries(priorityName).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label>
        Prazo
        <input name="due_date" type="date" />
      </label>
      <div className="form-actions span-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button disabled={busy}>Criar tarefa</Button>
      </div>
    </form>
  );
}
function SortableTask({
  task,
  onQuickMove,
  canMove,
}: {
  task: Task;
  onQuickMove: () => void;
  canMove: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id, disabled: !canMove });
  return (
    <article
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.45 : 1,
      }}
      className="kanban-card"
    >
      <div className="kanban-card-top">
        <span className={`priority ${task.priority.toLowerCase()}`}>
          {priorityName[task.priority]}
        </span>
        <button
          aria-label={`Arrastar ${task.title}`}
          className="drag-handle"
          {...attributes}
          {...listeners}
        >
          <GripVertical size={16} />
        </button>
      </div>
      <Link to={`/tasks/${task.id}`} className="task-title">
        {task.title}
      </Link>
      {task.description && <p>{task.description.slice(0, 110)}</p>}
      <div className="label-list">
        {task.label_details.map((l) => (
          <span
            key={l.id}
            style={{ color: l.color, background: `${l.color}18` }}
          >
            {l.name}
          </span>
        ))}
      </div>
      <div className="kanban-card-footer">
        <span
          className={
            task.due_date &&
            !task.completed_at &&
            task.due_date < new Date().toISOString().slice(0, 10)
              ? "overdue"
              : ""
          }
        >
          <CalendarDays size={13} />
          {date(task.due_date)}
        </span>
        <div>
          {task.checklist_count > 0 && (
            <span>
              <CheckCheck size={13} />
              {task.checklist_count}
            </span>
          )}
          <span
            className="avatar tiny"
            title={task.assignee_name || "Sem responsável"}
          >
            {task.assignee_name?.slice(0, 2).toUpperCase() || "–"}
          </span>
          {canMove && (
            <button
              className="icon-button"
              aria-label={`Avançar ${task.title}`}
              onClick={onQuickMove}
            >
              <ArrowRight size={14} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
function BoardColumn({
  column,
  tasks,
  children,
  onAdd,
}: {
  column: Column;
  tasks: Task[];
  children: React.ReactNode;
  onAdd: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  return (
    <section
      ref={setNodeRef}
      className={`kanban-column ${isOver ? "drop-over" : ""}`}
    >
      <div className="column-heading">
        <span className={`column-dot ${column.done ? "done" : ""}`} />
        <h2>{column.name}</h2>
        <span className="column-count">{tasks.length}</span>
        <button
          aria-label={`Adicionar tarefa em ${column.name}`}
          onClick={onAdd}
          className="icon-button"
        >
          <Plus size={17} />
        </button>
      </div>
      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="column-tasks">{children}</div>
      </SortableContext>
      <button className="add-task" onClick={onAdd}>
        <Plus size={16} />
        Adicionar tarefa
      </button>
    </section>
  );
}
export function Kanban() {
  const { id } = useParams();
  const { orgs } = useSession();
  const [newColumn, setNewColumn] = useState("");
  const [settings, setSettings] = useState(false);
  const [search, setSearch] = useState("");
  const [priority, setPriority] = useState("");
  const [moving, setMoving] = useState(false);
  const client = useQueryClient();
  const project = useQuery({
    queryKey: ["project", id],
    queryFn: () => api<Project>(`/projects/${id}/`),
  });
  const board = useQuery({
    queryKey: ["board", id],
    queryFn: () => api<Board>(`/projects/${id}/board/`),
    refetchInterval: 20000,
  });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  if (project.isLoading || board.isLoading) return <Loading />;
  if (project.error || board.error)
    return <ErrorState error={(project.error || board.error)!} />;
  const p = project.data!;
  const b = board.data!;
  const manage = orgs.find((o) => o.id === p.organization)?.role !== "MEMBER";
  const move = async (task: Task, column: string, position: number) => {
    if (moving) return;
    setMoving(true);
    try {
      await post(`/tasks/${task.id}/move/`, {
        column,
        position,
        version: task.version,
        board_version: b.version,
      });
      await client.invalidateQueries();
      toast.success("Quadro atualizado");
    } catch (error) {
      toast.error((error as Error).message);
      await board.refetch();
    } finally {
      setMoving(false);
    }
  };
  const dragEnd = (event: DragEndEvent) => {
    if (!event.over || event.active.id === event.over.id) return;
    const task = b.tasks.find((t) => t.id === event.active.id);
    const target = b.tasks.find((t) => t.id === event.over!.id);
    const column = target?.column || String(event.over.id);
    if (!task || !b.columns.some((c) => c.id === column)) return;
    const destination = b.tasks.filter(
      (t) => t.column === column && t.id !== task.id,
    );
    const index = target
      ? destination.findIndex((t) => t.id === target.id)
      : destination.length;
    void move(task, column, Math.max(index, 0));
  };
  return (
    <>
      <Link to={`/projects/${id}`} className="back-link">
        <ArrowLeft size={16} />
        Detalhes do projeto
      </Link>
      <div className="page-heading">
        <div>
          <div className="eyebrow">QUADRO DO PROJETO</div>
          <h1>{p.name}</h1>
          <p>
            Arraste uma tarefa para avançar. Cada movimento fica registrado.
          </p>
        </div>
        <div className="inline-actions">
          {manage && (
            <Button variant="outline" onClick={() => setSettings(true)}>
              <Settings2 size={16} />
              Colunas
            </Button>
          )}
          <Button
            disabled={p.archived || !b.columns.length}
            onClick={() => setNewColumn(b.columns[0].id)}
          >
            <Plus size={16} />
            Nova tarefa
          </Button>
        </div>
      </div>
      {p.archived && (
        <p className="notice">
          Este projeto está arquivado. Restaure-o para criar ou mover tarefas.
        </p>
      )}
      <div className="board-toolbar">
        <div className="tabs">
          <span className="active">Quadro Kanban</span>
          <span>{b.tasks.length} tarefas</span>
        </div>
        <div className="inline-actions">
          <label className="search-input">
            <Search size={16} />
            <input
              aria-label="Buscar tarefa"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar tarefa…"
            />
          </label>
          <select
            aria-label="Filtrar prioridade"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          >
            <option value="">Todas as prioridades</option>
            {Object.entries(priorityName).map(([v, n]) => (
              <option value={v} key={v}>
                {n}
              </option>
            ))}
          </select>
        </div>
      </div>
      <DndContext sensors={sensors} onDragEnd={dragEnd}>
        <div className="kanban-board">
          {b.columns.map((c, i) => {
            const tasks = b.tasks.filter(
              (t) =>
                t.column === c.id &&
                t.title
                  .toLocaleLowerCase()
                  .includes(search.toLocaleLowerCase()) &&
                (!priority || t.priority === priority),
            );
            return (
              <BoardColumn
                column={c}
                tasks={tasks}
                key={c.id}
                onAdd={() => !p.archived && setNewColumn(c.id)}
              >
                {tasks.map((t) => (
                  <SortableTask
                    key={t.id}
                    task={t}
                    canMove={!p.archived && !moving}
                    onQuickMove={() => {
                      const target = b.columns[(i + 1) % b.columns.length];
                      void move(
                        t,
                        target.id,
                        b.tasks.filter(
                          (x) => x.column === target.id && x.id !== t.id,
                        ).length,
                      );
                    }}
                  />
                ))}
              </BoardColumn>
            );
          })}
        </div>
      </DndContext>
      {!b.tasks.length && (
        <Empty
          title="Um quadro em branco. Muitas possibilidades."
          description="Crie sua primeira tarefa e coloque o projeto em movimento."
        />
      )}
      <Modal
        open={!!newColumn}
        onOpenChange={() => setNewColumn("")}
        title="Nova tarefa"
      >
        {newColumn && (
          <TaskForm
            project={p}
            column={newColumn}
            onDone={() => setNewColumn("")}
          />
        )}
      </Modal>
      <Modal
        open={settings}
        onOpenChange={setSettings}
        title="Etapas do Kanban"
      >
        <p className="muted">
          Colunas vazias podem ser removidas. Use as setas para reorganizar.
        </p>
        <div className="column-settings">
          {b.columns.map((c, i) => (
            <div key={c.id}>
              <input
                aria-label={`Nome da coluna ${i + 1}`}
                defaultValue={c.name}
                onBlur={async (e) => {
                  if (e.target.value !== c.name) {
                    try {
                      await patch(`/columns/${c.id}/`, {
                        name: e.target.value,
                      });
                      await client.invalidateQueries();
                    } catch (error) {
                      toast.error((error as Error).message);
                    }
                  }
                }}
              />
              <label className="inline-checkbox">
                <input
                  type="checkbox"
                  checked={c.done}
                  onChange={async (e) => {
                    try {
                      await patch(`/columns/${c.id}/`, {
                        done: e.target.checked,
                      });
                      await client.invalidateQueries();
                    } catch (error) {
                      toast.error((error as Error).message);
                    }
                  }}
                />
                Conclusão
              </label>
              <Button
                variant="ghost"
                size="sm"
                disabled={i === 0}
                aria-label={`Mover ${c.name} para esquerda`}
                onClick={async () => {
                  const ids = b.columns.map((x) => x.id);
                  [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
                  try {
                    await post(`/projects/${id}/reorder-columns/`, {
                      ids,
                      version: b.version,
                    });
                    await client.invalidateQueries();
                  } catch (error) {
                    toast.error((error as Error).message);
                  }
                }}
              >
                ←
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Excluir coluna ${c.name}`}
                onClick={async () => {
                  try {
                    await api(`/columns/${c.id}/`, { method: "DELETE" });
                    await client.invalidateQueries();
                  } catch (error) {
                    toast.error((error as Error).message);
                  }
                }}
              >
                ×
              </Button>
            </div>
          ))}
        </div>
        <form
          className="inline-actions"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            try {
              await post("/columns/", {
                project: id,
                name: new FormData(form).get("name"),
              });
              form.reset();
              await client.invalidateQueries();
            } catch (error) {
              toast.error((error as Error).message);
            }
          }}
        >
          <input
            name="name"
            placeholder="Nome da nova etapa"
            required
            maxLength={80}
          />
          <Button>
            <Plus size={16} />
            Adicionar
          </Button>
        </form>
      </Modal>
    </>
  );
}

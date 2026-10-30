export type Page<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};
export type User = { id: string; name: string; email: string };
export type Org = {
  id: string;
  name: string;
  description: string;
  role: "ADMIN" | "MANAGER" | "MEMBER";
  member_count: number;
};
export type Member = {
  id: number;
  user: User;
  role: Org["role"];
  organization: string;
};
export type Project = {
  id: string;
  organization: string;
  name: string;
  description: string;
  priority: string;
  status: string;
  archived: boolean;
  owner: string | null;
  participants: string[];
  start_date: string | null;
  end_date: string | null;
  board_version: number;
  task_count: number;
  completed_count: number;
};
export type Column = {
  id: string;
  project: string;
  name: string;
  position: number;
  done: boolean;
};
export type Label = {
  id: string;
  organization: string;
  name: string;
  color: string;
};
export type Task = {
  id: string;
  project: string;
  column: string;
  title: string;
  description: string;
  assignee: string | null;
  assignee_name: string | null;
  priority: string;
  due_date: string | null;
  position: number;
  version: number;
  completed_at: string | null;
  labels: string[];
  label_details: Label[];
  dependencies: string[];
  checklist_count: number;
};
export type Board = { version: number; columns: Column[]; tasks: Task[] };
export type Notice = {
  id: string;
  organization: string;
  task: string | null;
  message: string;
  kind: string;
  read_at: string | null;
  created_at: string;
};
export type Analytics = {
  active_projects: number;
  total_tasks: number;
  completed_tasks: number;
  overdue_tasks: number;
  average_completion_hours: number;
  weekly_productivity: { week: string; count: number }[];
  by_assignee: {
    assignee_id: string | null;
    assignee__name: string | null;
    count: number;
  }[];
  bottlenecks: { column__name: string; count: number }[];
};

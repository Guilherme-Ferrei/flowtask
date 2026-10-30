import { FolderOpen, RefreshCw } from "lucide-react";
import { Button } from "./ui/button";
export function Loading() {
  return (
    <div aria-label="Carregando" className="skeleton-grid">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}
export function Empty({
  title = "Tudo pronto para começar",
  description = "Crie seu primeiro item para organizar o trabalho.",
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <FolderOpen />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function ErrorState({
  error,
  retry,
}: {
  error: Error;
  retry?: () => void;
}) {
  return (
    <div className="error-state" role="alert">
      <h3>Não foi possível carregar</h3>
      <p>{error.message}</p>
      {retry && (
        <Button variant="outline" onClick={retry}>
          <RefreshCw size={16} />
          Tentar novamente
        </Button>
      )}
    </div>
  );
}
export function Pagination({
  page,
  count,
  onChange,
}: {
  page: number;
  count: number;
  onChange: (page: number) => void;
}) {
  return count > 20 ? (
    <div className="pagination">
      <span>
        {count} resultados · Página {page} de {Math.ceil(count / 20)}
      </span>
      <Button
        variant="outline"
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
      >
        Anterior
      </Button>
      <Button
        variant="outline"
        disabled={page * 20 >= count}
        onClick={() => onChange(page + 1)}
      >
        Próxima
      </Button>
    </div>
  ) : null;
}

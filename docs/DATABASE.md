# Banco de dados

PostgreSQL 17. O schema é versionado nas migrações Django de `backend/core/migrations/`. Não execute `makemigrations` em produção; aplique arquivos revisados usando `migrate`.

```mermaid
erDiagram
    users ||--o{ organization_members : participa
    organizations ||--o{ organization_members : possui
    organizations ||--o{ invitations : convida
    organizations ||--o{ projects : organiza
    projects ||--o{ project_members : inclui
    projects ||--o{ task_columns : define
    projects ||--o{ tasks : possui
    task_columns ||--o{ tasks : posiciona
    tasks ||--o{ subtasks : divide
    tasks ||--o{ task_comments : conversa
    tasks ||--o{ task_attachments : anexa
    tasks ||--o{ activity_logs : registra
    tasks ||--o{ task_label_relations : classifica
    task_labels ||--o{ task_label_relations : aplica
    tasks ||--o{ task_dependencies : depende
    users ||--o{ notifications : recebe
```

## Integridade

- E-mail único normalizado para minúsculas; hash de senha Django; identificadores UUID.
- Membership única por organização/usuário. Cada organização mantém ao menos um administrador pela regra transacional da API.
- Datas de projeto possuem check constraint: conclusão não precede início.
- Colunas têm ordem única por projeto com restrição adiada até o commit, permitindo reordenação transacional.
- Tarefas referenciam projeto, coluna e responsável. O serviço valida pertencimento da coluna ao projeto e de etiquetas/responsáveis à organização.
- Dependências são relações direcionadas entre tarefas, com validação de projeto e ciclos no serviço.
- Exclusão de colunas com tarefas é bloqueada por PROTECT. Exclusão de projeto remove tarefas antes das colunas em uma transação.
- Comentários e histórico preservam referências aos autores. Usuários não possuem endpoint de exclusão.
- Notificações de prazo têm unique constraint condicional para evitar repetição por usuário/tarefa/tipo.
- Índices em FKs, prazo da tarefa, projeto/coluna/posição e usuário/data de notificação.
- Tokens refresh usam tabelas oficiais de outstanding/blacklisted tokens do SimpleJWT. A versão de sessão no usuário revoga tokens imediatamente.

As tabelas intermediárias de participantes, etiquetas e dependências são gerenciadas pelo ORM. Subtarefas são os itens de checklist, com título e estado de conclusão.

## Dados demonstrativos

`seed_demo` é uma carga opcional, transacional e idempotente; não é uma migração obrigatória. As senhas vêm de `DEMO_PASSWORD`. O script não modifica contas preexistentes nem expõe senhas nos logs.

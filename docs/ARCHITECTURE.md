# Arquitetura

FlowTask usa um monólito modular Django com API REST e um cliente React separado. Isso mantém transações de autorização, tarefas, histórico e notificações no mesmo banco, evitando consistência eventual nessa primeira versão.

```mermaid
flowchart LR
    Browser[Navegador React] --> Nginx[Nginx SPA e proxy]
    Nginx --> API[Django REST Framework]
    API --> Auth[JWT e autorização por organização]
    API --> Services[Serviços de tarefas e Kanban]
    Services --> PG[(PostgreSQL)]
    API --> Mail[Mailpit SMTP local]
    API --> Files[Volume privado de anexos]
    Scheduler[Worker de prazos] --> PG
```

## Backend

`models.py` define persistência; `serializers.py` valida entradas e relacionamentos; `permissions.py` centraliza papéis; `services.py` contém operações transacionais; `views.py` expõe recursos. As rotas não confiam em um organization_id enviado pelo cliente: querysets exigem membership do usuário autenticado e as gravações validam todos os relacionamentos.

Uma organização é o limite de isolamento. Administradores gerenciam organização, membros e convites. Administradores e gerentes gerenciam projetos, etiquetas e colunas. Membros podem colaborar em tarefas de sua organização. Participantes de projeto organizam responsabilidades e notificações; não restringem leitura dentro da mesma organização.

## Concorrência

O Kanban adquire `SELECT FOR UPDATE` no projeto, verifica `board_version` e a versão da tarefa e atualiza posições e conclusão em transação. Uma versão obsoleta retorna 409 e o cliente recarrega o quadro. Tarefas concluídas não podem depender de trabalho pendente; o grafo de dependências é validado contra ciclos.

## Frontend

React Router organiza páginas; TanStack Query controla cache e invalidação; React Hook Form e Zod validam autenticação e projetos; dnd-kit fornece arraste com teclado; Recharts recebe agregações reais. Componentes Button e Dialog seguem os padrões shadcn com Radix, CVA e tokens CSS. A interface usa CSS responsivo junto ao pipeline Tailwind.

O token de acesso permanece em memória. O refresh é guardado em sessionStorage, rotacionado ao renovar e compartilhado entre requisições simultâneas por uma promessa única. O cliente limpa todo o cache ao encerrar sessão. Modo escuro e organização ativa são preferências locais.

## Limites operacionais

Esta versão usa polling do quadro (20 s) e notificações (30 s), não WebSockets. E-mails são síncronos via SMTP local. Rate limiting e consumo de refresh usam locks compartilhados no PostgreSQL. Arquivos ficam em volume privado e só são entregues por endpoint autenticado.

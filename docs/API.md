# API REST

Base: `/api/`. UUIDs identificam recursos. Use `Authorization: Bearer <access>` nas rotas protegidas. O esquema é servido em `/api/schema/`, e o Swagger em `/api/docs/`.

## Autenticação

| Método | Rota | Entrada / comportamento |
|---|---|---|
| POST | auth/register/ | name, email, password; senha mínima de 10 caracteres |
| POST | auth/login/ | email, password; retorna access e refresh |
| POST | auth/refresh/ | refresh; retorna par rotacionado; token anterior é bloqueado |
| POST | auth/logout/ | revoga todas as sessões da conta |
| GET/PATCH | auth/me/ | perfil; alteração de name |
| POST | auth/change-password/ | old_password, new_password; revoga sessões |
| POST | auth/recovery/ | email; resposta neutra para evitar enumeração |
| POST | auth/reset-password/ | uid, token, password; link de uso único |

## Recursos

| Recurso | Operações / ações |
|---|---|
| organizations/ | GET, POST; detalhe GET/PATCH; exclusão indisponível |
| organizations/{id}/members/ | GET lista de membros |
| organizations/{id}/members/{member}/ | PATCH role ou DELETE; somente admin |
| organizations/{id}/invite/ | POST email e role MEMBER/MANAGER; e-mail SMTP |
| invitations/accept/ | POST token; e-mail autenticado deve corresponder |
| projects/ | GET, POST; detalhe GET/PATCH/DELETE |
| projects/{id}/board/ | GET version, columns, tasks |
| projects/{id}/reorder-columns/ | POST ids e version |
| columns/ | GET, POST; detalhe GET/PATCH/DELETE; somente admin/gerente |
| tasks/ | GET, POST; detalhe GET/PATCH/DELETE |
| tasks/{id}/move/ | POST column, position, version, board_version |
| tasks/{id}/dependencies/ | PUT ids; mesmo projeto e sem ciclos |
| tasks/{id}/checklist/ | GET/POST title, done |
| tasks/{id}/checklist/{item}/ | PATCH/DELETE |
| tasks/{id}/comments/ | GET paginado, POST body |
| tasks/{id}/history/ | GET paginado, somente leitura |
| tasks/{id}/attachments/ | GET lista, POST multipart file |
| tasks/{id}/attachments/{attachment}/ | GET download autenticado ou DELETE |
| labels/ | GET, POST; detalhe GET/PATCH/DELETE |
| notifications/ | GET lista/detalhe somente do usuário |
| notifications/{id}/read/ | POST |
| notifications/read-all/ | POST |
| analytics/?organization={id} | GET indicadores calculados no banco |
| health/ | GET público; verifica banco |

## Exemplos

Criar tarefa: `POST /api/tasks/`

```json
{"project":"<uuid>","column":"<uuid>","title":"Revisar lançamento","priority":"HIGH","assignee":null,"due_date":"2026-11-15"}
```

Editar tarefa exige a versão atual no payload, por exemplo `{"version":0,"title":"Novo título"}`. A coluna só pode ser alterada por `move/`. Alterações concorrentes retornam 409. Uma tarefa concluída possui `completed_at`, derivado da coluna configurada como conclusão.

## Paginação, filtros e erros

Listagens retornam `{count,next,previous,results}`, com 20 itens por página (`?page=2`). Membros, checklist e anexos retornam listas. O quadro retorna todas as tarefas do projeto para manter a ordenação consistente.

- Projetos: `organization`, `archived`, `status`, `priority`, `search`, `ordering`.
- Tarefas: `project`, `project__organization`, `column`, `assignee`, `priority`, `completed=true/false`, `search`, `ordering`.
- Etiquetas/notificações: `organization`. Colunas: `project`.
- 400 validação, 401 sessão inválida, 403 papel insuficiente, 404 recurso inacessível, 409 conflito, 429 limite de autenticação.

Prioridades: LOW, MEDIUM, HIGH, URGENT. Status de projetos: PLANNED, ACTIVE, COMPLETED, ON_HOLD. Status de tarefas é a coluna, configurável por projeto.

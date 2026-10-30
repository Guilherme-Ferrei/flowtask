# FlowTask

Uma plataforma de gestão de projetos e tarefas para equipes que precisam transformar planos em entregas. Monorepositório com **React + TypeScript + Vite**, **Django REST Framework** e **PostgreSQL**.

## Começar com Docker

Pré-requisitos: Docker Desktop ou Docker Engine com Compose v2.

```sh
cp .env.example .env
# Edite .env e gere DJANGO_SECRET_KEY e POSTGRES_PASSWORD aleatórios.
docker compose up --build
```

- Aplicação: [localhost:8080](http://localhost:8080)
- Caixa de e-mail local: [localhost:8025](http://localhost:8025)
- Swagger: [localhost:8080/api/docs/](http://localhost:8080/api/docs/) — use Authorize com JWT para executar rotas protegidas
- Saúde: `/api/health/`

Cadastre sua conta, crie uma organização, convide a equipe e abra seu primeiro projeto. O banco e os anexos persistem em volumes Docker. Os serviços de banco e API não expõem portas ao host no Compose.

## Demonstração com dados sintéticos

No `.env`, defina `DEMO_ENABLED=true` e uma `DEMO_PASSWORD` exclusiva com pelo menos 12 caracteres. O primeiro início cria `demo@flowtask.local`, três projetos e tarefas distribuídas no Kanban. O comando é idempotente e não altera uma conta existente. Dados demonstrativos são registros reais do PostgreSQL; as telas não usam mocks ou estatísticas fixas.

```sh
docker compose exec backend python manage.py seed_demo
```

## Desenvolvimento sem Docker

Requisitos: Python 3.13, Node.js 24 com npm e PostgreSQL 17.

```sh
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows: .venv\Scripts\Activate.ps1
pip install -r backend/requirements-dev.txt
```

Exporte as variáveis da `.env` no shell: Django não lê esse arquivo automaticamente fora do Compose. Configure `POSTGRES_HOST=127.0.0.1`, `POSTGRES_PORT=5432`, `DEBUG=true`, `APP_ORIGIN=http://localhost:5173` e `FRONTEND_URL=http://localhost:5173`. Crie o banco `flowtask` com usuário autorizado a criar o banco de testes.

```sh
cd backend
python manage.py migrate
python manage.py runserver 127.0.0.1:8000
# Outro terminal:
cd frontend
npm ci
npm run dev
```

O Vite encaminha `/api` ao Django. As notificações de prazo são geradas no Compose a cada hora; fora dele, execute ou agende `python manage.py notify_deadlines`.

## Recursos implementados

- Cadastro, login, JWT de curta duração, refresh rotativo, logout com revogação, perfil, alteração e recuperação de senha por e-mail.
- Organizações isoladas, membros, convites de uso único e papéis de administrador, gerente e membro.
- Projetos com participantes, responsável, prioridade, status, datas e arquivamento.
- Tarefas com atribuição, prazos, etiquetas, subtarefas/checklist, comentários, histórico, anexos e dependências sem ciclos.
- Kanban com arraste por mouse ou teclado, avanço acessível por botão, colunas configuráveis, ordem persistida e conflitos HTTP 409.
- Notificações de alterações, atribuições, comentários e prazos. Dashboard calculado a partir do banco.
- Busca, filtros, paginação, estados de carregamento/erro/vazio, formulários e modo escuro responsivo.

## Verificações

```sh
cd backend
ruff check .
python manage.py check
python manage.py makemigrations --check --dry-run
pytest --cov=core

cd ../frontend
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Os testes da API usam PostgreSQL por padrão. `UNIT_TEST_SQLITE=1` ativa explicitamente um modo rápido que não comprova locks e restrições do PostgreSQL. Playwright requer frontend, API e banco em execução; `PLAYWRIGHT_BASE_URL` permite usar o Compose na porta 8080.

## Estrutura

```text
frontend/             React, Vite, componentes Radix/shadcn, testes Vitest/Playwright
backend/config/       Configuração Django, rotas e WSGI
backend/core/         Modelos, autorização, serviços e API
backend/core/migrations/  Migrações versionadas Django
backend/tests/        Testes de API e integração
docs/                 Arquitetura, API, dados, operação e segurança
.github/workflows/    CI com PostgreSQL e teste do Compose
```

As migrações Django substituem Flyway, e pytest/unittest.mock substituem JUnit/Mockito na stack Python solicitada. A CI executa PostgreSQL em serviço real, sem exigir Testcontainers Java.

## Documentação

[Arquitetura](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Banco](docs/DATABASE.md) · [Operação](docs/DEPLOYMENT.md) · [Segurança](docs/SECURITY.md) · [Contribuição](CONTRIBUTING.md) · [Progresso e validações](PROGRESS.md)

Licença [MIT](LICENSE). Não há deploy externo nem merge automático.

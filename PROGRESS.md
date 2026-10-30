# FlowTask — progresso

## Ambiente verificado em 30/10/2026
- Diretório inicialmente vazio; Git 2.53 e Node 24 disponíveis.
- Java, Maven, npm e Docker ausentes do PATH. Ferramentas portáteis em preparação em `.tools` (ignorado).
- Conta GitHub confirmada exclusivamente pela conexão Guilhermesferreis@gmail.com: Guilherme-Ferrei.
- Busca não encontrou repositório flowtask. Conector não oferece criação de repositórios; solicitada criação privada ao proprietário. Sem credenciais solicitadas.
- Branch de desenvolvimento local: feature/initial-fullstack-implementation.

## Stack atualizada pelo proprietário
- React + TypeScript + Vite; Django REST Framework; PostgreSQL.
- Migrações Django e pytest substituem os componentes Java da solicitação inicial.

## Implementado
- Autenticação, recuperação por e-mail, sessões revogáveis e rotação de refresh com lock.
- Rate limiting transacional compartilhado no banco.
- Organizações, membros, convites, RBAC e isolamento entre organizações.
- Projetos, participantes, arquivamento e CRUD de tarefas.
- Kanban ordenável, colunas configuráveis, versões e locks PostgreSQL.
- Etiquetas, dependências sem ciclos, checklist/subtarefas, comentários, histórico e anexos privados.
- Notificações e comando idempotente de prazos; indicadores calculados do banco.
- Todas as páginas React integradas, layout responsivo, tema escuro, estados e formulários.
- Dockerfiles, Compose com PostgreSQL/Mailpit, pipeline CI, documentação e MIT.

## Verificações executadas localmente
- Backend: **20 testes aprovados em PostgreSQL 17.6**, cobertura final **87%**.
- Inclui corridas reais de renovação de refresh e movimento Kanban em duas threads.
- Frontend: **6 testes Vitest/React Testing Library aprovados**.
- Playwright: **2 fluxos aprovados**, incluindo cadastro, organização, projeto, tarefa, Kanban, checklist, comentário, upload, dashboard e logout.
- Build Vite, TypeScript e ESLint aprovados; Ruff e Django check aprovados.
- Migrações sem mudanças pendentes; OpenAPI validado sem avisos nem erros.
- npm audit --omit=dev: nenhuma vulnerabilidade apontada na execução registrada.
- Screenshots desktop/mobile inspecionados; verificação de ausência de overflow em 390px no fluxo Playwright.
- Falha de serialização UUID do checklist encontrada e corrigida; testes reexecutados com sucesso.

## GitHub
- Repositório privado criado em https://github.com/Guilherme-Ferrei/flowtask, sem duplicatas.
- Conexão utilizada nas operações do conector: Guilhermesferreis@gmail.com.
- Branch remota criada: feature/initial-fullstack-implementation.
- Backend e frontend enviados por commits via conector; publicação de infra/documentação e abertura do PR em finalização.
- Nenhum merge ou deploy externo realizado.

## Ferramentas locais e limitação Docker
- npm portátil, ambiente Python com Django/pytest/Ruff e PostgreSQL portátil baixados em `.tools` (ignorado).
- GitHub CLI oficial instalado (2.103.3). Nenhuma credencial solicitada ou exposta.
- Docker Desktop oficial baixado. Instalação para todos os usuários encontrou elevação UAC cancelada.
- Tentativa oficial por usuário identificou o bloqueio concreto: recurso **VirtualMachinePlatform** desativado e WSL ausente. Sua ativação exige administrador e reinicialização do Windows.
- Portanto **Docker Compose não foi executado localmente**. A CI inclui validação real do Compose em Linux; seu resultado será registrado após publicação.
- Nenhuma reinicialização ou alteração de recursos do Windows foi forçada.

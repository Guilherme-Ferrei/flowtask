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
- Regressões adicionais verificadas: IDs de organização inválidos retornam 400; pessoas com nomes iguais permanecem separadas nos indicadores.
- Carga sintética executada duas vezes: segunda execução não alterou dados; comando de prazos gerou 12 notificações reais no banco de demonstração.

## GitHub
- Repositório privado criado em https://github.com/Guilherme-Ferrei/flowtask, sem duplicatas.
- Conexão utilizada nas operações do conector: Guilhermesferreis@gmail.com.
- Branch remota criada: feature/initial-fullstack-implementation.
- Backend, frontend, infra e documentação enviados por commits via conector.
- PR aberto: https://github.com/Guilherme-Ferrei/flowtask/pull/1 (sem merge).
- CI inicial identificou falha no healthcheck Nginx usando localhost/IPv6. Corrigido para loopback IPv4 explícito.
- **CI final aprovada nos três jobs**: backend, frontend e end-to-end com Docker Compose e Playwright.
- Execução: https://github.com/Guilherme-Ferrei/flowtask/actions/runs/41108791502
- Commit de código validado: `ea6a4a087830a7179e94f6d7809dcbd6687309a0`.
- A CI confirmou novamente 20 testes PostgreSQL, cobertura de 87%, 6 testes React e os 2 fluxos Playwright no Compose.
- Alterações finais apenas em documentação não disparam nova pipeline.
- Nenhum merge ou deploy externo realizado.

## Ferramentas locais e limitação Docker
- npm portátil, ambiente Python com Django/pytest/Ruff e PostgreSQL portátil baixados em `.tools` (ignorado).
- GitHub CLI oficial instalado (2.103.3). Nenhuma credencial solicitada ou exposta.
- Instalador oficial do Node.js LTS baixado e iniciado; instalação global ainda aguardava elevação do Windows ao concluir a entrega. Node 24 e npm portáteis foram usados com sucesso nos testes.
- Docker Desktop oficial baixado. Instalação para todos os usuários encontrou elevação UAC cancelada.
- Tentativa oficial por usuário identificou o bloqueio concreto: recurso **VirtualMachinePlatform** desativado e WSL ausente. Sua ativação exige administrador e reinicialização do Windows.
- Portanto **Docker Compose não foi executado localmente no Windows**, mas foi construído, iniciado e aprovado com Playwright na CI Linux.
- Nenhuma reinicialização ou alteração de recursos do Windows foi forçada.

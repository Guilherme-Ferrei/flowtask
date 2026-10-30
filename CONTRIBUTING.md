# Contribuindo

1. Crie uma branch a partir de `main`; não faça desenvolvimento direto na branch principal.
2. Faça commits pequenos com Conventional Commits: `feat:`, `fix:`, `test:`, `docs:`, `chore:`.
3. Execute lint, verificação de tipos, testes da API com PostgreSQL, testes React e build.
4. Para mudanças no modelo, gere e versione migrações com `python manage.py makemigrations`.
5. Abra um PR descrevendo comportamento, validações executadas e limitações. Aguarde revisão; não há merge automático.

Não versione `.env`, uploads, ferramentas locais, banco, tokens ou credenciais. Testes de isolamento devem acompanhar endpoints que acessam dados de organizações. Mudanças no Kanban devem preservar a verificação de versões e o lock do projeto. Não substitua indicadores por números fixos.

# Execução e operação

## Docker Compose

Copie `.env.example` para `.env`, gere segredos aleatórios e execute `docker compose up --build`. O Compose inicia PostgreSQL, Mailpit, Django/Gunicorn, worker de prazos e frontend Nginx. Healthchecks e `depends_on` aguardam o banco e a API. O backend aplica migrações antes de aceitar tráfego. O volume `uploads` é privado.

```sh
docker compose ps
docker compose logs --tail=100 backend
docker compose exec backend python manage.py check
docker compose exec backend python manage.py notify_deadlines
docker compose down
```

`down` preserva os volumes. Não use `down -v` em dados que deseja manter.

## Variáveis

| Variável | Uso |
|---|---|
| DJANGO_SECRET_KEY | Assinatura JWT e tokens Django; obrigatória |
| POSTGRES_DB/USER/PASSWORD/HOST/PORT | Conexão PostgreSQL |
| ALLOWED_HOSTS | Hosts aceitos, separados por vírgula |
| APP_ORIGIN | Origens CORS permitidas, sem curingas |
| FRONTEND_URL | Destino dos links de convite e recuperação |
| DEBUG | False por padrão; não habilitar em produção |
| MAIL_HOST/MAIL_PORT | SMTP local Mailpit, porta 1025 |
| DEMO_ENABLED/DEMO_PASSWORD | Carga sintética opcional |
| UPLOAD_DIRECTORY | Diretório privado dos anexos |

## Execução em servidor

Não houve deploy externo. Antes de expor esta aplicação, configure TLS no proxy, redirecionamento HTTPS, HSTS, backup testado, SMTP de produção e rate limiting compartilhado no proxy ou cache. Mailpit é apenas para desenvolvimento e sua porta de interface fica vinculada a loopback.

Para backups, use `pg_dump` com credenciais fornecidas pelo ambiente e copie o volume de uploads com controle de acesso. Teste a restauração em uma instância separada. Migrações devem ser aplicadas uma vez por release, antes de iniciar múltiplas réplicas.

## CI

GitHub Actions executa lint Python, check e migrações pendentes, pytest contra PostgreSQL 17, lint/typecheck/Vitest/build frontend e um job que sobe o Compose e executa Playwright. Permissões do workflow são somente leitura. Nenhuma etapa publica imagens, faz deploy ou merge.

## Windows local

O desenvolvimento desta sessão usa ferramentas portáteis ignoradas em `.tools` e PostgreSQL em `127.0.0.1:55432`. Esses arquivos e credenciais não fazem parte do repositório. O instalador Docker Desktop pode exigir elevação UAC e WSL2; se a elevação for cancelada, o Compose não pode ser executado até a instalação ser concluída pelo proprietário.

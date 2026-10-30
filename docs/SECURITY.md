# Segurança

## Controles implementados

- Senhas com PBKDF2 do Django e validadores de complexidade; e-mail normalizado e único.
- JWT de acesso com 10 minutos, refresh com 7 dias, rotação e blacklist. Logout, alteração e recuperação de senha incrementam token_version e invalidam sessões anteriores.
- Recuperação com token assinado, expirável e invalidado ao trocar a senha. Resposta pública neutra para e-mail inexistente. Convites guardam somente SHA-256 de tokens aleatórios e são vinculados ao e-mail autenticado.
- Querysets escopados por membership e validação de referências cruzadas. Sem acesso a dados de outra organização por UUID conhecido. Remoção de membro limpa atribuições, participações e notificações da organização.
- Administradores e gerentes gerenciam projetos/colunas/etiquetas. Somente administradores gerenciam organização, convites e membros. Não é permitido remover o último administrador.
- SQL parametrizado pelo ORM, validação DRF, checks e FKs no banco; gravações concorrentes de tarefas e quadro são transacionais.
- Limite de 5 MB por anexo; extensão e conteúdo verificados, nomes de armazenamento aleatórios, diretório privado. Downloads exigem autorização e usam Content-Disposition attachment e nosniff. Executáveis e HTML não são aceitos.
- CORS com lista explícita, ALLOWED_HOSTS, headers de segurança e CSP no frontend Nginx. Nenhum segredo é incluído na imagem frontend.
- A página Swagger tem política CSP própria para carregar a distribuição oficial de jsDelivr; a aplicação principal restringe scripts à própria origem.
- Logs JSON não registram corpos de requisição, senhas ou tokens. `.env`, uploads, banco e ferramentas locais são ignorados pelo Git.

## Limitações que precisam ser consideradas antes de produção

- O refresh no sessionStorage é acessível a JavaScript da mesma origem. A CSP, escape React e ausência de HTML arbitrário reduzem risco, mas uma migração para refresh em cookie HttpOnly com proteção CSRF é indicada para ambientes expostos.
- A rotação de refresh é serializada com lock no registro de token para bloquear reutilização concorrente. Senhas, tokens roubados e dispositivos comprometidos continuam exigindo resposta operacional.
- Rate limiting de autenticação usa contadores transacionais compartilhados no PostgreSQL (10/minuto; recuperação 5/hora), identificados por hash de endereço e janela. O Compose confia no X-Real-IP substituído pelo Nginx porque a API não expõe porta. Mantenha TRUST_PROXY_HEADERS=false quando houver acesso direto à API; nunca confie em headers arbitrários de clientes.
- O upload não inclui antivírus nem sanitização de documentos PDF. Downloads são sempre anexos; adicione varredura se o ambiente exigir.
- Não há MFA, auditoria externa imutável, SSO ou criptografia de arquivos em repouso nesta versão.
- Dados de uma organização são visíveis aos membros dela; participantes não estabelecem ACL de projeto.
- Execute atualização e auditoria de dependências regularmente. Builds usam package-lock.json no frontend.

Não publique vulnerabilidades com dados privados. Relate-as ao proprietário do repositório por um canal privado apropriado.

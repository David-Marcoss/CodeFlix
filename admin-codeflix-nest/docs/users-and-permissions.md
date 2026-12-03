# Usuários e permissões

O Keycloak é a fonte de identidade. A aplicação não armazena cópias de usuários ou senhas: `id` nas respostas é o `sub` do token. A única tabela nova é `auth_rate_limits`, com hashes temporários para limitar tentativas, sem endereços IP ou e-mails em texto.

## Preparação

No Compose da raiz, o container da API executa automaticamente: instalação de dependências → provisionamento do Keycloak → migrations → API. O entrypoint espera até `KEYCLOAK_SETUP_TIMEOUT_SECONDS` (120 segundos por padrão) pelo Keycloak. Se o provisionamento falhar, a API não inicia.

1. Execute `docker compose up -d --build` na raiz. O ambiente de desenvolvimento fornece as variáveis necessárias e inicia também o Mailpit, com mensagens em http://localhost:8025. Não é necessário executar `keycloak:setup` manualmente.
2. Para personalizar o ambiente, use as variáveis de `envs/.env.keycloak.example` exportadas no terminal ou um arquivo passado por `docker compose --env-file <arquivo> up -d --build`. Use segredos próprios fora do ambiente local. O endereço interno da API para Keycloak é `http://keycloak:8080`; `KEYCLOAK_ISSUER` precisa corresponder ao `iss` dos tokens do navegador.
3. No primeiro ambiente, atribua `admin` a um usuário pelo console do Keycloak. Nunca configure `admin` ou `admin-catalog` como perfil padrão, herdado de grupos ou de roles compostas. O script rejeita roles compostas que herdem esses privilégios.

O provisionamento consulta o estado de cada recurso antes de alterá-lo: cria realm, roles, clients, mappers e permissões faltantes e completa os requisitos da integração. Em um ambiente completo, reiniciar resulta em `0 changes`. SMTP já configurado, URLs adicionais de retorno, origens e configurações não relacionadas são preservados. Segredos existentes não são redefinidos: uma divergência entre o segredo do ambiente e o do client interrompe a inicialização com uma mensagem para corrigir a variável. Administradores legados recebem `admin` mantendo `admin-catalog`; somente os recém-migrados têm sessões encerradas. Reinícios seguintes preservam as sessões.

As credenciais `KEYCLOAK_BOOTSTRAP_*` e `SMTP_*` são usadas apenas pelo provisionamento e removidas do ambiente do processo da API pelo entrypoint. No desenvolvimento, o Compose usa credenciais locais de bootstrap e segredos locais fixos; configure os valores de `envs/.env.keycloak.example` para outros ambientes. O SMTP pertence ao realm: um `SMTP_HOST` diferente no ambiente não substitui um servidor já configurado no Keycloak.

A imagem de produção (`Dockerfile.prod`) também utiliza esse entrypoint. Forneça as variáveis de integração, bootstrap e SMTP ao container. Quando o provisionamento for administrado externamente, `KEYCLOAK_AUTO_SETUP=false` desativa a etapa automática. O Compose antigo dentro de `admin-codeflix-nest` mantém seu fluxo anterior; o provisionamento automático está conectado ao Compose da raiz e à imagem de produção.

O comando `npm run keycloak:setup` continua disponível para execução manual com as mesmas variáveis. O endereço `KEYCLOAK_BASE_URL` deve estar acessível ao processo que o executa. O provisionamento deriva `attributes.frontendUrl` de `KEYCLOAK_ISSUER`, mantendo o mesmo emissor nas chamadas do navegador e nas chamadas internas de introspecção pelo Docker. Isso evita respostas `active=false` para um token válido emitido por outro hostname.

O bloqueio distribuído de alterações usa `GET_LOCK` do MySQL; SQLite serve para testes/desenvolvimento em um único processo. Alterações feitas diretamente no console do Keycloak não passam pela proteção do último administrador da API.

A conta de serviço recebe somente `manage-users`, `view-users`, `query-users` e `view-realm`, com os escopos correspondentes. O client de validação de senha é separado e utiliza Direct Access Grants para confirmar a senha atual. A API verifica RS256, JWKS com rotação, `exp`, `nbf`, `iss` e `aud`; também introspecta cada token para observar sessões encerradas e contas bloqueadas. Falhas do provedor retornam `503`, sem liberar acesso.

## Contratos

Todos os endpoints usam o envelope existente `{ data }`; coleções retornam `{ data, meta: { current_page, per_page, last_page, total } }`. Rotas com `204` não retornam corpo.

| Método e rota                | Permissão              | Entrada                                                                                          |
| ---------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------ |
| `GET /users`                 | admin                  | `page`, `per_page` (até 100), `filter`, `sort` (`email`, `first_name`, `created_at`), `sort_dir` |
| `GET /users/:id`             | admin                  | Identificador do Keycloak                                                                        |
| `POST /users`                | admin                  | `first_name`, `last_name?`, `email`, `password`, `role` (`admin` ou `cliente`), `enabled?`       |
| `PATCH /users/:id`           | admin                  | `first_name?`, `last_name?`, `email?`, `role?`, `enabled?`                                       |
| `GET /me`                    | autenticado com perfil | Identidade obtida exclusivamente do token                                                        |
| `PATCH /me`                  | autenticado com perfil | `first_name?`, `last_name?`, `email?`                                                            |
| `PATCH /me/password`         | autenticado com perfil | `current_password`, `password`; sucesso `204`                                                    |
| `POST /auth/register`        | público                | `first_name`, `last_name?`, `email`, `password`; sucesso `201`                                   |
| `POST /auth/forgot-password` | público                | `email`; resposta genérica `200`                                                                 |

Exemplo de cadastro:

```json
{
  "first_name": "Maria",
  "last_name": "Silva",
  "email": "maria@example.com",
  "password": "uma-senha-longa-e-unica"
}
```

As novas rotas rejeitam campos desconhecidos com `422`. Nome tem entre 1 e 100 caracteres, sobrenome até 100, e senha entre 6 e 128. Conflitos de e-mail retornam `409`. `POST /auth/register` não aceita `role`, `enabled` ou permissões; atribui sempre `cliente`. A criação não exige confirmação de e-mail nem envio de mensagens; falhas ao provisionar o perfil tentam desabilitar e remover a conta parcial.

Não há confirmação obrigatória de e-mail no cadastro, na alteração de endereço ou no acesso ao catálogo. O campo `email_verified` é mantido como metadado do Keycloak para compatibilidade, sem bloquear autenticação ou autorização. Alterar o endereço continua invalidando suas sessões e marcando o novo endereço como não verificado, sem enviar link de confirmação. Bloqueio, mudança de perfil e alteração de senha também encerram sessões. Recuperação de senha continua usando `UPDATE_PASSWORD` e envio de e-mail pelo Keycloak, com resposta genérica inclusive se o SMTP estiver indisponível; a falha é registrada sem dados pessoais.

O provisionamento define `verifyEmail=false`, desativa a ação `VERIFY_EMAIL` como padrão e remove essa ação das contas existentes. Outras ações, como `UPDATE_PASSWORD` ou OTP, são preservadas. A política de senha é atualizada para `length(6)`, inclusive quando havia outro mínimo; outras regras personalizadas de senha são preservadas.

Cadastro e recuperação têm limites compartilhados entre instâncias: 10 tentativas por IP/rota e 3 por e-mail/rota a cada janela de 15 minutos. Exceder retorna `429`. Atrás de proxy, configure confiança apenas nos proxies conhecidos para que `req.ip` represente o cliente; não confie livremente em `X-Forwarded-For`. A proteção contra força bruta do Keycloak também é habilitada. A limpeza dos contadores antigos ocorre durante os acessos às rotas públicas.

## Matriz de acesso

- Rotas sem política explícita são negadas, inclusive para admin. Novos controllers devem declarar `@Access(...)`.
- `admin` e o legado `admin-catalog` podem administrar todos os módulos com política definida.
- `cliente` pode consultar o catálogo publicado e operar apenas `/me` e futuras operações próprias explicitamente autorizadas. `/me` permanece restrito ao próprio usuário.
- Catálogo: `GET /videos`, `/categories`, `/genres`, `/cast-member` e detalhes. Vídeos são filtrados por publicação no banco antes de contar/paginar; rascunhos retornam `404`. Categorias/gêneros inativos e relações fora do catálogo publicado ficam ocultos, inclusive nas relações embutidas dos vídeos. Categorias de gêneros ativos também pertencem ao catálogo publicado.
- Escritas, exclusões e uploads do catálogo são exclusivos de administradores. Favoritos e dashboard pertencem às próximas etapas.

A listagem administrativa de usuários busca os registros no Keycloak para ordenar e paginar com metadados exatos; ambientes com muitos usuários devem avaliar um índice de consulta ou uma estratégia de paginação nativa antes de aumentar a escala.

## Validação

```sh
npm test -- --runInBand --runTestsByPath src/nest-modules/auth-module/auth.integration.spec.ts
npm run test:e2e -- --runInBand
npm run build
npm run test:keycloak:startup
```

A suíte de autorização usa tokens RSA assinados e um provedor HTTP de teste, mantendo os guards e o adaptador de produção. A suíte E2E existente também usa tokens assinados, sem substituir guards.

Para verificar o Keycloak real, execute `npm run test:keycloak` com as credenciais `KEYCLOAK_BOOTSTRAP_ADMIN` e `KEYCLOAK_BOOTSTRAP_PASSWORD` e, opcionalmente, `KEYCLOAK_BASE_URL`. O teste cria um realm exclusivo, exercita o entrypoint do container, verifica repetição sem alterações, reparo de configuração parcial, preservação de SMTP, URLs, origens e sessões, além de usuários, JWKS, introspecção e revogação, e remove o realm ao terminar. Ele abre um SMTP temporário; quando Keycloak roda em Docker, defina `KEYCLOAK_TEST_SMTP_HOST` como o gateway da rede Docker, acessível ao container. Nenhum usuário do realm existente é alterado.

## Login de usuário criado pelo console

O formulário do painel utiliza Direct Access Grants. Quando Keycloak retorna `invalid_grant` com `Account is not fully set up` (evento `resolve_required_actions`), a senha não é necessariamente inválida: a conta pode ter uma senha temporária com `UPDATE_PASSWORD` pendente ou outra ação interativa. O provisionamento remove apenas a exigência de confirmação de e-mail; não redefine senhas nem remove ações de senha ou OTP.

Para definir uma senha permanente de um usuário criado pelo console, abra `Users > usuário > Credentials > Set password`, informe uma senha de pelo menos 6 caracteres e desative `Temporary`. Se ainda houver `UPDATE_PASSWORD` pendente, conclua a troca pela [conta da aplicação](http://localhost:8080/realms/codeflix-auth/account/). Depois, volte ao formulário do painel. A recuperação de senha por e-mail continua disponível, com mensagens locais no Mailpit em http://localhost:8025.

Para administrar o usuário no console, entre com a conta administrativa do realm `master`, selecione `codeflix-auth` e abra `Users`. A conta criada em `codeflix-auth` não é uma conta administrativa do realm `master`. Para acesso ao painel da aplicação, atribua ao usuário o realm role `admin` em `Role mapping`; criar o usuário sozinho não concede esse perfil.

Em `Clients > codeflix-auth-client`, `Web origins` deve conter a origem exata do painel (por exemplo, `http://localhost:5173`). O provisionamento acrescenta as origens de `KEYCLOAK_BROWSER_ORIGINS` também aos clients existentes, preservando as anteriores.

O arquivo `envs/.env.keycloak` não é carregado automaticamente pelo Compose nem pelo script. Para utilizá-lo, preencha os valores reais e passe `--env-file admin-codeflix-nest/envs/.env.keycloak` ao Compose da raiz. Os segredos devem corresponder aos clients já existentes; não use os marcadores `replace-with-...` do exemplo.

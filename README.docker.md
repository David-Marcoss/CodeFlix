# CodeFlix com Docker (desenvolvimento)

Na raiz deste repositório:

```bash
docker compose up -d --build
docker compose logs -f
```

Requer Docker Compose 2.24.4 ou superior (suporte a `!reset`). O Nest instala
as dependências e executa as migrations antes de iniciar em modo watch.
As configurações de autenticação e Cloudinary continuam sendo lidas de
`admin-codeflix-nest/envs/.env`, que deve estar configurado localmente.

| Serviço | Endereço na máquina | Endereço na rede Docker |
| --- | --- | --- |
| Admin React | http://localhost:5173 | http://admin:5173 |
| API Nest | http://localhost:3000 | http://app:3000 |
| Portal Next.js | http://localhost:3002 | http://portal:3000 |
| MySQL | localhost:3307 | db:3306 |
| RabbitMQ | localhost:5672 | rabbitmq:5672 |
| Painel RabbitMQ | http://localhost:15672 | rabbitmq:15672 |

O RabbitMQ usa `admin` / `admin`; o MySQL usa `root` / `root`.
Essas credenciais são destinadas ao ambiente local.

Todos os serviços compartilham a rede padrão do Compose. O Next usa
`API_URL=http://app:3000` nas requisições do servidor. O portal consulta filmes
publicados e categorias ativas em `/catalog/*`, usando a sessão do cliente.
Autenticação e catálogo usam a API Nest; o JSON Server foi removido do Compose.
O admin mantém os dados locais/Redux existentes. Para chamadas à API Nest no
navegador, use `/api/categories`, por exemplo: o Vite encaminha `/api/*` para
`http://app:3000/*`, evitando chamadas do navegador a nomes internos do Docker.

O código dos front-ends é montado para atualização automática. Dependências,
cache do Next e dados do MySQL ficam em volumes separados. Não use
`docker compose down -v` se quiser manter os dados. Os volumes antigos do Keycloak
não são removidos por esta migração; suas contas não são importadas.

```bash
# Parar mantendo os volumes e os dados
docker compose down

# Após modificar package-lock.json, atualizar dependências dos front-ends
docker compose run --rm --no-deps admin npm ci
docker compose run --rm --no-deps portal npm ci
docker compose up -d --build
```

Evite executar simultaneamente o Compose antigo do Nest, pois ele usa as mesmas
portas. Esta configuração usa autenticação própria e não
inclui um serviço externo de processamento de vídeo.

Se a porta 5173 já estiver ocupada, use `ADMIN_PORT=5174 docker compose up -d --build`
e acesse o admin em http://localhost:5174. Mantenha a mesma variável nas próximas
execuções. O serviço `volume-init` prepara as permissões apenas dos volumes Docker
vazios do Nest e do cache Next, para que as aplicações executem como usuário `node`.

## Autenticação e primeiro administrador

A API emite JWT RS256 com validade padrão de uma hora, sem renovação automática.
Configure `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY` e, opcionalmente,
`JWT_ACCESS_TTL_SECONDS=3600` em `admin-codeflix-nest/envs/.env`.
Use um par de chaves próprio da aplicação. Para gerar um par, sem sobrescrever
arquivos existentes, na pasta do Nest:

```bash
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out /tmp/codeflix-private.pem
openssl pkey -in /tmp/codeflix-private.pem -pubout -out /tmp/codeflix-public.pem
```

Copie o conteúdo PEM para as variáveis entre aspas, representando quebras de linha
por `\n`. Guarde a chave privada fora do Git. Os arquivos em `/tmp` são temporários.

Depois de configurar as chaves:

```bash
docker compose up -d --build
# O serviço app aplica as migrations antes de iniciar.
# Defina ADMIN_NAME, ADMIN_EMAIL e ADMIN_PASSWORD em envs/.env e execute:
docker compose exec app npm run create:admin
```

O comando cria somente o administrador inicial, não sobrescreve contas e não
possui senha padrão. Retire `ADMIN_PASSWORD` da configuração após o cadastro.
Cadastros seguintes são feitos em **Usuários** no painel. Campos: nome, e-mail,
senha e perfil (`admin` ou `cliente`). Somente admins acessam o painel e a API
administrativa. Clientes também podem se cadastrar em `/auth/register` no portal;
o cadastro público cria somente o perfil `cliente`. Login e cadastro usam a API
Nest por `AUTH_API_URL=http://app:3000`; o catálogo usa `API_URL=http://app:3000`.
O portal guarda a sessão em cookie HttpOnly, valida a identidade na API e oferece
saída no cabeçalho. Veja o [README do portal](user-portal-codeflix-next/README.md).

Para popular o catálogo com os dados de demonstração do antigo `db.json`, consulte
o [seed da API](admin-codeflix-nest/README.md#seed-de-demonstração).
`docker compose run --rm --no-deps app npm run seed -- --reset --clear-users`
limpa o catálogo e todas as contas, preservando o schema e as migrations; faça
backup e pare a API antes de executá-lo. Sem `--clear-users`, as contas são mantidas.

O painel guarda o token no `sessionStorage` da aba. Recarregar valida a sessão em
`GET /auth/me`; ao expirar é necessário entrar novamente. Sair limpa a sessão
local. Um token copiado continua válido até expirar, excluir a conta ou trocar
sua senha. Mudanças de perfil valem na próxima requisição.

Se o contêiner antigo do Keycloak ainda estiver ativo, ele pode ser parado
separadamente; nenhum volume precisa ser apagado.

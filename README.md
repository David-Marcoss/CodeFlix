# CodeFlix — execução integrada

O repositório reúne uma API, um painel administrativo e um portal do cliente.
Este guia descreve o ambiente de desenvolvimento compartilhado. Os detalhes de
arquitetura, responsabilidades e comandos estão nos READMEs de cada projeto.

| Projeto | Responsabilidade | Documentação |
| --- | --- | --- |
| `admin-codeflix-nest` | Regras de negócio, autenticação, catálogo, usuários, favoritos e persistência | [API](admin-codeflix-nest/README.md) |
| `admin-codeflix-react` | Administração do catálogo, usuários, uploads e dashboard | [Painel](admin-codeflix-react/README.md) |
| `user-portal-codeflix-next` | Cadastro e conta do cliente, consulta do catálogo, favoritos e reprodução | [Portal](user-portal-codeflix-next/README.md) |

## Arquitetura da integração

```mermaid
flowchart LR
  Admin["Painel React · navegador"] -->|"HTTP + Bearer JWT"| API["API NestJS"]
  Cliente["Navegador do cliente"] -->|"Páginas e cookie HttpOnly"| Next["Servidor Next.js"]
  Next -->|"HTTP + Bearer JWT"| API
  API --> MySQL[(MySQL)]
  API --> Cloudinary[Cloudinary]
  Admin -->|"URLs de mídia"| Cloudinary
  Cliente -->|"URLs de mídia"| Cloudinary
```

A API concentra as regras e os dados. O painel usa a API a partir do navegador;
o portal consulta a API no servidor Next.js e mantém o JWT fora do JavaScript do
cliente. O RabbitMQ está disponível no Compose para a infraestrutura de mensageria,
mas o fluxo atual de upload conclui as mídias diretamente no Cloudinary.

## Pré-requisitos

- Docker Engine e Docker Compose com suporte a `!reset` (Compose 2.24.4 ou superior).
- OpenSSL para gerar o par de chaves RSA da autenticação.
- Portas 3000, 3002, 5173, 3307, 5672 e 15672 disponíveis.

Os front-ends usam imagens Node.js 24. A imagem de desenvolvimento da API usa
`node:latest`; o `Dockerfile.prod` da API usa Node.js 22.17.1.

## 1. Preparar a configuração da API

Execute os comandos deste guia na **raiz do repositório**. Se o arquivo de ambiente
ainda não existir, crie-o a partir do exemplo:

```bash
cp admin-codeflix-nest/envs/.env.example admin-codeflix-nest/envs/.env
```

Se ele já existir, preserve os valores locais. Configure nesse arquivo:

- `JWT_PRIVATE_KEY` e `JWT_PUBLIC_KEY`: par RSA próprio, obrigatório para autenticar.
- `JWT_ACCESS_TTL_SECONDS`: validade do JWT em segundos; padrão de 3600.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` e
  `CLOUDNARY_UPLOAD_PATH`: necessários para enviar arquivos ao Cloudinary.
- `ADMIN_NAME`, `ADMIN_EMAIL` e `ADMIN_PASSWORD`: usados apenas pelo comando de
  criação do primeiro administrador. A senha deve ter de 8 a 128 caracteres.

Para gerar as chaves em uma pasta temporária exclusiva:

```bash
codeflix_keys_dir=$(mktemp -d)
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$codeflix_keys_dir/private.pem"
openssl pkey -in "$codeflix_keys_dir/private.pem" -pubout -out "$codeflix_keys_dir/public.pem"
```

Copie o conteúdo PEM para as respectivas variáveis de `envs/.env`, entre aspas,
representando cada quebra de linha por `\n`. Não versione esse arquivo nem a chave
privada. As credenciais de Cloudinary são configuradas manualmente; o Compose não
cria uma conta de armazenamento.

O Compose sobrescreve as configurações de conexão da API com `DB_HOST=db`,
`DB_PORT=3306` e `RABBITMQ_URI=amqp://admin:admin@rabbitmq:5672`. Não é necessário
alterar os endereços locais do arquivo de exemplo para executar pelo Compose.

## 2. Subir os serviços

```bash
docker compose up -d --build
docker compose logs -f app
```

Na inicialização, o serviço `app` instala as dependências com `npm ci`, aplica as
migrations com `npm run migrate:ts -- up` e inicia o Nest em modo watch. Aguarde a
API iniciar antes de entrar nos front-ends. Para conferir os serviços:

```bash
docker compose ps
```

| Serviço | Endereço na máquina | Endereço na rede Docker |
| --- | --- | --- |
| Painel React | http://localhost:5173 | http://admin:5173 |
| API NestJS | http://localhost:3000 | http://app:3000 |
| Portal Next.js | http://localhost:3002 | http://portal:3000 |
| MySQL | localhost:3307 | db:3306 |
| RabbitMQ | localhost:5672 | rabbitmq:5672 |
| RabbitMQ Management | http://localhost:15672 | rabbitmq:15672 |

O MySQL local usa `root` / `root`, banco `codeflix`. O RabbitMQ local usa
`admin` / `admin`. Essas credenciais são do ambiente de desenvolvimento.

No painel, `src/shared/environments/environment.ts` configura o endereço público
da API, atualmente `http://localhost:3000`. O Vite também disponibiliza o proxy
`/api`, configurado por `API_PROXY_TARGET`, mas as chamadas atuais usam o endereço
definido em `Enviroment.API_URL`.

No portal, `API_URL` e `AUTH_API_URL` são definidos como `http://app:3000` pelo
Compose e usados somente no servidor Next.js. Não há dependência de JSON Server
ou Keycloak.

## 3. Criar o primeiro administrador

Depois das migrations, com `ADMIN_NAME`, `ADMIN_EMAIL` e `ADMIN_PASSWORD`
preenchidos em `admin-codeflix-nest/envs/.env`:

```bash
docker compose exec app npm run create:admin
```

O comando cria apenas o administrador inicial, não altera contas existentes e
não possui senha padrão. Retire `ADMIN_PASSWORD` do arquivo após o cadastro.
Acesse o painel com essa conta. Os usuários seguintes podem ser criados em
**Usuários**; clientes também podem se cadastrar diretamente no portal.

## 4. Popular o catálogo, se necessário

O seed é manual e usa o snapshot versionado em
`admin-codeflix-nest/src/seeds/data/catalog.json`:

```bash
docker compose exec app npm run seed
```

Ele adiciona dados de demonstração com identificadores estáveis. Os vídeos do seed
não incluem arquivos de mídia; podem aparecer com placeholder e sem reprodução.
Consulte as opções `--drafts`, `--reset` e `--clear-users` no
[README da API](admin-codeflix-nest/README.md#seed-de-demonstração).

## Desenvolvimento e encerramento

O código é montado nos containers para atualização automática. Dependências dos
projetos, cache do Next.js e dados do MySQL usam volumes separados. `volume-init`
ajusta permissões dos volumes do Nest e do cache Next para o usuário `node`.

```bash
# Acompanhar os front-ends
docker compose logs -f admin portal

# Atualizar dependências dos front-ends após mudanças nos lockfiles
docker compose run --rm --no-deps admin npm ci
docker compose run --rm --no-deps portal npm ci
docker compose up -d --build

# Parar preservando os dados
docker compose down
```

`docker compose down -v` remove os volumes, incluindo o banco de dados. Não execute
esse comando para apenas encerrar o ambiente.

Se a porta do painel estiver ocupada:

```bash
ADMIN_PORT=5174 docker compose up -d --build
```

Nesse caso, acesse http://localhost:5174 e mantenha `ADMIN_PORT=5174` nas próximas
execuções. Evite subir o Compose interno da API simultaneamente: ele usa as mesmas
portas e mantém o MySQL em armazenamento temporário, ao contrário do Compose da raiz.

Para executar os projetos fora do Docker, siga os respectivos READMEs. Para subir
somente a infraestrutura e executar a API no host:

```bash
docker compose up -d --build db rabbitmq
```

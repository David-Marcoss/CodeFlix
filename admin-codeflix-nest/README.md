# CodeFlix — API de catálogo e contas

Backend NestJS responsável pelas regras de negócio e pela persistência do
CodeFlix. Atende o [painel administrativo React](../admin-codeflix-react/README.md)
e o [portal do cliente Next.js](../user-portal-codeflix-next/README.md).
O ponto de entrada HTTP é `src/main.ts`; a porta padrão é 3000.

## Responsabilidades e regras principais

- Administrar categorias, gêneros, atores, diretores, vídeos e relacionamentos.
- Validar dados, classificações, referências e arquivos de mídia.
- Armazenar imagens, vídeos e trailers no Cloudinary e persistir suas URLs.
- Autenticar usuários com JWT e autorizar operações por perfil `admin` ou `cliente`.
- Gerenciar usuários, unicidade de email e proteção do último administrador.
- Permitir cadastro público de clientes e edição da própria conta.
- Entregar ao portal somente vídeos publicados e categorias ativas.
- Persistir favoritos separados por usuário, com paginação e operações idempotentes.
- Gerenciar migrations e disponibilizar um seed manual de demonstração.

Somente administradores usam os endpoints administrativos. Um cliente não pode
escolher outro perfil no cadastro público nem informar outro usuário para editar
uma conta ou uma lista de favoritos. A exclusão da própria conta pelo CRUD
administrativo e a remoção/reclassificação do último administrador são bloqueadas.

## Tecnologias

| Tecnologia | Responsabilidade |
| --- | --- |
| Node.js e TypeScript | Execução e linguagem da aplicação |
| NestJS 11 | Módulos, HTTP, composição de dependências, guards, pipes e filtros |
| Sequelize 6 e sequelize-typescript | Models, relacionamentos e persistência |
| MySQL 8 | Banco da aplicação no ambiente de desenvolvimento integrado |
| SQLite | Banco utilizado nos testes isolados |
| Umzug | Migrations e histórico das alterações do schema |
| JWT RS256 e scrypt | Tokens assinados e hash de senhas com salt |
| class-validator e class-transformer | Validação, transformação e serialização |
| Joi e ConfigModule | Leitura e validação de configuração por ambiente |
| Multer e Cloudinary | Recebimento e armazenamento dos arquivos de mídia |
| EventEmitter2 | Mediação de eventos de domínio |
| RabbitMQ | Adaptadores e infraestrutura de mensageria disponíveis no projeto |
| Jest, Supertest e SWC/ts-jest | Testes unitários, de integração e end-to-end |
| Docker Compose e GitHub Actions | Ambiente integrado e pipeline de testes/build |

As versões completas estão em `package.json` e são fixadas pelo lockfile.
O upload atual não depende de um conversor externo de vídeos.

## Arquitetura

A API é um monólito modular inspirado em DDD e Clean Architecture. Os módulos
compartilham o banco e a aplicação Nest, mantendo separados domínio, aplicação,
adaptadores de infraestrutura e apresentação HTTP.

```mermaid
flowchart TD
  HTTP["Controllers + DTOs + Guards"] --> UseCases["Casos de uso e serviços de aplicação"]
  UseCases --> Domain["Entidades, agregados e objetos de valor"]
  UseCases --> Ports["Contratos de Repository, Storage e Unit of Work"]
  Adapters["Sequelize, Cloudinary e adaptadores de mensageria"] -.->|implementam| Ports
  Composition["Módulos e providers NestJS"] -->|conectam| UseCases
  Composition -->|injetam| Adapters
```

### Organização do código

```text
src/
├── core/
│   ├── category/           # Categorias: domínio, casos de uso e persistência
│   ├── genre/              # Gêneros e associação com categorias
│   ├── cast-member/        # Atores e diretores
│   ├── video/              # Vídeos, mídias, publicação e relacionamentos
│   ├── user/               # Contas, hash de senha e repositório de usuários
│   └── shared/             # Contratos, erros, eventos, validações e adaptadores
├── nest-modules/
│   ├── auth-module/        # Login, identidade, JWT e guards
│   ├── users-module/       # CRUD administrativo de contas
│   ├── catalog-module/     # Consultas do catálogo publicável
│   ├── favorites-module/   # Favoritos da conta autenticada
│   ├── database-module/    # Conexão Sequelize e contexto de migrations
│   ├── event-module/       # Configuração do mediador de eventos
│   ├── usecase-module/     # Composição de transações e casos de uso
│   └── ...                # Controllers, DTOs e providers de cada domínio
├── cmd/                    # Primeiro admin, seed e entrypoint de mensageria
├── seeds/                  # Importação do catálogo de demonstração
├── app.module.ts           # Módulos registrados na aplicação HTTP
├── main.ts                 # Bootstrap, CORS e configuração HTTP global
└── migrate.ts              # CLI do Umzug
test/                       # Testes end-to-end
```

- **Domínio:** entidades, agregados, objetos de valor e validações representam as
  regras do catálogo. Identificadores, classificação e mídias possuem tipos próprios.
- **Aplicação:** casos de uso coordenam operações e dependem de contratos de
  repositório e armazenamento, sem depender dos controllers.
- **Infraestrutura:** models Sequelize, mappers e repositórios traduzem os
  agregados para persistência. Implementações em memória apoiam os testes.
- **Apresentação e composição:** controllers recebem HTTP; DTOs/pipes validam o
  transporte; presenters e filtros padronizam respostas. Providers conectam as
  implementações concretas aos contratos usados pelos casos de uso.
- **Transações:** Unit of Work coordena operações de catálogo e relacionamentos.
  O mediador de eventos participa dos fluxos que usam `ApplicationService`.

O banco relacional é a fonte dos dados; o projeto não usa Event Sourcing.

### Fluxo atual de mídia

1. O painel salva os metadados e envia o arquivo por `PATCH /videos/:id` multipart.
2. A API valida o arquivo e o identificador do vídeo.
3. O adaptador `IStorage` envia a mídia ao Cloudinary.
4. A URL remota é registrada no agregado e persistida pelo repositório.
5. Vídeo e trailer são marcados como concluídos no upload direto. A publicação
   automática é persistida quando ambos estão concluídos.

Existem contratos, configuração de filas e código de processamento assíncrono,
mas `AppModule` e `VideosModule` não registram atualmente o módulo RabbitMQ nem o
`VideoConsumer`. Portanto, subir o broker ou executar `rabbitmq:consumers:dev`
não ativa, por si só, um pipeline externo de conversão. O Compose disponibiliza
o RabbitMQ como infraestrutura; ele não fornece um serviço conversor.

## Contrato HTTP

As chamadas protegidas recebem `Authorization: Bearer <token>`. As respostas
simples usam `{ "data": ... }`; as coleções usam `{ "data": [...], "meta": ... }`,
com `current_page`, `per_page`, `last_page` e `total`.

| Método e rota | Acesso e responsabilidade |
| --- | --- |
| `POST /auth/register` | Público; cria exclusivamente uma conta `cliente` |
| `POST /auth/login` | Público; devolve token, validade e identidade |
| `GET /auth/me` | Usuário autenticado; consulta sua identidade atual |
| `PATCH /auth/me` | Cliente; altera os próprios dados e devolve a sessão atualizada |
| `GET /auth` | Usuário autenticado; valida o token |
| `/users` e `/users/:id` | Admin; criar, listar, consultar, editar e excluir contas |
| `/categories` e `/categories/:id` | Admin; CRUD de categorias |
| `/genres` e `/genres/:id` | Admin; CRUD de gêneros |
| `/cast-member` e `/cast-member/:id` | Admin; CRUD de membros do elenco |
| `/videos` e `/videos/:id` | Admin; CRUD e upload de mídias |
| `GET /catalog/categories` | Autenticado; lista categorias ativas |
| `GET /catalog/videos` e `/catalog/videos/:id` | Autenticado; lista/detalha vídeos publicados |
| `GET /me/favorites` | Cliente; lista paginada dos próprios favoritos |
| `GET /me/favorites/ids` | Cliente; IDs paginados para sincronizar os controles |
| `PUT /me/favorites/:videoId` | Cliente; adiciona filme publicado, retornando 204 |
| `DELETE /me/favorites/:videoId` | Cliente; remove favorito, retornando 204 |

Os CRUDs administrativos usam `POST` e `GET` na coleção e `GET`, `PATCH` e
`DELETE` no recurso identificado. As listagens seguem os filtros e ordenações
permitidos pelos seus DTOs. Por exemplo:

```http
GET /catalog/videos?page=1&per_page=15&sort=created_at&sort_dir=desc&filter[title]=Matrix
Authorization: Bearer <token>
```

O catálogo aceita também `filter[categories_id][]=UUID`; categorias inativas ou
inexistentes não disponibilizam filmes por esse filtro. Publicação é filtrada
antes de contar e paginar. Favoritos pertencem à identidade do token, aceitam
adição/remoção repetida sem duplicação e ocultam vídeos não publicados.

### Sessões e edição de conta

- Os perfis são `admin` e `cliente`. A autorização consulta o usuário no banco.
- O JWT usa RS256, validade padrão de uma hora e não possui refresh automático.
- Senhas têm de 8 a 128 caracteres e são armazenadas com scrypt; senha, hash e
  versão de credencial não são expostos nas respostas de usuário.
- Trocar a senha invalida os tokens anteriores; excluir a conta invalida seu acesso.
- Em `PATCH /auth/me`, o cliente envia `name` e `email`, com `password` opcional.
  Alterar apenas o nome não exige senha atual. Alterar email ou senha exige
  `current_password`; o perfil não pode ser alterado por essa rota.
- No CRUD administrativo, omitir `password` preserva a senha; enviar senha vazia
  é inválido. Conflitos, como email duplicado, retornam 409; validações usam 422.

## Execução com Docker

O caminho recomendado para executar os três projetos juntos é o
[guia integrado da raiz](../README.docker.md). Ele inclui preparação do ambiente,
chaves RSA, serviços, migrations, primeiro admin e seed.

Depois da configuração, execute na raiz do repositório:

```bash
docker compose up -d --build app
docker compose logs -f app
```

A API fica em http://localhost:3000. O Compose da raiz instala as dependências e
aplica migrations antes de iniciar em modo watch. MySQL usa volume persistente.

O `docker-compose.yaml` dentro desta pasta é uma configuração separada: o MySQL
usa `tmpfs` e o script de início não aplica migrations automaticamente. Para o
ambiente integrado e persistente, use o Compose da raiz.

## Execução local, fora do Docker

Pré-requisitos: Node.js 24, npm, OpenSSL e MySQL disponível. Os comandos dos passos
1 e 2 partem da raiz do repositório; os demais são executados na pasta da API.

1. Suba a infraestrutura local:

   ```bash
   docker compose up -d --build db rabbitmq
   ```

2. Instale as dependências e crie a configuração, caso ela ainda não exista:

   ```bash
   cd admin-codeflix-nest
   npm ci
   cp envs/.env.example envs/.env
   ```

3. Preserve um `.env` existente e configure o par RSA conforme o
   [guia integrado](../README.docker.md#1-preparar-a-configuração-da-api).
   Para usar o MySQL publicado pelo Compose, mantenha:

   ```dotenv
   PORT=3000
   DB_VENDOR=mysql
   DB_HOST=localhost
   DB_PORT=3307
   DB_USERNAME=root
   DB_PASSWORD=root
   DB_DATABASE=codeflix
   DB_LOGGING=false
   DB_AUTO_LOAD_MODELS=true
   ```

   Configure `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY` e `JWT_ACCESS_TTL_SECONDS`.
   Para uploads, preencha `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
   `CLOUDINARY_API_SECRET` e `CLOUDNARY_UPLOAD_PATH`. Os nomes completos e os
   valores de exemplo estão em [`envs/.env.example`](envs/.env.example).

   O carregamento considera `envs/.env.<NODE_ENV>` antes de `envs/.env`;
   variáveis do processo têm precedência. Os arquivos de ambiente são locais.

4. Aplique as migrations:

   ```bash
   npm run migrate:ts -- up
   ```

5. Preencha `ADMIN_NAME`, `ADMIN_EMAIL` e `ADMIN_PASSWORD` em `envs/.env` e crie
   o administrador inicial:

   ```bash
   npm run create:admin
   ```

   O comando não sobrescreve contas e não cria novos administradores quando já
   existe um. Depois do bootstrap, use o painel para gerenciar as contas.

6. Inicie a API:

   ```bash
   npm run start:dev
   ```

7. Faça login pelo painel ou por `POST http://localhost:3000/auth/login`, com
   corpo JSON contendo `email` e `password`. Uma conta cliente também pode ser
   criada pelo cadastro do portal.

## Migrations e build de produção

As migrations ficam em `src/core/*/infra/db/sequelize/migrations` e são descobertas
pelo Umzug. Os comandos abaixo são executados na pasta da API:

```bash
npm run migrate:ts -- pending
npm run migrate:ts -- up
npm run build
npm run migrate:js -- up
npm run start:prod
```

`migrate:ts` usa os arquivos TypeScript; `migrate:js` usa o resultado compilado em
`dist/`. Não é necessário aplicar as duas versões na mesma execução: ambas usam
o histórico do mesmo banco. Use a variante correspondente ao ambiente.
`npm run migrate:ts -- down` reverte a última migration; revise seus efeitos antes
de executar em um banco com dados.

`Dockerfile.prod` usa estágios de dependências, build e runtime, com Node.js
22.17.1. Ele inicia o build compilado; a preparação do banco e das variáveis de
produção deve ser feita pelo processo de implantação.

## Seed de demonstração

O seed usa `src/seeds/data/catalog.json`, um snapshot dos metadados do antigo
`user-portal-codeflix-next/db.json`. Não depende de JSON Server. Executado sem
opções destrutivas, adiciona registros com IDs estáveis, sem duplicar ou
sobrescrever os campos existentes.

Na pasta da API, com migrations aplicadas:

```bash
npm run seed
```

No ambiente integrado, a partir da raiz:

```bash
docker compose exec app npm run seed
```

| Opção | Efeito |
| --- | --- |
| `--drafts` | Cria os vídeos sem publicação |
| `--reset` | Limpa e repopula o catálogo, incluindo favoritos; preserva contas |
| `--reset --clear-users` | Limpa também todas as contas, incluindo administradores |
| `CATALOG_SEED_SOURCE` | Variável com outro caminho de JSON no mesmo formato |

As mídias do JSON antigo não são importadas; os registros têm duração `0` e, por
padrão, são publicados para permitir testar as listagens. No portal, podem usar
placeholder e ficar sem reprodução até receberem os arquivos de mídia.

Para executar uma limpeza com `--reset`, faça backup e pare a API para evitar
escritas concorrentes. Com o serviço parado, na raiz do repositório:

```bash
docker compose stop app
docker compose run --rm --no-deps app npm run seed -- --reset
docker compose up -d app
```

A limpeza e a inserção usam transação. A opção `--clear-users` exige recriar o
administrador com `create:admin` para voltar ao painel. O seed não roda no startup,
não cria credenciais padrão e é bloqueado em `NODE_ENV=production`.

## Testes e qualidade

Para testes locais, copie os exemplos para `envs/.env.test` e `envs/.env.e2e`
caso esses arquivos ainda não existam. São configurações isoladas com SQLite e
chaves de teste; não use o banco da aplicação para rodar as suítes.

```bash
cp envs/.env.test.example envs/.env.test
cp envs/.env.e2e.example envs/.env.e2e
npm test -- --runInBand
npm run test:e2e -- --runInBand
npm run build
```

Há testes de domínio, casos de uso, repositórios, autenticação, catálogo, favoritos,
controllers e uploads. Alguns cenários de integração usam RabbitMQ; mantenha o
broker disponível ao executar esses testes.

```bash
npm run test:watch
npm run test:cov
npx eslint src
```

`npm run lint` aplica correções automaticamente e `npm run format` reformata os
arquivos. Para reproduzir o ambiente do CI, execute na pasta da API:

```bash
docker compose -f docker-compose.ci.yaml up -d --build --wait
docker compose -f docker-compose.ci.yaml exec -T app npm test -- --runInBand
docker compose -f docker-compose.ci.yaml exec -T app npm run test:e2e -- --runInBand
```

A configuração de CI monta os exemplos de ambiente, usa SQLite nos testes e
fornece um broker separado. O workflow em `.github/workflows/ci-cd.yaml` executa
as verificações e publica a imagem no GHCR em eventos de push configurados.

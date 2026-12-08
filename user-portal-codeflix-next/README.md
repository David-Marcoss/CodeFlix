# CodeFlix — Portal do cliente

Aplicação Next.js voltada aos clientes do CodeFlix. Oferece cadastro, login,
consulta do catálogo publicado, favoritos, edição da conta e reprodução das
mídias disponíveis. Consome a [API NestJS](../admin-codeflix-nest/README.md), que
centraliza os usuários, as regras de acesso e os dados do catálogo.

O portal não possui banco próprio e não depende de JSON Server nem Keycloak.
O arquivo `db.json` é um material legado de demonstração; não é a fonte dos dados
exibidos pela aplicação em execução.

## Responsabilidades

- Criar contas de cliente e autenticar esses usuários na API.
- Mostrar um destaque, vídeos recentes e seções por categoria ativa.
- Buscar por título e categoria, com filtros preservados na paginação.
- Exibir previews, imagens padronizadas dos cards e estado de mídia indisponível.
- Reproduzir o vídeo disponível na API usando o player Vidstack.
- Adicionar, remover e listar os favoritos da conta autenticada.
- Editar nome, email e senha em **Conta**, acessível pelo menu do cabeçalho.
- Tratar catálogo vazio, registros não encontrados e indisponibilidade da API.

Os CRUDs administrativos pertencem ao painel React. A API decide quais vídeos
podem ser consultados e quais operações são permitidas ao usuário.

## Tecnologias

| Tecnologia | Responsabilidade |
| --- | --- |
| Next.js 16, App Router | Rotas, renderização no servidor e Route Handlers |
| React 19 e TypeScript | Interface, componentes interativos e contratos |
| Tailwind CSS 4 | Estilos, responsividade e estados visuais |
| Zod | Validação dos formulários e das entradas dos Route Handlers |
| Vidstack | Player de vídeo |
| Lucide React | Ícones da interface |
| Next Image e Next Font | Imagens e fontes |
| Jest e Testing Library | Testes dos componentes, serviços e rotas locais |
| ESLint e Prettier | Lint e formatação |
| Docker e Node.js 24 | Ambiente de desenvolvimento containerizado |

As versões completas estão em `package.json`; use `npm ci` para respeitar o
`package-lock.json`.

## Arquitetura

O App Router combina páginas renderizadas no servidor com componentes de cliente.
O servidor Next.js atua como **Backend for Frontend (BFF)**: recebe ações do
navegador, lê a sessão HttpOnly e encaminha as chamadas autenticadas à API NestJS.

```mermaid
sequenceDiagram
  participant Browser as Navegador
  participant Next as Servidor Next.js
  participant API as API NestJS
  Browser->>Next: Login com email e senha
  Next->>API: POST /auth/login
  API-->>Next: JWT e identidade do cliente
  Next-->>Browser: Cookie HttpOnly e identidade sem token
  Browser->>Next: Abrir página ou executar ação
  Next->>API: Bearer JWT lido do cookie
  API-->>Next: Dados autorizados
  Next-->>Browser: Página ou resposta da ação
```

### Organização do código

```text
app/
├── page.tsx              # Início: destaque, recentes e categorias
├── layout.tsx            # Layout global, estilos e FavoritesProvider
├── components/           # Header, cards, favoritos, formulários e player
├── auth/
│   ├── components/       # Formulários compartilhados e menu da conta
│   ├── login/            # Página, formulário e Route Handler de login
│   ├── register/         # Cadastro público de cliente
│   ├── session/          # Consulta da sessão pelo navegador
│   └── logout/           # Encerramento da sessão
├── account/              # Página, formulário e Route Handler de edição da conta
├── search/               # Busca e paginação do catálogo
├── favorites/            # Lista paginada de favoritos
├── movie/watch/[id]/     # Página de reprodução
├── api/favorites/        # Route Handlers das ações de favoritos
├── services/             # Consultas no servidor e adaptação dos dados da API
├── lib/
│   ├── auth/             # Cookie, cliente de autenticação e respostas HTTP
│   ├── favorites/        # Provider do cliente e helpers das rotas de favoritos
│   └── validations/      # Schemas dos formulários
├── types/                # Contratos do catálogo e paginação
└── __tests__/            # Testes de páginas, componentes, serviços e rotas
public/                   # Logo, imagens e placeholder local
```

Os serviços adaptam os identificadores, relacionamentos e URLs do contrato
`VideoOutput` da API para o formato usado pelos componentes. A paginação usa os
metadados fornecidos pela API; o portal não mantém uma cópia local do catálogo.

`FavoritesProvider` compartilha os IDs e o estado das operações entre todas as
aparições do mesmo filme. As alterações passam pelos Route Handlers, verificam a
origem da requisição e são persistidas na API. O estado da conta anterior é
limpo nas transições de autenticação.

### Autenticação e conta

- Somente contas `cliente` iniciam sessão no portal. O cadastro público fixa esse
  perfil e não aceita que o visitante envie outra role.
- O JWT fica no cookie `codeflix_portal_session`, HttpOnly e SameSite=Lax, com
  validade definida pela API. Em produção, o cookie também usa Secure e exige HTTPS.
- O JWT não é devolvido ao JavaScript do navegador. As páginas e rotas do servidor
  o encaminham como Bearer para a API.
- O menu do header oferece **Conta** e **Sair**. A sessão é validada em
  `/auth/session/api`; sair apaga o cookie e abre o login.
- Em `/account`, alterar apenas o nome dispensa a senha atual. Trocar email ou
  senha exige essa confirmação. Deixar a nova senha vazia preserva a anterior.
- O salvamento atualiza a identidade exibida e o cookie de sessão. Troca de senha
  invalida os tokens anteriores na API. Não há refresh automático.
- A página de recuperação de senha existe, mas o envio de recuperação ainda não
  está integrado a um serviço.

### Catálogo e favoritos

A API filtra categorias ativas e vídeos publicados antes de contar e paginar.
O portal exige login para consultar o catálogo. Mídias ausentes usam placeholder
ou mensagem de reprodução indisponível. As prévias utilizam a URL do trailer.

O Next Image permite imagens de `res.cloudinary.com` e `m.media-amazon.com`,
conforme `next.config.ts`. Novos domínios de imagem precisam ser autorizados ali.

Os favoritos pertencem exclusivamente ao usuário autenticado. Remover o último
item de uma página pode redirecionar para a última página válida. Registros
não publicados deixam de aparecer nas consultas, conforme a regra da API.

## Rotas principais

| Rota do portal | Responsabilidade |
| --- | --- |
| `/` | Catálogo inicial |
| `/search?title=texto&category=UUID&page=1` | Busca combinada e paginação |
| `/movie/watch/:id` | Reprodução do vídeo |
| `/favorites` | Favoritos da conta |
| `/account` | Edição dos dados do cliente |
| `/auth/login` | Login |
| `/auth/register` | Cadastro de cliente |
| `/auth/forgot-password` | Interface de recuperação ainda sem integração |

As ações usam rotas locais como `POST /auth/login/api`, `GET /auth/session/api`,
`POST /auth/logout/api`, `PATCH /account/api` e `/api/favorites`. A API NestJS é
chamada pelo servidor Next.js, não diretamente pelos componentes do navegador.

## Execução com Docker

1. Configure a API, as chaves e o banco seguindo o
   [guia integrado](../README.docker.md).
2. Na raiz do repositório, execute:

   ```bash
   docker compose up -d --build app portal
   docker compose logs -f portal
   ```

3. Acesse http://localhost:3002. Crie uma conta em `/auth/register` e entre.
4. Cadastre e publique vídeos pelo painel, ou execute o seed opcional da API
   para experimentar as listagens. O seed não inclui arquivos reproduzíveis.

O Compose configura `API_URL` e `AUTH_API_URL` como `http://app:3000`, um endereço
interno acessível pelo servidor Next.js. A porta 3000 do container do portal é
publicada como 3002 na máquina.

## Execução local

Pré-requisitos: Node.js 24, npm e a API NestJS disponível, com migrations aplicadas.

1. Entre na pasta e instale as dependências:

   ```bash
   cd user-portal-codeflix-next
   npm ci
   ```

2. Se `.env.local` ainda não existir, copie o exemplo:

   ```bash
   cp .env.example .env.local
   ```

3. Configure os endereços da API nesse arquivo:

   ```dotenv
   AUTH_API_URL=http://localhost:3000
   API_URL=http://localhost:3000
   ```

   `AUTH_API_URL` atende autenticação e conta; `API_URL` atende o catálogo e as
   consultas de favoritos. Ambas são variáveis do servidor e não usam o prefixo
   `NEXT_PUBLIC_`. Se houver uma configuração antiga de JSON Server, substitua-a
   pelo endereço da API NestJS.

4. Inicie o servidor:

   ```bash
   npm run dev -- --port 3002
   ```

5. Abra http://localhost:3002 e registre ou utilize uma conta `cliente`.

## Build e verificações

Na pasta do portal:

```bash
npm test -- --runInBand
npm run lint
npm run format:check
npx tsc --noEmit
npm run build
```

Para testar somente um formulário:

```bash
npm test -- --runInBand app/__tests__/auth/account-form.spec.tsx
```

Os testes verificam autenticação, edição de conta, cookies, catálogo, filtros,
paginação, navegação e favoritos. `npm run format` altera a formatação dos arquivos.

Para executar o build de produção:

```bash
npm run build
npm run start -- --port 3002
```

Mantenha a API acessível ao processo Next.js e as variáveis de ambiente
configuradas. O build usa `next/font/google` para as fontes Geist; um ambiente
sem cache precisa conseguir baixar essas fontes. Para usar as sessões em produção,
disponibilize o portal por HTTPS por causa do cookie Secure.

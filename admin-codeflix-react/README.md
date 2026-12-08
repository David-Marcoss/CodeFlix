# CodeFlix — Painel administrativo

Aplicação React para administrar o catálogo e os usuários do CodeFlix. Consome a
[API NestJS](../admin-codeflix-nest/README.md), que concentra as regras de negócio,
autorização e persistência. O painel não acessa o banco de dados diretamente.

## Responsabilidades

- Exibir na home `/` um dashboard com os totais de vídeos, categorias, gêneros,
  membros do elenco e usuários, além dos cinco vídeos mais recentes.
- Criar, consultar, editar e excluir categorias, gêneros, atores e diretores.
- Administrar vídeos, seus relacionamentos, classificação e publicação.
- Enviar banner, thumbnails, vídeo e trailer, acompanhando progresso,
  cancelamento, sucesso e falhas dos uploads.
- Gerenciar contas com perfil `admin` ou `cliente`.
- Autenticar administradores e manter a sessão da aba.
- Oferecer layout responsivo e alternância entre temas claro e escuro.

## Tecnologias

| Tecnologia | Responsabilidade |
| --- | --- |
| React 19 e TypeScript | Componentes, tipagem e interface |
| Vite 8 | Servidor de desenvolvimento e build |
| React Router | Rotas do painel sem recarregar a página |
| Redux Toolkit e React Redux | Estado de autenticação e de uploads |
| RTK Query | Consultas, mutations, cache e invalidação dos dados da API |
| Material UI, MUI X Data Grid e Emotion | Layout, componentes, tabelas e estilos por tema |
| React Hook Form e Zod | Estado e validação dos formulários |
| Axios | Envio multipart de arquivos com progresso e cancelamento |
| Notistack | Notificações de resultado das operações |
| Jest, Testing Library e MSW | Testes e simulação dos contratos HTTP |
| Oxlint e Oxfmt | Lint e formatação |

As versões completas ficam em `package.json`; `package-lock.json` fixa as versões
instaladas por `npm ci`.

## Arquitetura e organização

A aplicação é organizada por funcionalidade em `src/features`. Cada módulo reúne
páginas, formulários, consultas à API e seus testes.

```text
src/
├── app/                  # Store Redux, tipos e hooks tipados
├── components/           # Layout, header, menu, seleção e upload reutilizáveis
├── features/
│   ├── api/              # Cliente RTK Query compartilhado e Bearer token
│   ├── auth/             # Estado de autenticação
│   ├── dashboard/        # Indicadores e vídeos recentes
│   ├── categories/       # CRUD de categorias
│   ├── genres/           # CRUD de gêneros
│   ├── castMembers/      # CRUD de atores e diretores
│   ├── videos/           # CRUD, formulários e relacionamentos dos vídeos
│   ├── uploads/          # Estado, envio e acompanhamento dos arquivos
│   └── users/            # Gerenciamento de contas
├── router/               # Associação entre URLs e páginas
└── shared/
    ├── auth/             # Login, restauração e encerramento da sessão
    ├── config/           # Paletas dos temas
    ├── contexts/         # Compartilhamento do tema
    ├── environments/     # Endereço da API
    ├── middleware/       # Reação às ações de upload e cancelamento
    ├── mock/             # Dados de teste
    ├── types/            # Contratos compartilhados
    └── utils/            # Helpers, incluindo renderização dos testes
```

### Fluxo de dados

1. A rota renderiza a página da funcionalidade dentro de `Layout`.
2. Os formulários validam os dados e acionam uma mutation do RTK Query.
3. O cliente compartilhado adiciona o Bearer JWT e chama a API.
4. A API valida permissões e regras, persiste os dados e devolve o resultado.
5. As tags de cache invalidadas atualizam as consultas afetadas.

Os dados de categorias e elenco são carregados pela API; não há um segundo
catálogo local mantido por reducers. O dashboard usa `meta.total` das coleções,
com páginas pequenas, e reaproveita a consulta de vídeos para a lista recente.
Não calcula os totais a partir da quantidade de linhas da primeira página.

Nos uploads, a aplicação primeiro salva os metadados do vídeo e depois envia os
arquivos por `PATCH /videos/:id`. O listener Redux inicia o envio e propaga o
cancelamento. Progresso, erros e conclusão ficam disponíveis em `UploadList`.

### Autenticação

`AuthProvider` restaura a sessão e mostra o login quando necessário. Somente
usuários `admin` entram no painel. O token fica no `sessionStorage` da aba;
recarregar valida a identidade em `GET /auth/me`. Expiração ou resposta 401 limpa
a sessão e o cache. Uma resposta 403 representa falta de permissão.

A API decide se uma operação é permitida, incluindo a proteção do último
administrador e o bloqueio de exclusão da própria conta. O cliente exibe os erros
retornados. Não há refresh token automático.

## Rotas principais

| Rota | Página |
| --- | --- |
| `/` | Dashboard |
| `/categories` | Categorias |
| `/genres` | Gêneros |
| `/cast-members` | Membros do elenco |
| `/videos` | Vídeos |
| `/users` | Usuários |

Os módulos de cadastro usam os sufixos `/create` e `/edit/:id`. Sem sessão, o
formulário de login é apresentado pelo `AuthProvider`, preservando a URL acessada.

## Execução com Docker

1. Configure a API e crie o primeiro administrador conforme o
   [guia integrado](../README.docker.md).
2. Na raiz do repositório, execute:

   ```bash
   docker compose up -d --build app admin
   docker compose logs -f admin
   ```

3. Acesse http://localhost:5173 e entre com uma conta `admin`.

O Dockerfile do painel usa Node.js 24. Para trocar a porta publicada, utilize
`ADMIN_PORT`, conforme o guia integrado.

## Execução local

Pré-requisitos: Node.js 24, npm e a API configurada, com migrations aplicadas e um
administrador cadastrado.

1. Entre na pasta e instale as dependências:

   ```bash
   cd admin-codeflix-react
   npm ci
   ```

2. Confira `src/shared/environments/environment.ts`. O valor atual de
   `Enviroment.API_URL` é `http://localhost:3000`, usado tanto na autenticação
   quanto nas consultas e uploads. Altere esse endereço se a API estiver em outro
   host ou porta; ele não é lido de um arquivo `.env` atualmente.
3. Inicie a aplicação:

   ```bash
   npm run dev -- --port 5173 --strictPort
   ```

4. Abra http://localhost:5173 e entre com o administrador.

O Vite também disponibiliza o proxy `/api`, cujo destino é controlado por
`API_PROXY_TARGET` e assume `http://localhost:3000` fora do Docker. O proxy remove
esse prefixo ao encaminhar a chamada; as consultas atuais usam a URL absoluta
configurada em `Enviroment.API_URL`.

## Build e verificações

Execute na pasta do painel:

```bash
npm run type-check
npm run lint
npm run format:check
npm test -- --runInBand
npm run build
```

Para um teste específico, passe seu caminho ao Jest:

```bash
npm test -- --runInBand src/features/dashboard/Dashboard.spec.tsx
```

`npm run test:watch` acompanha alterações e `npm run test:coverage` gera a
cobertura. `npm run lint:fix` e `npm run format` alteram os arquivos.

O build gera `dist/`. Para conferir esse resultado localmente:

```bash
npm run preview -- --port 4173
```

Em uma hospedagem estática, configure o fallback das rotas para `index.html` e
ajuste a URL pública da API antes do build. `preview` serve para conferir o build,
não substitui a configuração da hospedagem.

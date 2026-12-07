# CodeFlix — Portal do cliente

Portal em Next.js, React, TypeScript, Tailwind CSS e Zod.

## Executar

Na raiz do monorepo, siga o [guia Docker](../README.docker.md) e execute
`docker compose up --build`. O portal fica em <http://localhost:3002>.
O Compose configura `API_URL` e `AUTH_API_URL` como `http://app:3000` para a API Nest.

Para executar o portal fora do Docker, com a API Nest configurada e disponível:

```bash
npm ci
cp .env.example .env.local
npm run dev -- --port 3002
```

`AUTH_API_URL` aponta para a API real de autenticação (padrão
`http://localhost:3000`). Essa variável é usada somente pelo servidor Next.js.
`API_URL` aponta para o catálogo real (padrão `http://localhost:3000`).
Se existir um `.env.local` antigo, atualize `API_URL` para a API Nest.
O portal não depende de JSON Server nem de `db.json`.

## Catálogo

- É necessário entrar para acessar o catálogo. O servidor Next encaminha o JWT
  do cookie HttpOnly como Bearer para `/catalog/*`; sessões inválidas voltam ao login.
- A página inicial mostra os filmes publicados mais recentes e seções por
  categoria ativa. O destaque usa o filme mais recente retornado pela API.
- O menu carrega as categorias cadastradas no sistema. `Ver todos` e os links do
  menu abrem `/search?category=UUID`; a busca permite combinar `title`, `category`
  e `page`, preservando os filtros na paginação.
- Os serviços convertem `{ data, meta }`, UUIDs, nomes dos relacionamentos e URLs
  de mídia para os componentes existentes. As imagens do Cloudinary são aceitas
  pelo Next; mídias ausentes usam um placeholder local. As prévias usam o trailer,
  e o player usa a URL real do vídeo.
- Catálogo vazio, filme inexistente e API indisponível têm estados próprios.
  Rascunhos não são enviados ao portal. Os endpoints administrativos permanecem
  restritos aos administradores.

## Favoritos

- Clientes podem adicionar e remover filmes pelo coração nos cards, nos detalhes
  exibidos ao passar o mouse e no destaque da página inicial.
- **Meus favoritos**, no menu, abre `/favorites` com a lista paginada e um estado
  vazio com acesso ao catálogo. Remover um filme nessa página atualiza a lista;
  se a última página ficar vazia, o portal volta à última página válida.
- O estado é carregado da API e compartilhado entre as várias aparições do mesmo
  filme. Botões mostram o envio em andamento e permitem tentar novamente em caso
  de erro. Recarregar o portal preserva os favoritos no banco.
- O servidor Next encaminha a sessão HttpOnly para `/me/favorites`; o token fica
  no servidor. As mudanças verificam a origem da requisição. Ao sair e entrar
  com outra conta, o estado anterior é descartado.
- A lista pertence à conta autenticada e considera apenas filmes publicados.
  Administradores não usam os endpoints de favoritos do cliente.

## Cadastro e autenticação

- `/auth/register`: nome, email, senha de 8 a 128 caracteres e confirmação.
  Cria um usuário `cliente` via `POST /auth/register` da API e direciona ao login.
  O perfil não é escolhido pelo visitante; o endpoint público rejeita `role`.
- `/auth/login`: autentica em `POST /auth/login` e direciona ao início.
  Somente contas `cliente` podem iniciar uma sessão no portal.
- O servidor Next.js guarda o JWT em cookie HttpOnly, SameSite=Lax, com duração
  definida pela API (uma hora por padrão) e Secure em produção com HTTPS.
  O token não é retornado ao JavaScript do navegador.
- O cabeçalho consulta a sessão em `/auth/session/api`, que valida o token em
  `GET /auth/me` da API. Recarregar a página mantém a sessão dentro da validade;
  uma sessão expirada ou revogada é removida. **Sair** apaga o cookie e abre o login.
- Email duplicado, credenciais inválidas, campos incorretos e indisponibilidade
  são mostrados nos formulários. Requisições de outra origem são rejeitadas.
- Não há renovação automática de token. Um token copiado continua válido até
  expirar ou ser invalidado pela API. Recuperação de senha fica para outra etapa.

## Verificação

```bash
npm test -- --runInBand
npm run lint
npm run build
```

Os testes cobrem autenticação, contrato com a API, cookies, catálogo,
filtros, paginação, navegação e tratamento de erros.

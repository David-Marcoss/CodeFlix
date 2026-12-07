# CodeFlix — Portal do cliente

Portal em Next.js, React, TypeScript, Tailwind CSS e Zod.

## Executar

Na raiz do monorepo, siga o [guia Docker](../README.docker.md) e execute
`docker compose up --build`. O portal fica em <http://localhost:3002>.
O Compose configura `AUTH_API_URL=http://app:3000` para a API Nest.

Para executar o portal fora do Docker, com a API Nest configurada e disponível:

```bash
npm ci
cp .env.example .env.local
npm run api:local
# Em outro terminal:
npm run dev -- --port 3002
```

`AUTH_API_URL` aponta para a API real de autenticação (padrão
`http://localhost:3000`). Essa variável é usada somente pelo servidor Next.js.
`API_URL` continua apontando para o catálogo simulado nesta etapa
(padrão `http://localhost:3001`).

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
  expirar ou ser invalidado pela API. Recuperação de senha e integração do
  catálogo com a API real ficam para outra etapa.

## Verificação

```bash
npm test -- --runInBand
npm run lint
npm run build
```

Os testes de autenticação cobrem formulários, contrato com a API, cookies,
restrição de perfil, sessão, saída e tratamento de erros.

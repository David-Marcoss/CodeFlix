import { Provider } from "react-redux"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import { makeStore } from "../../app/store"
import { apiSlice } from "../api/apiSlice"
import { Enviroment } from "../../shared/environments/environment"
import type { User } from "../../shared/types/user"
import UserForm from "./UserForm"
import UsersList from "./UsersList"

jest.mock("notistack", () => ({ enqueueSnackbar: jest.fn() }))

const server = setupServer()
const api = Enviroment.API_URL
const client: User = {
  user_id: "user-id",
  name: "Maria",
  email: "maria@example.com",
  role: "cliente",
  created_at: "2026-12-03",
  updated_at: "2026-12-03",
}
const stores: ReturnType<typeof makeStore>[] = []
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => {
  server.resetHandlers()
  stores.forEach(store => store.dispatch(apiSlice.util.resetApiState()))
  stores.length = 0
})
afterAll(() => server.close())

function setupForm(user?: User) {
  const store = makeStore()
  stores.push(store)
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={["/form"]}>
        <Routes>
          <Route path="/form" element={<UserForm user={user} />} />
          <Route path="/users" element={<div>Lista de usuários</div>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
  return userEvent.setup()
}

test("valida os campos obrigatórios junto aos inputs", async () => {
  const user = setupForm()
  await user.click(screen.getByRole("button", { name: "Salvar" }))
  expect(screen.getByLabelText(/Nome/)).toHaveAccessibleDescription(
    "Informe um nome com até 255 caracteres.",
  )
  expect(screen.getByLabelText(/E-mail/)).toHaveAccessibleDescription(
    "Informe um e-mail válido.",
  )
  expect(screen.getByLabelText(/^Senha/)).toHaveAccessibleDescription(
    "A senha deve ter entre 8 e 128 caracteres.",
  )
})

test("cria usuário cliente com os campos básicos", async () => {
  let body: unknown
  server.use(
    http.post(`${api}/users`, async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ data: client }, { status: 201 })
    }),
  )
  const user = setupForm()
  await user.type(screen.getByLabelText(/Nome/), "Maria")
  await user.type(screen.getByLabelText(/E-mail/), "maria@example.com")
  await user.type(screen.getByLabelText(/^Senha/), "minha-senha-123")
  await user.click(screen.getByRole("button", { name: "Salvar" }))
  await screen.findByText("Lista de usuários")
  expect(body).toEqual({
    name: "Maria",
    email: "maria@example.com",
    password: "minha-senha-123",
    role: "cliente",
  })
})

test("permite selecionar admin e mostra e-mail duplicado junto ao campo", async () => {
  let body: unknown
  server.use(
    http.post(`${api}/users`, async ({ request }) => {
      body = await request.json()
      return HttpResponse.json(
        { message: "E-mail já cadastrado." },
        { status: 409 },
      )
    }),
  )
  const user = setupForm()
  await user.type(screen.getByLabelText(/Nome/), "Maria")
  await user.type(screen.getByLabelText(/E-mail/), "maria@example.com")
  await user.type(screen.getByLabelText(/^Senha/), "minha-senha-123")
  await user.click(screen.getByRole("combobox", { name: "Perfil" }))
  await user.click(screen.getByRole("option", { name: "Admin" }))
  await user.click(screen.getByRole("button", { name: "Salvar" }))
  await waitFor(() =>
    expect(screen.getByLabelText(/E-mail/)).toHaveAccessibleDescription(
      "E-mail já cadastrado.",
    ),
  )
  expect(body).toMatchObject({ role: "admin" })
})

test("edita sem enviar senha quando o campo está vazio", async () => {
  let body: unknown
  server.use(
    http.patch(`${api}/users/${client.user_id}`, async ({ request }) => {
      body = await request.json()
      return HttpResponse.json({ data: client })
    }),
  )
  const user = setupForm(client)
  expect(screen.getByLabelText("Nova senha")).toHaveValue("")
  await user.clear(screen.getByLabelText(/Nome/))
  await user.type(screen.getByLabelText(/Nome/), "Maria atualizada")
  await user.click(screen.getByRole("button", { name: "Salvar" }))
  await screen.findByText("Lista de usuários")
  expect(body).toEqual({
    name: "Maria atualizada",
    email: client.email,
    role: "cliente",
  })
})

test("envia nova senha quando preenchida e mantém erro de regra de negócio visível", async () => {
  let body: unknown
  server.use(
    http.patch(`${api}/users/${client.user_id}`, async ({ request }) => {
      body = await request.json()
      return HttpResponse.json(
        { message: "Não é possível alterar o perfil do último administrador." },
        { status: 409 },
      )
    }),
  )
  const user = setupForm(client)
  await user.type(screen.getByLabelText("Nova senha"), "nova-senha-123")
  await user.click(screen.getByRole("button", { name: "Salvar" }))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "último administrador",
  )
  expect(body).toMatchObject({ password: "nova-senha-123" })
})

test("lista, pesquisa por nome/e-mail e pede confirmação antes de excluir", async () => {
  const queries: URLSearchParams[] = []
  let deletes = 0
  server.use(
    http.get(`${api}/users`, ({ request }) => {
      queries.push(new URL(request.url).searchParams)
      return HttpResponse.json({
        data: deletes ? [] : [client],
        meta: {
          current_page: 1,
          per_page: 10,
          total: deletes ? 0 : 1,
          last_page: 1,
        },
      })
    }),
    http.delete(`${api}/users/${client.user_id}`, () => {
      deletes++
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const store = makeStore()
  stores.push(store)
  render(
    <Provider store={store}>
      <MemoryRouter>
        <UsersList />
      </MemoryRouter>
    </Provider>,
  )
  const user = userEvent.setup()
  await screen.findByText(client.email)
  expect(queries[0].get("page")).toBe("1")
  expect(queries[0].get("per_page")).toBe("10")
  await user.type(
    screen.getByLabelText("Pesquisar por nome ou e-mail"),
    "Maria",
  )
  await waitFor(() =>
    expect(queries.some(query => query.get("filter") === "Maria")).toBe(true),
  )
  await user.click(await screen.findByRole("button", { name: "Excluir Maria" }))
  const dialog = screen.getByRole("dialog", { name: "Excluir usuário" })
  expect(deletes).toBe(0)
  await user.click(within(dialog).getByRole("button", { name: "Cancelar" }))
  expect(deletes).toBe(0)
  await user.click(await screen.findByRole("button", { name: "Excluir Maria" }))
  await user.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Excluir" }),
  )
  await waitFor(() => expect(deletes).toBe(1))
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  )
})

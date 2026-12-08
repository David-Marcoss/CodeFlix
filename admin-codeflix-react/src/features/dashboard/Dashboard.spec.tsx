import { screen, waitFor, within } from "@testing-library/react"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import Dashboard from "./Dashboard"
import { Enviroment } from "../../shared/environments/environment"
import { videosMock } from "../../shared/mock/videosMock"
import { renderWithProviders } from "../../shared/utils/test-utils"
import type { AppStore } from "../../app/store"
import { apiSlice } from "../api/apiSlice"

const resources = [
  { title: "Vídeos", endpoint: "/videos", to: "/videos", total: 1234 },
  {
    title: "Categorias",
    endpoint: "/categories",
    to: "/categories",
    total: 18,
  },
  { title: "Gêneros", endpoint: "/genres", to: "/genres", total: 27 },
  {
    title: "Membros do elenco",
    endpoint: "/cast-member",
    to: "/cast-members",
    total: 132,
  },
  { title: "Usuários", endpoint: "/users", to: "/users", total: 63 },
]
const requests: { endpoint: string; params: URLSearchParams }[] = []
const stores: AppStore[] = []
const api = Enviroment.API_URL

function handlers(empty = false) {
  return resources.map(({ endpoint, total }) =>
    http.get(`${api}${endpoint}`, ({ request }) => {
      const params = new URL(request.url).searchParams
      requests.push({ endpoint, params })
      const perPage = Number(params.get("per_page"))
      return HttpResponse.json({
        data:
          !empty && endpoint === "/videos" ? videosMock.slice(0, perPage) : [],
        meta: {
          current_page: 1,
          per_page: perPage,
          last_page: empty ? 0 : Math.ceil(total / perPage),
          total: empty ? 0 : total,
        },
      })
    }),
  )
}

const server = setupServer(...handlers())
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
beforeEach(() => {
  window.history.replaceState({}, "", "/")
  requests.length = 0
})
afterEach(() => {
  server.resetHandlers()
  stores.forEach(store => store.dispatch(apiSlice.util.resetApiState()))
  stores.length = 0
})
afterAll(() => server.close())

function setup() {
  const result = renderWithProviders(<Dashboard />)
  stores.push(result.store)
  return result
}

test("exibe na home os totais da API e somente os cinco vídeos recentes", async () => {
  setup()
  expect(
    screen.getByRole("heading", { name: "Dashboard", level: 1 }),
  ).toBeInTheDocument()
  expect(
    screen.getByLabelText("Carregando total de vídeos"),
  ).toBeInTheDocument()
  expect(
    screen.getByRole("status", { name: "Carregando vídeos recentes" }),
  ).toBeInTheDocument()

  for (const { title, total, to } of resources) {
    const card = screen.getByRole("link", { name: title })
    expect(card).toHaveAttribute("href", to)
    expect(
      await within(card).findByText(total.toLocaleString("pt-BR")),
    ).toBeInTheDocument()
  }
  const table = await screen.findByRole("table", { name: "Vídeos recentes" })
  expect(within(table).getAllByRole("row")).toHaveLength(6)
  expect(
    within(table).getByRole("link", { name: videosMock[0].title }),
  ).toHaveAttribute("href", `/videos/edit/${videosMock[0].id}`)
  expect(within(table).getAllByText("Publicado").length).toBeGreaterThan(0)
  expect(within(table).getAllByText("Não publicado").length).toBeGreaterThan(0)
  expect(screen.queryByText(videosMock[5].title)).not.toBeInTheDocument()
  expect(requests).toHaveLength(5)
  for (const { endpoint, params } of requests) {
    expect(params.get("page")).toBe("1")
    expect(params.get("per_page")).toBe(endpoint === "/videos" ? "5" : "1")
  }
})

test("mostra totais zerados e permite criar o primeiro vídeo", async () => {
  server.use(...handlers(true))
  setup()
  for (const { title } of resources) {
    expect(
      await within(screen.getByRole("link", { name: title })).findByText("0"),
    ).toBeInTheDocument()
  }
  expect(
    await screen.findByText("Nenhum vídeo cadastrado."),
  ).toBeInTheDocument()
  expect(screen.getByRole("link", { name: "Criar vídeo" })).toHaveAttribute(
    "href",
    "/videos/create",
  )
  expect(screen.queryByRole("alert")).not.toBeInTheDocument()
})

test("preserva os outros totais em uma falha parcial e permite tentar novamente", async () => {
  server.use(
    http.get(`${api}/users`, () =>
      HttpResponse.json({ message: "Indisponível" }, { status: 503 }),
    ),
  )
  const { user } = setup()
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Não foi possível carregar: Usuários.",
  )
  const userCard = screen.getByRole("link", { name: "Usuários" })
  expect(within(userCard).getByText("—")).toBeInTheDocument()
  expect(within(userCard).queryByText("0")).not.toBeInTheDocument()
  expect(
    await within(screen.getByRole("link", { name: "Vídeos" })).findByText(
      "1.234",
    ),
  ).toBeInTheDocument()
  server.use(
    http.get(`${api}/users`, () =>
      HttpResponse.json({
        data: [],
        meta: { total: 64, current_page: 1, per_page: 1, last_page: 64 },
      }),
    ),
  )
  const refresh = await screen.findByRole("button", { name: "Atualizar" })
  await user.click(refresh)
  expect(await within(userCard).findByText("64")).toBeInTheDocument()
  await waitFor(() =>
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
  )
  await waitFor(() => expect(requests.length).toBeGreaterThanOrEqual(8))
})

test("diferencia uma falha na busca dos vídeos de um catálogo vazio", async () => {
  server.use(
    http.get(`${api}/videos`, () =>
      HttpResponse.json({ message: "Indisponível" }, { status: 500 }),
    ),
  )
  setup()
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Não foi possível carregar: Vídeos.",
  )
  expect(
    screen.getByText("Não foi possível carregar os vídeos recentes."),
  ).toBeInTheDocument()
  expect(screen.queryByText("Nenhum vídeo cadastrado.")).not.toBeInTheDocument()
  expect(
    await within(screen.getByRole("link", { name: "Categorias" })).findByText(
      "18",
    ),
  ).toBeInTheDocument()
})

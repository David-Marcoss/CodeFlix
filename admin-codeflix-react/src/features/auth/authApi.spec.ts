import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import { makeStore } from "../../app/store"
import { apiSlice } from "../api/apiSlice"
import { getAccessToken, logoutSession } from "../../shared/auth/authService"
import { Enviroment } from "../../shared/environments/environment"

jest.mock("../../shared/auth/authService", () => ({
  getAccessToken: jest.fn(),
  logoutSession: jest.fn(),
}))
const server = setupServer()
beforeAll(() => server.listen())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())
const testApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    authProbe: builder.query<{ authorization: string | null }, void>({
      query: () => "/auth-probe",
    }),
  }),
})

test("envia o token de acesso no cabeçalho da API", async () => {
  server.use(
    http.get(`${Enviroment.API_URL}/auth-probe`, ({ request }) =>
      HttpResponse.json({
        authorization: request.headers.get("authorization"),
      }),
    ),
  )
  jest.mocked(getAccessToken).mockResolvedValueOnce("novo-token")
  const store = makeStore({ auth: { isAuthenticated: true, isLoading: false } })
  const request = store.dispatch(testApi.endpoints.authProbe.initiate())
  await expect(request.unwrap()).resolves.toEqual({
    authorization: "Bearer novo-token",
  })
  request.unsubscribe()
  store.dispatch(apiSlice.util.resetApiState())
})

test("token expirado encerra sessão sem enviar requisição", async () => {
  jest.mocked(getAccessToken).mockRejectedValueOnce(new Error("expired"))
  const store = makeStore({
    auth: { isAuthenticated: true, isLoading: false, token: "antigo" },
  })
  const request = store.dispatch(testApi.endpoints.authProbe.initiate())
  await request
  expect(store.getState().api.queries).toEqual({})
  expect(store.getState().auth.isAuthenticated).toBe(false)
  expect(store.getState().auth.token).toBeUndefined()
  request.unsubscribe()
  store.dispatch(apiSlice.util.resetApiState())
})

test.each([401, 403])(
  "trata HTTP %s sem confundir autenticação e permissão",
  async status => {
    server.use(
      http.get(`${Enviroment.API_URL}/auth-probe`, () =>
        HttpResponse.json({ message: "Negado" }, { status }),
      ),
    )
    jest.mocked(getAccessToken).mockResolvedValueOnce("token-atual")
    const store = makeStore({
      auth: { isAuthenticated: true, isLoading: false, token: "token-atual" },
    })
    const request = store.dispatch(testApi.endpoints.authProbe.initiate())
    await request
    expect(store.getState().auth.isAuthenticated).toBe(status === 403)
    expect(logoutSession).toHaveBeenCalledTimes(status === 401 ? 1 : 0)
    request.unsubscribe()
    store.dispatch(apiSlice.util.resetApiState())
  },
)

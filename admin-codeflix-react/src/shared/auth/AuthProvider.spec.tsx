import { StrictMode } from "react"
import { Provider } from "react-redux"
import { configureStore } from "@reduxjs/toolkit"
import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { authReducer } from "../../features/auth/authSlice"
import { AuthProvider } from "./AuthProvider"
import {
  AUTH_STORAGE_KEY,
  getAccessToken,
  getAuthSession,
  loginWithPassword,
  logoutSession,
  restoreSession,
} from "./authService"
import type { User } from "../types/user"

jest.mock("../../features/api/apiSlice", () => ({
  apiSlice: { util: { resetApiState: () => ({ type: "api/reset" }) } },
}))
const user: User = {
  user_id: "admin-id",
  name: "Admin",
  email: "admin@example.com",
  role: "admin",
  created_at: "2026-12-03",
  updated_at: "2026-12-03",
}
const token = (expires = 3600) =>
  `header.${btoa(JSON.stringify({ sub: user.user_id, exp: Math.floor(Date.now() / 1000) + expires }))}.signature`
const tokens = (role: User["role"] = "admin", expires = 3600) => ({
  data: {
    access_token: token(expires),
    expires_in: expires,
    user: { ...user, role },
  },
})
let fetchMock: jest.SpiedFunction<typeof fetch>
beforeEach(() => {
  sessionStorage.clear()
  fetchMock = jest.spyOn(globalThis, "fetch")
})
afterEach(() => {
  act(() => logoutSession())
  fetchMock.mockRestore()
  jest.useRealTimers()
})

function setup() {
  const store = configureStore({ reducer: { auth: authReducer } })
  render(
    <StrictMode>
      <Provider store={store}>
        <AuthProvider>
          <div>Área protegida</div>
        </AuthProvider>
      </Provider>
    </StrictMode>,
  )
  return store
}
async function fillLogin() {
  const input = userEvent.setup()
  await input.type(await screen.findByLabelText(/E-mail/), user.email)
  await input.type(screen.getByLabelText(/Senha/), "minha-senha")
  await input.click(screen.getByRole("button", { name: "Entrar" }))
}

test("autentica pelo formulário local usando JSON e limpa a sessão ao sair", async () => {
  fetchMock.mockResolvedValueOnce(Response.json(tokens()))
  const store = setup()
  await fillLogin()
  await screen.findByText("Área protegida")
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock.mock.calls[0][0]).toMatch(/\/auth\/login$/)
  expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({
    email: user.email,
    password: "minha-senha",
  })
  expect(store.getState().auth.userDetails?.name).toBe("Admin")
  expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeTruthy()
  act(() => logoutSession())
  expect(store.getState().auth.isAuthenticated).toBe(false)
  expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
  expect(screen.getByLabelText(/Senha/)).toHaveValue("")
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test("mostra erro de credenciais sem liberar as telas", async () => {
  fetchMock.mockResolvedValueOnce(
    Response.json({ message: "E-mail ou senha inválidos." }, { status: 401 }),
  )
  setup()
  await fillLogin()
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "E-mail ou senha inválidos",
  )
  expect(screen.queryByText("Área protegida")).not.toBeInTheDocument()
})

test("recusa clientes e descarta seu token", async () => {
  fetchMock.mockResolvedValueOnce(Response.json(tokens("cliente")))
  setup()
  await fillLogin()
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "restrito a administradores",
  )
  expect(getAuthSession()).toBeUndefined()
  expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
})

test("restaura a aba consultando a identidade e compartilha a chamada no StrictMode", async () => {
  const savedToken = token()
  sessionStorage.setItem(AUTH_STORAGE_KEY, savedToken)
  fetchMock.mockResolvedValueOnce(Response.json({ data: user }))
  setup()
  expect(screen.getByRole("status")).toBeInTheDocument()
  await screen.findByText("Área protegida")
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock.mock.calls[0][0]).toMatch(/\/auth\/me$/)
  expect(fetchMock.mock.calls[0][1]?.headers).toEqual({
    Authorization: `Bearer ${savedToken}`,
  })
})

test.each(["expired", "invalid", "client"])(
  "descarta sessão restaurada %s",
  async state => {
    sessionStorage.setItem(
      AUTH_STORAGE_KEY,
      token(state === "expired" ? -1 : 3600),
    )
    fetchMock.mockResolvedValueOnce(
      state === "client"
        ? Response.json({ data: { ...user, role: "cliente" } })
        : new Response(null, { status: 401 }),
    )
    setup()
    await screen.findByLabelText(/E-mail/)
    expect(screen.queryByText("Área protegida")).not.toBeInTheDocument()
    expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
  },
)

test("expira sem tentar renovar", async () => {
  jest.useFakeTimers()
  fetchMock.mockResolvedValueOnce(Response.json(tokens("admin", 2)))
  await loginWithPassword(user.email, "senha")
  await expect(getAccessToken()).resolves.toBeTruthy()
  jest.advanceTimersByTime(2100)
  await expect(getAccessToken()).resolves.toBeUndefined()
  expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test.each(["login", "restore"])(
  "resposta atrasada de %s não restaura sessão após logout",
  async action => {
    let resolve!: (response: Response) => void
    fetchMock.mockReturnValueOnce(
      new Promise(done => {
        resolve = done
      }),
    )
    if (action === "restore") sessionStorage.setItem(AUTH_STORAGE_KEY, token())
    const pending =
      action === "login"
        ? loginWithPassword(user.email, "senha")
        : restoreSession()
    logoutSession()
    resolve(Response.json(action === "login" ? tokens() : { data: user }))
    await pending
    expect(getAuthSession()).toBeUndefined()
    expect(sessionStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
  },
)

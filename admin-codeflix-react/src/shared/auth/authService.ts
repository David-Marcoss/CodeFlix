import { Enviroment } from "../environments/environment"
import type { User } from "../types/user"

export const AUTH_STORAGE_KEY = "codeflix.access_token"
type Session = {
  token: string
  expiresAt: number
  userDetails: User
}
type LoginResponse = {
  access_token: string
  expires_in: number
  user: User
}
let session: Session | undefined
let version = 0
let restoration: Promise<void> | undefined
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

export function subscribeAuth(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export function getAuthSession() {
  return session
}
function notify() {
  listeners.forEach(listener => listener())
}

export function logoutSession() {
  version++
  clearTimeout(timer)
  session = undefined
  restoration = undefined
  sessionStorage.removeItem(AUTH_STORAGE_KEY)
  notify()
}

function expiration(token: string) {
  try {
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    )
    return typeof payload.exp === "number" ? payload.exp * 1000 : 0
  } catch {
    return 0
  }
}

function saveSession(token: string, user: User) {
  const expiresAt = expiration(token)
  if (expiresAt <= Date.now())
    throw new Error("Sessão expirada. Entre novamente.")
  if (user.role !== "admin")
    throw new Error("Acesso ao painel restrito a administradores.")
  sessionStorage.setItem(AUTH_STORAGE_KEY, token)
  session = { token, expiresAt, userDetails: user }
  clearTimeout(timer)
  timer = setTimeout(
    logoutSession,
    Math.min(expiresAt - Date.now(), 2147483647),
  )
  notify()
}

export async function loginWithPassword(email: string, password: string) {
  const current = ++version
  let response: Response
  try {
    response = await fetch(`${Enviroment.API_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    })
  } catch {
    throw new Error("Não foi possível conectar ao serviço de autenticação.")
  }
  if (!response.ok) {
    throw new Error(
      response.status === 401
        ? "E-mail ou senha inválidos."
        : "Não foi possível entrar. Tente novamente.",
    )
  }
  const { data } = (await response.json()) as { data: LoginResponse }
  if (current !== version) return
  try {
    saveSession(data.access_token, data.user)
  } catch (error) {
    logoutSession()
    throw error
  }
}

export function restoreSession(): Promise<void> {
  if (session) return Promise.resolve()
  if (restoration) return restoration
  const token = sessionStorage.getItem(AUTH_STORAGE_KEY)
  if (!token) return Promise.resolve()
  if (expiration(token) <= Date.now()) {
    logoutSession()
    return Promise.resolve()
  }
  const current = version
  let pending!: Promise<void>
  pending = (async () => {
    try {
      const response = await fetch(`${Enviroment.API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) throw new Error("Sessão inválida")
      const { data } = (await response.json()) as { data: User }
      if (current === version) saveSession(token, data)
    } catch {
      if (current === version) logoutSession()
    } finally {
      if (restoration === pending) restoration = undefined
    }
  })()
  restoration = pending
  return pending
}

export async function getAccessToken(): Promise<string | undefined> {
  if (session && session.expiresAt <= Date.now()) logoutSession()
  return session?.token
}

export function updateSessionUser(user: User) {
  if (session?.userDetails.user_id !== user.user_id) return
  if (user.role !== "admin") {
    logoutSession()
    return
  }
  session = { ...session, userDetails: user }
  notify()
}

import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react"
import type { RootState } from "../../app/store"
import { getAccessToken, logoutSession } from "../../shared/auth/authService"
import { Enviroment } from "../../shared/environments/environment"

const baseUrl = Enviroment.API_URL

const rawBaseQuery = fetchBaseQuery({ baseUrl })
const authenticatedBaseQuery: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, options) => {
  const request = typeof args === "string" ? { url: args } : args
  const headers = new Headers()
  if (request.headers instanceof Headers) {
    request.headers.forEach((value, name) => headers.set(name, value))
  } else {
    const entries = Array.isArray(request.headers)
      ? request.headers
      : Object.entries(request.headers ?? {})
    for (const [name, value] of entries) {
      if (value !== undefined) headers.set(name, value)
    }
  }
  let token: string | undefined
  if ((api.getState() as RootState).auth.isAuthenticated) {
    try {
      token = await getAccessToken()
      if (!token) throw new Error("Sessão expirada")
      headers.set("Authorization", `Bearer ${token}`)
    } catch {
      logoutSession()
      api.dispatch({ type: "auth/logout" })
      api.dispatch(apiSlice.util.resetApiState())
      return {
        error: {
          status: 401,
          data: { message: "Sessão expirada. Entre novamente." },
        },
      }
    }
  }
  const result = await rawBaseQuery({ ...request, headers }, api, options)
  if (
    result.error?.status === 401 &&
    token &&
    (api.getState() as RootState).auth.token === token
  ) {
    logoutSession()
    api.dispatch({ type: "auth/logout" })
    api.dispatch(apiSlice.util.resetApiState())
  }
  return result
}

export const apiSlice = createApi({
  reducerPath: "api",
  tagTypes: ["Categories", "CastMembers", "Genres", "Videos", "Users"],
  endpoints: () => ({}),
  baseQuery: authenticatedBaseQuery,
})

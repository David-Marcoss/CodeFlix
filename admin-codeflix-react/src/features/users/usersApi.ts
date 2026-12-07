import { apiSlice } from "../api/apiSlice"
import type {
  CreateUser,
  UpdateUser,
  User,
  UserList,
} from "../../shared/types/user"
import type { SearchParams } from "../../shared/types/searchParams"

export const usersApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    getUsers: builder.query<
      UserList,
      SearchParams & { sort?: string; sort_dir?: "asc" | "desc" }
    >({
      query: ({ page = 1, perPage = 10, search = "", sort, sort_dir }) => {
        const params = new URLSearchParams({
          page: String(page),
          per_page: String(perPage),
          filter: search,
        })
        if (sort) {
          params.set("sort", sort)
          params.set("sort_dir", sort_dir ?? "asc")
        }
        return `/users?${params}`
      },
      providesTags: ["Users"],
    }),
    getUser: builder.query<{ data: User }, string>({
      query: id => `/users/${id}`,
      providesTags: ["Users"],
    }),
    createUser: builder.mutation<{ data: User }, CreateUser>({
      query: body => ({ url: "/users", method: "POST", body }),
      invalidatesTags: ["Users"],
    }),
    updateUser: builder.mutation<{ data: User }, UpdateUser>({
      query: ({ user_id, ...body }) => ({
        url: `/users/${user_id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Users"],
    }),
    deleteUser: builder.mutation<void, string>({
      query: id => ({ url: `/users/${id}`, method: "DELETE" }),
      invalidatesTags: ["Users"],
    }),
  }),
})
export const {
  useGetUsersQuery,
  useGetUserQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useDeleteUserMutation,
} = usersApi

export function userErrorMessage(error: unknown): string {
  const message = (error as { data?: { message?: string | string[] } })?.data
    ?.message
  return Array.isArray(message)
    ? message.join(" ")
    : (message ?? "Não foi possível concluir a operação. Tente novamente.")
}

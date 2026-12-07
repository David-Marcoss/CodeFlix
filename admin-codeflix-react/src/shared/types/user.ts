import type { Meta } from "./meta"

export type UserRole = "admin" | "cliente"
export type User = {
  user_id: string
  name: string
  email: string
  role: UserRole
  created_at: string
  updated_at: string
}
export type CreateUser = {
  name: string
  email: string
  password: string
  role: UserRole
}
export type UpdateUser = Partial<CreateUser> & { user_id: string }
export type UserList = {
  data: User[]
  meta: Meta
}

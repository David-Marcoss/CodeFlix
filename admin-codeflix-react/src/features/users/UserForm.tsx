import { useState } from "react"
import {
  Alert,
  Box,
  Button,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material"
import { useNavigate } from "react-router-dom"
import { enqueueSnackbar } from "notistack"
import type { CreateUser, User } from "../../shared/types/user"
import {
  getAuthSession,
  logoutSession,
  updateSessionUser,
} from "../../shared/auth/authService"
import {
  useCreateUserMutation,
  useUpdateUserMutation,
  userErrorMessage,
} from "./usersApi"

type Fields = Partial<Record<keyof CreateUser, string>>
export default function UserForm({ user }: { user?: User }) {
  const navigate = useNavigate()
  const [values, setValues] = useState<CreateUser>({
    name: user?.name ?? "",
    email: user?.email ?? "",
    password: "",
    role: user?.role ?? "cliente",
  })
  const [errors, setErrors] = useState<Fields>({})
  const [error, setError] = useState<string>()
  const [create, createResult] = useCreateUserMutation()
  const [update, updateResult] = useUpdateUserMutation()
  const busy = createResult.isLoading || updateResult.isLoading
  const change = (field: keyof CreateUser, value: string) => {
    setValues(current => ({ ...current, [field]: value }))
    setErrors(current => ({ ...current, [field]: undefined }))
  }
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const fields: Fields = {}
    if (!values.name.trim() || values.name.trim().length > 255)
      fields.name = "Informe um nome com até 255 caracteres."
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()) ||
      values.email.trim().length > 255
    )
      fields.email = "Informe um e-mail válido."
    if (
      (!user || values.password !== "") &&
      (values.password.length < 8 || values.password.length > 128)
    )
      fields.password = "A senha deve ter entre 8 e 128 caracteres."
    if (!["admin", "cliente"].includes(values.role))
      fields.role = "Selecione um perfil válido."
    setErrors(fields)
    setError(undefined)
    if (Object.keys(fields).length) return
    const { password, ...rest } = values
    const payload = {
      ...rest,
      name: rest.name.trim(),
      email: rest.email.trim().toLowerCase(),
    }
    try {
      const result = user
        ? await update({
            user_id: user.user_id,
            ...payload,
            ...(password ? { password } : {}),
          }).unwrap()
        : await create({ ...payload, password }).unwrap()
      const isSelf =
        result.data.user_id === getAuthSession()?.userDetails.user_id
      if (isSelf && password) logoutSession()
      else updateSessionUser(result.data)
      enqueueSnackbar("Usuário salvo com sucesso!", { variant: "success" })
      navigate("/users")
    } catch (requestError) {
      const message = userErrorMessage(requestError)
      if (message.toLowerCase().includes("e-mail"))
        setErrors({ email: message })
      else {
        const messages = (requestError as { data?: { message?: unknown } })
          ?.data?.message
        const fieldErrors: Fields = {}
        if (Array.isArray(messages)) {
          for (const field of ["name", "email", "password", "role"] as const) {
            const found = messages.filter(
              item => typeof item === "string" && item.startsWith(field + " "),
            )
            if (found.length) fieldErrors[field] = found.join(" ")
          }
        }
        setErrors(fieldErrors)
        if (!Object.keys(fieldErrors).length) setError(message)
      }
    }
  }
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <Typography variant="h3">
        {user ? "Editar usuário" : "Criar usuário"}
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <Box
        component="form"
        noValidate
        onSubmit={submit}
        sx={{ display: "flex", flexDirection: "column", gap: 3, maxWidth: 700 }}
      >
        <TextField
          label="Nome"
          name="name"
          required
          value={values.name}
          onChange={event => change("name", event.target.value)}
          disabled={busy}
          error={!!errors.name}
          helperText={errors.name}
        />
        <TextField
          label="E-mail"
          name="email"
          type="email"
          required
          autoComplete="email"
          value={values.email}
          onChange={event => change("email", event.target.value)}
          disabled={busy}
          error={!!errors.email}
          helperText={errors.email}
        />
        <TextField
          label={user ? "Nova senha" : "Senha"}
          name="password"
          type="password"
          required={!user}
          autoComplete="new-password"
          value={values.password}
          onChange={event => change("password", event.target.value)}
          disabled={busy}
          error={!!errors.password}
          helperText={
            errors.password ??
            (user
              ? "Deixe em branco para manter a senha atual."
              : "Entre 8 e 128 caracteres.")
          }
        />
        <TextField
          label="Perfil"
          name="role"
          select
          value={values.role}
          onChange={event => change("role", event.target.value)}
          disabled={busy}
          error={!!errors.role}
          helperText={errors.role}
        >
          <MenuItem value="cliente">Cliente</MenuItem>
          <MenuItem value="admin">Admin</MenuItem>
        </TextField>
        <Box sx={{ display: "flex", gap: 2 }}>
          <Button
            variant="contained"
            disabled={busy}
            onClick={() => navigate("/users")}
          >
            Voltar
          </Button>
          <Button
            type="submit"
            variant="contained"
            color="secondary"
            disabled={busy}
          >
            {busy ? "Salvando..." : "Salvar"}
          </Button>
        </Box>
      </Box>
    </Box>
  )
}

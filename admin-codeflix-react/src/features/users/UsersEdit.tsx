import { Alert, CircularProgress } from "@mui/material"
import { useParams } from "react-router-dom"
import { useGetUserQuery, userErrorMessage } from "./usersApi"
import UserForm from "./UserForm"

export default function UsersEdit() {
  const { id = "" } = useParams()
  const { data, isLoading, error } = useGetUserQuery(id)
  if (isLoading) return <CircularProgress aria-label="Carregando usuário" />
  if (error || !data)
    return (
      <Alert severity="error">
        {error ? userErrorMessage(error) : "Usuário não encontrado."}
      </Alert>
    )
  return <UserForm key={data.data.user_id} user={data.data} />
}

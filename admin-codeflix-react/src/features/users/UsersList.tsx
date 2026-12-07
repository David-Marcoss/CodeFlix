import { useState } from "react"
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  Typography,
} from "@mui/material"
import { Delete, Edit } from "@mui/icons-material"
import {
  DataGrid,
  type GridColDef,
  type GridPaginationModel,
  type GridSortModel,
} from "@mui/x-data-grid"
import { Link } from "react-router-dom"
import { enqueueSnackbar } from "notistack"
import type { User } from "../../shared/types/user"
import { useAppSelector } from "../../app/hooks"
import { selectAuth } from "../auth/authSlice"
import {
  useDeleteUserMutation,
  useGetUsersQuery,
  userErrorMessage,
} from "./usersApi"

export default function UsersList() {
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<GridPaginationModel>({
    page: 0,
    pageSize: 10,
  })
  const [sort, setSort] = useState<GridSortModel>([])
  const [deleting, setDeleting] = useState<User>()
  const [error, setError] = useState<string>()
  const auth = useAppSelector(selectAuth)
  const { data, isFetching, isError } = useGetUsersQuery({
    search,
    page: pagination.page + 1,
    perPage: pagination.pageSize,
    sort: sort[0]?.field,
    sort_dir: sort[0]?.sort ?? undefined,
  })
  const [remove, { isLoading }] = useDeleteUserMutation()
  const columns: GridColDef<User>[] = [
    { field: "name", headerName: "Nome", flex: 1, minWidth: 150 },
    { field: "email", headerName: "E-mail", flex: 1, minWidth: 200 },
    {
      field: "role",
      headerName: "Perfil",
      width: 130,
      valueFormatter: value => (value === "admin" ? "Admin" : "Cliente"),
    },
    {
      field: "actions",
      headerName: "Ações",
      width: 120,
      sortable: false,
      renderCell: ({ row }) => (
        <Box>
          <IconButton
            component={Link}
            to={`/users/edit/${row.user_id}`}
            aria-label={`Editar ${row.name}`}
          >
            <Edit />
          </IconButton>
          <IconButton
            disabled={row.user_id === auth.userDetails?.user_id}
            onClick={() => {
              setDeleting(row)
              setError(undefined)
            }}
            aria-label={`Excluir ${row.name}`}
          >
            <Delete color="secondary" />
          </IconButton>
        </Box>
      ),
    },
  ]
  const confirmDelete = async () => {
    if (!deleting) return
    try {
      await remove(deleting.user_id).unwrap()
      setDeleting(undefined)
      if (data?.data.length === 1 && pagination.page > 0)
        setPagination({ ...pagination, page: pagination.page - 1 })
      enqueueSnackbar("Usuário excluído com sucesso!", { variant: "success" })
    } catch (requestError) {
      setError(userErrorMessage(requestError))
    }
  }
  return (
    <Box
      sx={{ display: "flex", flexDirection: "column", gap: 2, width: "100%" }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 2,
        }}
      >
        <Typography variant="h3">Usuários</Typography>
        <Button
          variant="contained"
          color="secondary"
          component={Link}
          to="/users/create"
        >
          Criar usuário
        </Button>
      </Box>
      <TextField
        label="Pesquisar por nome ou e-mail"
        value={search}
        onChange={event => {
          setSearch(event.target.value)
          setPagination({ ...pagination, page: 0 })
        }}
      />
      {isError && (
        <Alert severity="error">Não foi possível buscar os usuários.</Alert>
      )}
      <Box sx={{ height: 500, width: "100%" }}>
        <DataGrid
          rows={data?.data ?? []}
          getRowId={row => row.user_id}
          columns={columns}
          rowCount={data?.meta.total ?? 0}
          loading={isFetching}
          paginationMode="server"
          sortingMode="server"
          sortModel={sort}
          onSortModelChange={value => {
            setSort(value)
            setPagination({ ...pagination, page: 0 })
          }}
          paginationModel={pagination}
          onPaginationModelChange={model =>
            setPagination({
              ...model,
              page: model.pageSize === pagination.pageSize ? model.page : 0,
            })
          }
          pageSizeOptions={[10, 15, 20]}
          disableColumnFilter
          disableRowSelectionOnClick
        />
      </Box>
      <Dialog
        open={!!deleting}
        onClose={() => {
          if (!isLoading) setDeleting(undefined)
        }}
        aria-labelledby="delete-user-title"
      >
        <DialogTitle id="delete-user-title">Excluir usuário</DialogTitle>
        <DialogContent>
          <Typography>
            Excluir a conta de {deleting?.name}? Esta ação não pode ser
            desfeita.
          </Typography>
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={isLoading} onClick={() => setDeleting(undefined)}>
            Cancelar
          </Button>
          <Button
            color="error"
            disabled={isLoading}
            onClick={() => void confirmDelete()}
          >
            Excluir
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

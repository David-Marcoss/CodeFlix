import { Alert, Box, Button, Typography } from "@mui/material"
import MovieOutlinedIcon from "@mui/icons-material/MovieOutlined"
import CategoryOutlinedIcon from "@mui/icons-material/CategoryOutlined"
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined"
import PeopleOutlineIcon from "@mui/icons-material/PeopleOutlined"
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined"
import RefreshOutlinedIcon from "@mui/icons-material/RefreshOutlined"
import { useGetVideosQuery } from "../videos/videoSlice"
import { useGetCategoriesQuery } from "../categories/categorySlice"
import { useGetGenresQuery } from "../genres/genreSlice"
import { useGetCastMembersQuery } from "../castMembers/castMemberSlice"
import { useGetUsersQuery } from "../users/usersApi"
import StatisticCard from "./StatisticCard"
import RecentVideos from "./RecentVideos"

const countParams = { page: 1, perPage: 1 }
const queryOptions = { refetchOnMountOrArgChange: true }

export default function Dashboard() {
  const videos = useGetVideosQuery({ page: 1, perPage: 5 }, queryOptions)
  const categories = useGetCategoriesQuery(countParams, queryOptions)
  const genres = useGetGenresQuery(countParams, queryOptions)
  const castMembers = useGetCastMembersQuery(countParams, queryOptions)
  const users = useGetUsersQuery(countParams, queryOptions)

  const statistics = [
    {
      title: "Vídeos",
      to: "/videos",
      icon: <MovieOutlinedIcon />,
      query: videos,
    },
    {
      title: "Categorias",
      to: "/categories",
      icon: <CategoryOutlinedIcon />,
      query: categories,
    },
    {
      title: "Gêneros",
      to: "/genres",
      icon: <LocalOfferOutlinedIcon />,
      query: genres,
    },
    {
      title: "Membros do elenco",
      to: "/cast-members",
      icon: <BadgeOutlinedIcon />,
      query: castMembers,
    },
    {
      title: "Usuários",
      to: "/users",
      icon: <PeopleOutlineIcon />,
      query: users,
    },
  ]
  const isFetching = statistics.some(({ query }) => query.isFetching)
  const failed = statistics.filter(({ query }) => query.isError)

  function refresh() {
    statistics.forEach(({ query }) => void query.refetch())
  }

  return (
    <Box
      sx={{ display: "flex", flexDirection: "column", gap: 3, width: "100%" }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 2,
        }}
      >
        <Box>
          <Typography component="h1" variant="h4" sx={{ fontWeight: 700 }}>
            Dashboard
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            Visão geral do catálogo e dos usuários do sistema.
          </Typography>
        </Box>
        <Button
          variant="outlined"
          color="secondary"
          startIcon={<RefreshOutlinedIcon />}
          onClick={refresh}
          disabled={isFetching}
        >
          {isFetching ? "Atualizando..." : "Atualizar"}
        </Button>
      </Box>
      {failed.length > 0 && (
        <Alert severity="error">
          Não foi possível carregar:{" "}
          {failed.map(({ title }) => title).join(", ")}. Tente atualizar os
          dados.
        </Alert>
      )}
      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: {
            xs: "1fr",
            sm: "repeat(2, minmax(0, 1fr))",
            lg: "repeat(3, minmax(0, 1fr))",
            xl: "repeat(5, minmax(0, 1fr))",
          },
        }}
      >
        {statistics.map(({ title, to, icon, query }) => (
          <StatisticCard
            key={to}
            title={title}
            to={to}
            icon={icon}
            total={query.data?.meta.total}
            isLoading={query.isLoading}
            isError={query.isError}
          />
        ))}
      </Box>
      <RecentVideos
        videos={videos.data?.data ?? []}
        isLoading={videos.isLoading}
        isError={videos.isError}
      />
    </Box>
  )
}

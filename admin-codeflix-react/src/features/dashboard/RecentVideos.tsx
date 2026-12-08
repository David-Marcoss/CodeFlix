import {
  Box,
  Button,
  Card,
  Chip,
  Link as MuiLink,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material"
import { Link } from "react-router-dom"
import type { Video } from "../../shared/types/videos"

type RecentVideosProps = {
  videos: Video[]
  isLoading: boolean
  isError: boolean
}

export default function RecentVideos({
  videos,
  isLoading,
  isError,
}: RecentVideosProps) {
  return (
    <Card variant="outlined" sx={{ borderRadius: 3, minWidth: 0 }}>
      <Box
        sx={{
          p: 3,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 2,
        }}
      >
        <Box>
          <Typography component="h2" variant="h6" sx={{ fontWeight: 700 }}>
            Vídeos recentes
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Os últimos vídeos cadastrados no sistema.
          </Typography>
        </Box>
        <Button component={Link} to="/videos" color="secondary">
          Ver todos
        </Button>
      </Box>
      {isLoading ? (
        <Box
          sx={{ px: 3, pb: 3 }}
          component="output"
          aria-label="Carregando vídeos recentes"
        >
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} height={48} />
          ))}
        </Box>
      ) : isError ? (
        <Typography sx={{ px: 3, pb: 3 }} color="error">
          Não foi possível carregar os vídeos recentes.
        </Typography>
      ) : videos.length === 0 ? (
        <Box sx={{ p: 3, pt: 0 }}>
          <Typography color="text.secondary" sx={{ mb: 2 }}>
            Nenhum vídeo cadastrado.
          </Typography>
          <Button
            component={Link}
            to="/videos/create"
            variant="outlined"
            color="secondary"
          >
            Criar vídeo
          </Button>
        </Box>
      ) : (
        <TableContainer>
          <Table aria-label="Vídeos recentes">
            <TableHead>
              <TableRow>
                <TableCell>Título</TableCell>
                <TableCell>Status</TableCell>
                <TableCell sx={{ whiteSpace: "nowrap" }}>Criado em</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {videos.map(video => (
                <TableRow key={video.id} hover>
                  <TableCell component="th" scope="row">
                    <MuiLink
                      component={Link}
                      to={`/videos/edit/${video.id}`}
                      color="inherit"
                      underline="hover"
                      sx={{ fontWeight: 500 }}
                    >
                      {video.title}
                    </MuiLink>
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={video.is_published ? "Publicado" : "Não publicado"}
                      color={video.is_published ? "success" : "default"}
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>
                    {video.created_at
                      ? new Date(video.created_at).toLocaleDateString("pt-BR")
                      : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Card>
  )
}

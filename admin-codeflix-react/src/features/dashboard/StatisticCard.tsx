import { Box, Card, CardActionArea, Skeleton, Typography } from "@mui/material"
import type { ReactNode } from "react"
import { Link } from "react-router-dom"

type StatisticCardProps = {
  title: string
  to: string
  icon: ReactNode
  total?: number
  isLoading: boolean
  isError: boolean
}

export default function StatisticCard({
  title,
  to,
  icon,
  total,
  isLoading,
  isError,
}: StatisticCardProps) {
  return (
    <Card variant="outlined" sx={{ borderRadius: 3 }}>
      <CardActionArea
        component={Link}
        to={to}
        aria-label={title}
        sx={{ p: 3, height: "100%" }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 2,
            mb: 2,
          }}
        >
          <Typography
            component="h2"
            variant="body2"
            color="text.secondary"
            sx={{ fontWeight: 600 }}
          >
            {title}
          </Typography>
          <Box sx={{ color: "secondary.main", display: "flex" }}>{icon}</Box>
        </Box>
        {isLoading ? (
          <Skeleton
            width={80}
            height={48}
            aria-label={`Carregando total de ${title.toLocaleLowerCase("pt-BR")}`}
          />
        ) : (
          <Typography component="p" variant="h4" sx={{ fontWeight: 700 }}>
            {!isError && total !== undefined
              ? total.toLocaleString("pt-BR")
              : "—"}
          </Typography>
        )}
        <Typography variant="caption" color="text.secondary">
          {isError ? "Não foi possível carregar" : "Total cadastrado"}
        </Typography>
      </CardActionArea>
    </Card>
  )
}

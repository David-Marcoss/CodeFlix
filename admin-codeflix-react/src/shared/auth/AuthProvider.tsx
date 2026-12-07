import { useEffect, useState } from "react"
import { Box, CircularProgress } from "@mui/material"
import { useAppDispatch, useAppSelector } from "../../app/hooks"
import {
  subscribeAuth,
  getAuthSession,
  loginWithPassword,
  restoreSession,
} from "./authService"
import {
  logout,
  selectAuth,
  setSession,
  setIsLoading,
} from "../../features/auth/authSlice"
import { apiSlice } from "../../features/api/apiSlice"
import { LoginPage } from "../../features/login/LoginPage"

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch()
  const auth = useAppSelector(selectAuth)
  const [restoring, setRestoring] = useState(true)
  const [error, setError] = useState<string>()
  useEffect(() => {
    let mounted = true
    const syncSession = () => {
      const session = getAuthSession()
      if (session)
        dispatch(
          setSession({
            token: session.token,
            userDetails: session.userDetails,
          }),
        )
      else {
        dispatch(logout())
        dispatch(apiSlice.util.resetApiState())
      }
    }
    const unsubscribe = subscribeAuth(syncSession)
    syncSession()
    void restoreSession().finally(() => {
      if (mounted) setRestoring(false)
    })
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [dispatch])

  const handleLogin = async (email: string, password: string) => {
    dispatch(setIsLoading(true))
    setError(undefined)
    try {
      await loginWithPassword(email, password)
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Não foi possível entrar. Tente novamente.",
      )
    } finally {
      dispatch(setIsLoading(false))
    }
  }
  if (restoring)
    return (
      <Box
        component="output"
        aria-label="Verificando sessão"
        sx={{ display: "grid", placeItems: "center", minHeight: "100vh" }}
      >
        <CircularProgress />
      </Box>
    )
  return auth.isAuthenticated ? (
    <>{children}</>
  ) : (
    <LoginPage login={handleLogin} isLoading={auth.isLoading} error={error} />
  )
}

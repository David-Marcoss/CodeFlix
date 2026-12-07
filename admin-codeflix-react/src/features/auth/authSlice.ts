import { createSlice, type PayloadAction } from "@reduxjs/toolkit"
import type { RootState } from "../../app/store"
import type { User } from "../../shared/types/user"

export interface AuthState {
  token?: string
  isLoading: boolean
  isAuthenticated: boolean
  userDetails?: User
}

const initialState: AuthState = {
  isLoading: false,
  isAuthenticated: false,
}

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    setSession: (
      state,
      action: PayloadAction<{ token: string; userDetails: User }>,
    ) => {
      state.token = action.payload.token
      state.userDetails = action.payload.userDetails
      state.isAuthenticated = true
    },
    setAuthToken: (state, action: PayloadAction<string | undefined>) => {
      state.token = action.payload
    },
    setIsAuthenticated: (state, action: PayloadAction<boolean>) => {
      state.isAuthenticated = action.payload
    },
    setIsLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload
    },
    setUserDetails: (state, action: PayloadAction<User | undefined>) => {
      state.userDetails = action.payload
    },
    logout: () => ({ ...initialState }),
  },
})

export const selectAuth = (state: RootState) => state.auth

export const {
  setSession,
  setAuthToken,
  setIsAuthenticated,
  setIsLoading,
  setUserDetails,
  logout,
} = authSlice.actions

export const authReducer = authSlice.reducer

import { combineSlices, configureStore } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { apiSlice } from "../features/api/apiSlice";
import { uploadReducer } from "../features/uploads/uploadSlice";
import { uploadsQueeMiddleware } from "../shared/middleware/uploadsMiddleware";
import { authReducer } from "../features/auth/authSlice";

const rootReducer = combineSlices({
  uploads: uploadReducer,
  auth: authReducer,
  [apiSlice.reducerPath]: apiSlice.reducer,
});

// Infer the `RootState` type from the root reducer
export type RootState = ReturnType<typeof rootReducer>;

// The store setup is wrapped in `makeStore` to allow reuse
// when setting up tests that need the same store config
export const makeStore = (preloadedState?: Partial<RootState>) => {
  const store = configureStore({
    reducer: rootReducer,

    middleware: (getDefaultMiddleware) => {
      return getDefaultMiddleware({ serializableCheck: false })
        .prepend(uploadsQueeMiddleware.middleware)
        .concat(apiSlice.middleware);
    },
    preloadedState,
  });

  setupListeners(store.dispatch);
  return store;
};

// Infer the type of `store`
export type AppStore = ReturnType<typeof makeStore>;
// Infer the `AppDispatch` type from the store itself
export type AppDispatch = AppStore["dispatch"];

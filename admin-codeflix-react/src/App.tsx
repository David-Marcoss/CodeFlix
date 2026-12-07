import "./App.css";
import Layout from "./components/Layout";
import { BrowserRouter } from "react-router-dom";
import RoutesApp from "./router";
import { SnackbarProvider } from "notistack";
import { UploadList } from "./features/uploads/UploadList";
import { AuthProvider } from "./shared/auth/AuthProvider";

export const App = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Layout>
          <SnackbarProvider
            maxSnack={3}
            anchorOrigin={{ horizontal: "right", vertical: "top" }}
          />
          <RoutesApp />

          <UploadList />
        </Layout>
      </BrowserRouter>
    </AuthProvider>
  );
};

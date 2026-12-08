import { Route, Routes } from "react-router-dom";
import CategoriesList from "../features/categories/CategoriesList";
import CategoriesCreate from "../features/categories/CategoriesCreate";
import CategoriesEdit from "../features/categories/CategoriesEdit";
import CastMembersList from "../features/castMembers/CastMemberList";
import CastMembersCreate from "../features/castMembers/CastMemberCreate";
import CastMembersEdit from "../features/castMembers/CastMemberEdit";
import GenreList from "../features/genres/GenreList";
import GenreCreate from "../features/genres/GenreCreate";
import GenreEdit from "../features/genres/GenreEdit";
import VideoList from "../features/videos/VideoList";
import VideoCreate from "../features/videos/VideoCreate";
import VideoEdit from "../features/videos/VideoEdit";

import UsersList from "../features/users/UsersList";
import UserForm from "../features/users/UserForm";
import UsersEdit from "../features/users/UsersEdit";
import Dashboard from "../features/dashboard/Dashboard";

const RoutesApp = () => {
  return (
    <Routes>
      <Route Component={Dashboard} path="/" />

      <Route path="/categories">
        <Route Component={CategoriesList} path="" />
        <Route Component={CategoriesCreate} path="create" />
        <Route Component={CategoriesEdit} path="edit/:id" />
      </Route>

      <Route path="/cast-members">
        <Route Component={CastMembersList} path="" />
        <Route Component={CastMembersCreate} path="create" />
        <Route Component={CastMembersEdit} path="edit/:id" />
      </Route>

      <Route path="/genres">
        <Route Component={GenreList} path="" />
        <Route Component={GenreCreate} path="create" />
        <Route Component={GenreEdit} path="edit/:id" />
      </Route>

      <Route path="/videos">
        <Route Component={VideoList} path="" />
        <Route Component={VideoCreate} path="create" />
        <Route Component={VideoEdit} path="edit/:id" />
      </Route>
      <Route path="/users">
        <Route Component={UsersList} path="" />
        <Route Component={UserForm} path="create" />
        <Route Component={UsersEdit} path="edit/:id" />
      </Route>
    </Routes>
  );
};

export default RoutesApp;

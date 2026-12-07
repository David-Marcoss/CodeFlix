export type PortalUser = {
  user_id: string;
  name: string;
  email: string;
  role: 'cliente';
};

export type LoginResult = {
  access_token: string;
  expires_in: number;
  user: PortalUser | (Omit<PortalUser, 'role'> & { role: 'admin' });
};

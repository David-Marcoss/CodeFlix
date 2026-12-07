import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AccountMenu from '@/app/auth/components/account-menu';

const replace = jest.fn();
const refresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh }),
  usePathname: () => '/',
}));
const fetchMock = jest.fn();
const user = {
  user_id: 'id',
  name: 'Cliente',
  email: 'cliente@example.com',
  role: 'cliente',
};

beforeEach(() => {
  jest.clearAllMocks();
  fetchMock.mockReset();
  global.fetch = fetchMock;
});

it('offers login for an unauthenticated visitor', async () => {
  fetchMock.mockResolvedValue({ status: 401 });
  render(<AccountMenu />);
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      '/auth/session/api',
      expect.anything()
    )
  );
  expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute(
    'href',
    '/auth/login'
  );
});

it('restores the customer identity and logs out', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ data: user }),
  });
  fetchMock.mockResolvedValueOnce({ ok: true });
  render(<AccountMenu />);
  expect(await screen.findByText('Cliente')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/auth/login'));
  expect(fetchMock).toHaveBeenLastCalledWith('/auth/logout/api', {
    method: 'POST',
  });
  expect(screen.getByRole('link', { name: 'Entrar' })).toBeInTheDocument();
  expect(refresh).toHaveBeenCalled();
});

it('keeps the identity visible and allows retry when logout fails', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ data: user }),
  });
  fetchMock.mockRejectedValueOnce(new TypeError('offline'));
  render(<AccountMenu />);
  fireEvent.click(await screen.findByRole('button', { name: 'Sair' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Não foi possível sair'
  );
  expect(screen.getByRole('button', { name: 'Sair' })).toBeEnabled();
  expect(replace).not.toHaveBeenCalled();
});

it('clears an expired session when the window regains focus', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ data: user }),
  });
  render(<AccountMenu />);
  await screen.findByText('Cliente');
  fetchMock.mockResolvedValueOnce({ status: 401 });
  fireEvent(window, new Event('focus'));
  await waitFor(() =>
    expect(screen.queryByText('Cliente')).not.toBeInTheDocument()
  );
  expect(screen.getByRole('link', { name: 'Entrar' })).toBeInTheDocument();
});

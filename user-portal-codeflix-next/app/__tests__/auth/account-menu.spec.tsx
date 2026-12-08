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
  fireEvent.click(
    await screen.findByRole('button', { name: 'Menu da conta de Cliente' })
  );
  expect(screen.getByText('Cliente')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Conta' })).toHaveAttribute(
    'href',
    '/account'
  );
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
  fireEvent.click(
    await screen.findByRole('button', { name: 'Menu da conta de Cliente' })
  );
  fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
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
  await screen.findByRole('button', { name: 'Menu da conta de Cliente' });
  fetchMock.mockResolvedValueOnce({ status: 401 });
  fireEvent(window, new Event('focus'));
  await waitFor(() =>
    expect(
      screen.queryByRole('button', { name: 'Menu da conta de Cliente' })
    ).not.toBeInTheDocument()
  );
  expect(screen.getByRole('link', { name: 'Entrar' })).toBeInTheDocument();
});

it('toggles the dropdown and closes it on Escape, outside click and account navigation', async () => {
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ data: user }) });
  render(<AccountMenu />);
  const trigger = await screen.findByRole('button', {
    name: 'Menu da conta de Cliente',
  });
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('link', { name: 'Conta' })).not.toBeInTheDocument();
  fireEvent.click(trigger);
  expect(trigger).toHaveAttribute('aria-expanded', 'true');
  screen.getByRole('link', { name: 'Conta' }).focus();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(trigger);
  fireEvent.pointerDown(document.body);
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('link', { name: 'Conta' }));
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

it('refreshes the identity after account editing', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ data: user }),
  });
  render(<AccountMenu />);
  await screen.findByRole('button', { name: 'Menu da conta de Cliente' });
  fetchMock.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ data: { ...user, name: 'Novo nome' } }),
  });
  fireEvent(window, new Event('codeflix:account-updated'));
  expect(
    await screen.findByRole('button', { name: 'Menu da conta de Novo nome' })
  ).toBeInTheDocument();
});

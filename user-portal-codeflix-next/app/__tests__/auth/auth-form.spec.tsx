import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AuthForm from '@/app/auth/components/auth-form';

const replace = jest.fn();
const refresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh }),
}));

const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock;
});

function fill(type: 'login' | 'register') {
  if (type === 'register')
    fireEvent.change(screen.getByLabelText('Nome'), {
      target: { value: ' Cliente ' },
    });
  fireEvent.change(screen.getByLabelText('Email'), {
    target: { value: ' CLIENTE@EXAMPLE.COM ' },
  });
  fireEvent.change(screen.getByLabelText('Senha'), {
    target: { value: 'senha-de-teste-123' },
  });
  if (type === 'register')
    fireEvent.change(screen.getByLabelText('Confirmar Senha'), {
      target: { value: 'senha-de-teste-123' },
    });
}

function submit(label: string) {
  fireEvent.submit(
    screen.getByRole('button', { name: label }).closest('form')!
  );
}

it('shows registration errors beside fields without calling the API', () => {
  render(<AuthForm type='register' />);
  fireEvent.change(screen.getByLabelText('Senha'), {
    target: { value: 'curta' },
  });
  fireEvent.change(screen.getByLabelText('Confirmar Senha'), {
    target: { value: 'diferente' },
  });
  submit('Registrar');
  expect(screen.getByLabelText('Nome')).toHaveAccessibleDescription(
    'Informe seu nome.'
  );
  expect(screen.getByLabelText('Email')).toHaveAttribute(
    'aria-invalid',
    'true'
  );
  expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription(
    'A senha deve ter no mínimo 8 caracteres.'
  );
  expect(screen.getByLabelText('Confirmar Senha')).toHaveAccessibleDescription(
    'As senhas devem ser iguais.'
  );
  expect(fetchMock).not.toHaveBeenCalled();
});

it('registers normalized customer data and redirects to login', async () => {
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({ data: { role: 'cliente' } }),
  });
  render(<AuthForm type='register' />);
  fill('register');
  submit('Registrar');
  await waitFor(() =>
    expect(replace).toHaveBeenCalledWith('/auth/login?registered=1')
  );
  expect(fetchMock).toHaveBeenCalledWith(
    '/auth/register/api',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({
        email: 'cliente@example.com',
        password: 'senha-de-teste-123',
        name: 'Cliente',
        confirm_password: 'senha-de-teste-123',
      }),
    })
  );
});

it('submits the login form and redirects home', async () => {
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({ data: { role: 'cliente' } }),
  });
  render(<AuthForm type='login' registered />);
  expect(screen.getByRole('status')).toHaveTextContent(
    'Conta criada com sucesso'
  );
  fill('login');
  submit('Entrar');
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
  expect(refresh).toHaveBeenCalled();
  expect(fetchMock).toHaveBeenCalledWith(
    '/auth/login/api',
    expect.objectContaining({
      body: JSON.stringify({
        email: 'cliente@example.com',
        password: 'senha-de-teste-123',
      }),
    })
  );
});

it('displays duplicate email errors returned by the API', async () => {
  fetchMock.mockResolvedValue({
    ok: false,
    json: async () => ({
      message: 'Este email já está cadastrado.',
      errors: { email: 'Este email já está cadastrado.' },
    }),
  });
  render(<AuthForm type='register' />);
  fill('register');
  submit('Registrar');
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Este email já está cadastrado.'
    )
  );
  expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
    'Este email já está cadastrado.'
  );
  expect(replace).not.toHaveBeenCalled();
});

it('displays invalid credentials without navigating', async () => {
  fetchMock.mockResolvedValue({
    ok: false,
    json: async () => ({ message: 'Email ou senha inválidos.' }),
  });
  render(<AuthForm type='login' />);
  fill('login');
  submit('Entrar');
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Email ou senha inválidos.'
  );
  expect(replace).not.toHaveBeenCalled();
});

it('prevents duplicate submissions and allows retry after a network failure', async () => {
  let reject!: (reason: Error) => void;
  fetchMock.mockReturnValue(
    new Promise((_resolve, fail) => {
      reject = fail;
    })
  );
  render(<AuthForm type='login' />);
  fill('login');
  submit('Entrar');
  const button = screen.getByRole('button', { name: 'Entrando...' });
  expect(button).toBeDisabled();
  fireEvent.submit(button.closest('form')!);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  reject(new Error('offline'));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Não foi possível conectar'
  );
  expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled();
});

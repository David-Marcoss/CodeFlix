import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AccountForm from '@/app/account/account-form';
import type { PortalUser } from '@/app/lib/auth/types';

const replace = jest.fn();
const refresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh }),
}));
const fetchMock = jest.fn();
const user: PortalUser = {
  user_id: 'client-id',
  name: 'Cliente',
  email: 'cliente@example.com',
  role: 'cliente',
};

beforeEach(() => {
  jest.clearAllMocks();
  fetchMock.mockReset();
  global.fetch = fetchMock;
});

function submit() {
  fireEvent.submit(
    screen
      .getByRole('button', { name: /Salvar alterações|Salvando/ })
      .closest('form')!
  );
}
function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

it('saves only the name without requiring the current password', async () => {
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({ data: { ...user, name: 'Novo nome' } }),
  });
  render(<AccountForm user={user} />);
  change('Nome', 'Novo nome');
  submit();
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Conta atualizada com sucesso.'
  );
  expect(fetchMock).toHaveBeenCalledWith(
    '/account/api',
    expect.objectContaining({ method: 'PATCH', body: expect.any(String) })
  );
  expect(screen.getByLabelText('Senha atual')).not.toBeRequired();
});

it.each(['email', 'password'])(
  'requires the current password when changing %s',
  (field) => {
    render(<AccountForm user={user} />);
    if (field === 'email') change('Email', 'novo@example.com');
    else {
      change('Nova senha', 'nova-senha-123');
      change('Confirmar nova senha', 'nova-senha-123');
    }
    submit();
    expect(screen.getByLabelText('Senha atual')).toHaveAccessibleDescription(
      'Informe sua senha atual para alterar o email ou a senha.'
    );
    expect(fetchMock).not.toHaveBeenCalled();
  }
);

it('allows a name-only edit after saving a new email', async () => {
  const updated = { ...user, email: 'novo@example.com' };
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({ data: updated }),
  });
  render(<AccountForm user={user} />);
  change('Email', updated.email);
  change('Senha atual', 'senha-atual-123');
  submit();
  await screen.findByRole('status');
  change('Nome', 'Outro nome');
  submit();
  await screen.findByRole('status');
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(JSON.parse(fetchMock.mock.calls[1][1].body).current_password).toBe('');
});

it('loads the current identity and validates fields beside the controls', () => {
  render(<AccountForm user={user} />);
  expect(screen.getByLabelText('Nome')).toHaveValue('Cliente');
  expect(screen.getByLabelText('Email')).toHaveValue(user.email);
  change('Nome', ' ');
  change('Email', 'invalid');
  change('Nova senha', 'short');
  change('Confirmar nova senha', 'different');
  submit();
  expect(screen.getByLabelText('Nome')).toHaveAccessibleDescription(
    'Informe seu nome.'
  );
  expect(screen.getByLabelText('Email')).toHaveAttribute(
    'aria-invalid',
    'true'
  );
  expect(screen.getByLabelText('Senha atual')).toHaveAttribute(
    'aria-invalid',
    'true'
  );
  expect(screen.getByLabelText('Nova senha')).toHaveAccessibleDescription(
    'A senha deve ter no mínimo 8 caracteres.'
  );
  expect(
    screen.getByLabelText('Confirmar nova senha')
  ).toHaveAccessibleDescription('As senhas devem ser iguais.');
  expect(fetchMock).not.toHaveBeenCalled();
});

it('saves normalized data, clears passwords and announces the updated identity', async () => {
  const updated = { ...user, name: 'Novo nome', email: 'novo@example.com' };
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({ data: updated }),
  });
  const onUpdate = jest.fn();
  window.addEventListener('codeflix:account-updated', onUpdate);
  render(<AccountForm user={user} />);
  change('Nome', ' Novo nome ');
  change('Email', ' NOVO@EXAMPLE.COM ');
  change('Senha atual', 'senha-atual-123');
  submit();
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Conta atualizada com sucesso.'
  );
  expect(fetchMock).toHaveBeenCalledWith(
    '/account/api',
    expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({
        name: 'Novo nome',
        email: 'novo@example.com',
        current_password: 'senha-atual-123',
        password: '',
        confirm_password: '',
      }),
    })
  );
  expect(screen.getByLabelText('Nome')).toHaveValue('Novo nome');
  expect(screen.getByLabelText('Senha atual')).toHaveValue('');
  expect(onUpdate).toHaveBeenCalledTimes(1);
  expect(refresh).toHaveBeenCalled();
  window.removeEventListener('codeflix:account-updated', onUpdate);
});

it('submits an optional new password and clears it after saving', async () => {
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ data: user }) });
  render(<AccountForm user={user} />);
  change('Senha atual', 'senha-atual-123');
  change('Nova senha', 'nova-senha-123');
  change('Confirmar nova senha', 'nova-senha-123');
  submit();
  await screen.findByRole('status');
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).password).toBe(
    'nova-senha-123'
  );
  expect(screen.getByLabelText('Nova senha')).toHaveValue('');
  expect(screen.getByLabelText('Confirmar nova senha')).toHaveValue('');
});

it.each([
  ['email', 'Email', 'Este email já está cadastrado.'],
  ['current_password', 'Senha atual', 'Senha atual incorreta.'],
])(
  'shows server validation for %s without losing the edited data',
  async (field, label, message) => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        message: 'Confira os campos informados.',
        errors: { [field]: message },
      }),
    });
    render(<AccountForm user={user} />);
    change('Nome', 'Nome editado');
    change('Senha atual', 'senha-atual-123');
    submit();
    await screen.findByRole('alert');
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message);
    expect(screen.getByLabelText('Nome')).toHaveValue('Nome editado');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  }
);

it('redirects expired sessions to login', async () => {
  fetchMock.mockResolvedValue({
    ok: false,
    status: 401,
    json: async () => ({}),
  });
  render(<AccountForm user={user} />);
  change('Senha atual', 'senha-atual-123');
  submit();
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/auth/login'));
});

it('prevents duplicate submissions and allows retry after a network failure', async () => {
  let reject!: (error: Error) => void;
  fetchMock.mockReturnValue(
    new Promise((_resolve, fail) => {
      reject = fail;
    })
  );
  render(<AccountForm user={user} />);
  change('Senha atual', 'senha-atual-123');
  submit();
  submit();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Salvando...' })).toBeDisabled();
  reject(new Error('offline'));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Não foi possível conectar'
  );
  expect(
    screen.getByRole('button', { name: 'Salvar alterações' })
  ).toBeEnabled();
});

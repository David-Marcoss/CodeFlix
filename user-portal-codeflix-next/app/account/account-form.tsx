'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import InputField from '../components/input-field';
import type { PortalUser } from '../lib/auth/types';
import {
  AccountSchema,
  type AccountFieldErrors,
} from '../lib/validations/accountSchema';
import { authFieldErrors } from '../lib/validations/loginSchema';

export default function AccountForm({ user }: { user: PortalUser }) {
  const router = useRouter();
  const [identity, setIdentity] = useState({
    name: user.name,
    email: user.email,
  });
  const [errors, setErrors] = useState<AccountFieldErrors>({});
  const [savedEmail, setSavedEmail] = useState(user.email);
  const [message, setMessage] = useState('');
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    setErrors({});
    setMessage('');
    setSaved(false);
    const parsed = AccountSchema.safeParse(
      Object.fromEntries(new FormData(form))
    );
    if (!parsed.success) {
      setErrors(authFieldErrors(parsed.error));
      return;
    }
    if (parsed.data.email !== savedEmail && !parsed.data.current_password) {
      setErrors({
        current_password:
          'Informe sua senha atual para alterar o email ou a senha.',
      });
      return;
    }
    submitting.current = true;
    setPending(true);
    try {
      const response = await fetch('/account/api', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const result = await response.json();
      if (response.status === 401 || response.status === 403) {
        router.replace('/auth/login');
        router.refresh();
        return;
      }
      if (!response.ok) {
        setErrors(result.errors || {});
        setMessage(
          result.message || 'Não foi possível salvar. Tente novamente.'
        );
        return;
      }
      setIdentity({ name: result.data.name, email: result.data.email });
      setSavedEmail(result.data.email);
      form.reset();
      setSaved(true);
      window.dispatchEvent(new Event('codeflix:account-updated'));
      router.refresh();
    } catch {
      setMessage('Não foi possível conectar ao sistema. Tente novamente.');
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-busy={pending}
      className='flex flex-col gap-6 rounded-xl border border-white/10 bg-[#1d1d1d] p-6 sm:p-8'
    >
      <div>
        <h2 className='text-xl font-semibold'>Dados pessoais</h2>
        <p className='mt-1 text-sm text-gray-400'>
          Mantenha suas informações de acesso atualizadas.
        </p>
      </div>
      <InputField
        id='name'
        name='name'
        label='Nome'
        autoComplete='name'
        value={identity.name}
        onChange={(event) =>
          setIdentity({ ...identity, name: event.target.value })
        }
        required
        maxLength={255}
        disabled={pending}
        error={errors.name}
      />
      <InputField
        id='email'
        name='email'
        type='email'
        label='Email'
        autoComplete='email'
        value={identity.email}
        onChange={(event) =>
          setIdentity({ ...identity, email: event.target.value })
        }
        required
        maxLength={255}
        disabled={pending}
        error={errors.email}
      />
      <div className='border-t border-white/10 pt-6'>
        <h2 className='text-xl font-semibold'>Alterar senha</h2>
        <p className='mt-1 text-sm text-gray-400'>
          Deixe a nova senha em branco para manter a atual.
        </p>
      </div>
      <InputField
        id='password'
        name='password'
        type='password'
        label='Nova senha'
        autoComplete='new-password'
        minLength={8}
        maxLength={128}
        disabled={pending}
        error={errors.password}
      />
      <InputField
        id='confirm_password'
        name='confirm_password'
        type='password'
        label='Confirmar nova senha'
        autoComplete='new-password'
        maxLength={128}
        disabled={pending}
        error={errors.confirm_password}
      />
      <div className='border-t border-white/10 pt-6'>
        <InputField
          id='current_password'
          name='current_password'
          type='password'
          label='Senha atual'
          autoComplete='current-password'
          placeholder='Necessária para alterar email ou senha'
          maxLength={128}
          disabled={pending}
          error={errors.current_password}
        />
        <p className='mt-2 text-sm text-gray-400'>
          Para alterar apenas o nome, não é necessário informar a senha atual.
        </p>
      </div>
      {saved && (
        <p role='status' className='text-sm text-green-400'>
          Conta atualizada com sucesso.
        </p>
      )}
      {message && (
        <p role='alert' className='text-sm text-red-400'>
          {message}
        </p>
      )}
      <div className='flex flex-wrap items-center gap-4'>
        <button
          type='submit'
          disabled={pending}
          className='rounded-lg bg-red-600 px-6 py-3 font-bold hover:bg-red-700 disabled:cursor-wait disabled:opacity-60'
        >
          {pending ? 'Salvando...' : 'Salvar alterações'}
        </button>
        <Link
          href='/'
          className='rounded-lg px-6 py-3 text-gray-300 hover:bg-white/10'
        >
          Voltar ao início
        </Link>
      </div>
    </form>
  );
}

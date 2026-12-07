'use client';
import { ChevronDown, ChevronUp } from 'lucide-react';
import Link from 'next/link';
import InputField from '@/app/components/input-field';
import { FormEvent, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  LoginSchema,
  RegisterSchema,
  authFieldErrors,
  type AuthFieldErrors,
} from '@/app/lib/validations/loginSchema';

type AuthFormProps = {
  type: 'login' | 'register';
  registered?: boolean;
};

export default function AuthForm({ type, registered = false }: AuthFormProps) {
  const router = useRouter();
  const [showHelp, setShowHelp] = useState(false);
  const [errors, setErrors] = useState<AuthFieldErrors>({});
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setErrors({});
    setMessage('');
    const input = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = (type === 'login' ? LoginSchema : RegisterSchema).safeParse(
      input
    );
    if (!parsed.success) {
      setErrors(authFieldErrors(parsed.error));
      return;
    }
    submitting.current = true;
    setPending(true);
    try {
      const response = await fetch(`/auth/${type}/api`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const result = await response.json();
      if (!response.ok) {
        setErrors(result.errors || {});
        setMessage(
          result.message || 'Não foi possível concluir. Tente novamente.'
        );
        return;
      }
      router.replace(type === 'login' ? '/' : '/auth/login?registered=1');
      router.refresh();
    } catch {
      setMessage('Não foi possível conectar ao sistema. Tente novamente.');
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <div className='flex w-full max-w-[450px] flex-col items-center justify-center rounded-lg bg-[#141414ef] p-8 shadow-lg'>
      <div className='w-full'>
        <h1 className='text-start text-[2rem] font-extrabold text-white'>
          {type === 'login'
            ? 'Informe seus dados para entrar'
            : 'Crie sua conta'}
        </h1>
      </div>

      <div className='w-full'>
        <div className='flex text-start text-[1rem]'>
          {type === 'login' ? (
            <p className='text-gray-300'>
              Não tem uma conta?{' '}
              <Link
                href='/auth/register'
                className='font-extrabold text-red-800 hover:text-red-900'
              >
                Registre-se
              </Link>
            </p>
          ) : (
            <p className='text-gray-300'>
              Já tem uma conta?{' '}
              <Link
                href='/auth/login'
                className='font-extrabold text-red-800 hover:text-red-900'
              >
                Entre aqui
              </Link>
            </p>
          )}
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        noValidate
        aria-busy={pending}
        className='mt-10 flex w-full flex-col gap-4'
      >
        {registered && (
          <p role='status' className='text-sm text-green-400'>
            Conta criada com sucesso. Entre com seu email e senha.
          </p>
        )}
        {message && (
          <p role='alert' className='text-sm text-red-400'>
            {message}
          </p>
        )}
        {type === 'register' && (
          <InputField
            id='name'
            type='text'
            name='name'
            autoComplete='name'
            placeholder='Digite seu nome'
            label='Nome'
            required
            maxLength={255}
            error={errors.name}
            disabled={pending}
          />
        )}
        <InputField
          id='email'
          type='email'
          name='email'
          autoComplete='email'
          placeholder='Digite seu email'
          label='Email'
          maxLength={255}
          error={errors.email}
          disabled={pending}
          required
        />

        <InputField
          id='password'
          type='password'
          name='password'
          autoComplete={
            type === 'register' ? 'new-password' : 'current-password'
          }
          placeholder='Digite sua senha'
          label='Senha'
          minLength={type === 'register' ? 8 : 1}
          maxLength={128}
          error={errors.password}
          disabled={pending}
          required
        />

        {type === 'register' && (
          <InputField
            id='confirm_password'
            type='password'
            name='confirm_password'
            autoComplete='new-password'
            placeholder='Confirme sua senha'
            label='Confirmar Senha'
            maxLength={128}
            error={errors.confirm_password}
            disabled={pending}
            required
          />
        )}

        <button
          type='submit'
          className='rounded-lg bg-red-600 p-3 text-lg font-extrabold hover:bg-red-700 disabled:cursor-wait disabled:opacity-60'
          disabled={pending}
        >
          {pending
            ? type === 'login'
              ? 'Entrando...'
              : 'Registrando...'
            : type === 'login'
              ? 'Entrar'
              : 'Registrar'}
        </button>
      </form>

      {type === 'login' && (
        <div className='my-12 flex w-full flex-col items-start'>
          <button
            type='button'
            aria-expanded={showHelp}
            aria-controls='register-help'
            className='flex items-center gap-2'
            onClick={() => setShowHelp(!showHelp)}
          >
            <h3 className='text-lg font-bold'>Ajuda</h3>
            {showHelp ? (
              <ChevronUp className='h-5 w-5' />
            ) : (
              <ChevronDown className='h-5 w-5' />
            )}
          </button>
          {showHelp && (
            <div id='register-help' className='flex flex-col gap-2'>
              <a
                href='/auth/forgot-password'
                className='underline hover:text-gray-400'
              >
                Esqueceu o email ou número de celular?
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

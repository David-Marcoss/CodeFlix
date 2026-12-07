import z from 'zod';

export const LoginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email({ message: 'Informe um email válido.' })
      .max(255),
    password: z
      .string()
      .min(1, { message: 'Informe sua senha.' })
      .max(128, { message: 'A senha deve ter até 128 caracteres.' }),
  })
  .strict();

export const RegisterSchema = LoginSchema.extend({
  name: z
    .string()
    .trim()
    .min(1, { message: 'Informe seu nome.' })
    .max(255, { message: 'O nome deve ter até 255 caracteres.' }),
  password: z
    .string()
    .min(8, { message: 'A senha deve ter no mínimo 8 caracteres.' })
    .max(128, { message: 'A senha deve ter até 128 caracteres.' }),
  confirm_password: z.string().min(1, { message: 'Confirme sua senha.' }),
}).refine((input) => input.password === input.confirm_password, {
  message: 'As senhas devem ser iguais.',
  path: ['confirm_password'],
});

export type AuthFieldErrors = Partial<
  Record<'name' | 'email' | 'password' | 'confirm_password', string>
>;

export function authFieldErrors(error: z.ZodError): AuthFieldErrors {
  return Object.fromEntries(
    error.issues.map((issue) => [issue.path[0], issue.message])
  );
}

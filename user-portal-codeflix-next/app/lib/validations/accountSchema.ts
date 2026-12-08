import z from 'zod';
import { LoginSchema, RegisterSchema } from './loginSchema';

export const AccountSchema = z
  .object({
    name: RegisterSchema.shape.name,
    email: LoginSchema.shape.email,
    current_password: z
      .union([z.literal(''), LoginSchema.shape.password])
      .optional(),
    password: z
      .union([z.literal(''), RegisterSchema.shape.password])
      .optional(),
    confirm_password: z.string().max(128).optional(),
  })
  .strict()
  .refine((input) => !input.password || !!input.current_password, {
    message: 'Informe sua senha atual para alterar o email ou a senha.',
    path: ['current_password'],
  })
  .refine(
    (input) => (input.password || '') === (input.confirm_password || ''),
    {
      message: 'As senhas devem ser iguais.',
      path: ['confirm_password'],
    }
  );

export type AccountFieldErrors = Partial<
  Record<keyof z.infer<typeof AccountSchema>, string>
>;

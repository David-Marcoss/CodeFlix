import type { InputHTMLAttributes } from 'react';

type InputFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  error?: string;
};

export default function InputField({
  id,
  label,
  error,
  ...props
}: InputFieldProps) {
  return (
    <div className='flex flex-col gap-2'>
      <label htmlFor={id} className='font-bold text-gray-400'>
        {label}
      </label>
      <input
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`credentialInput rounded-lg border border-[#5858587a] bg-[#1d1d1dcb] p-3 text-lg font-extrabold text-white outline-none placeholder:text-gray-400 focus:border-red-600 focus:ring-2 focus:ring-red-600/30`}
      />
      {error && (
        <p id={`${id}-error`} className='text-sm text-red-400'>
          {error}
        </p>
      )}
    </div>
  );
}

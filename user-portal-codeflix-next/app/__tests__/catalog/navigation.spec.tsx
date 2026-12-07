import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import HeaderNav from '@/app/components/header-nav';
import { SearchForm } from '@/app/components/searchForm';

const push = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () =>
    new URLSearchParams(
      'category=category-id&page=3&genre=Action&title=Anterior'
    ),
}));
jest.mock('@/app/auth/components/account-menu', () => ({
  __esModule: true,
  default: () => <div>Conta</div>,
}));

it('uses API category IDs and names in the menu', () => {
  render(
    <HeaderNav
      categories={[
        { category_id: 'system-category-id', name: 'Categoria real' },
      ]}
    />
  );
  expect(screen.getByRole('link', { name: 'Categoria real' })).toHaveAttribute(
    'href',
    '/search?category=system-category-id'
  );
  expect(
    screen.queryByRole('link', { name: 'Comédia' })
  ).not.toBeInTheDocument();
});

it('searches within the current category and resets pagination', () => {
  render(<SearchForm />);
  fireEvent.click(screen.getByRole('button', { name: 'Abrir busca' }));
  const input = screen.getByRole('textbox', { name: 'Buscar títulos' });
  expect(input).toHaveValue('Anterior');
  fireEvent.change(input, { target: { value: 'Filme & aventura' } });
  fireEvent.submit(input.closest('form')!);
  const url = new URL(push.mock.calls[0][0], 'http://localhost');
  expect(url.searchParams.get('category')).toBe('category-id');
  expect(url.searchParams.get('title')).toBe('Filme & aventura');
  expect(url.searchParams.has('page')).toBe(false);
  expect(url.searchParams.has('genre')).toBe(false);
});

it('keeps five category links and a separate favorites page link', () => {
  render(
    <HeaderNav
      categories={Array.from({ length: 7 }, (_, i) => ({
        category_id: `id-${i}`,
        name: `Categoria ${i}`,
      }))}
    />
  );
  expect(screen.getAllByRole('link', { name: /^Categoria / })).toHaveLength(5);
  expect(screen.getByRole('link', { name: 'Meus favoritos' })).toHaveAttribute(
    'href',
    '/favorites'
  );
});

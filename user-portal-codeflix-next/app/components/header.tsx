import HeaderNav from './header-nav';
import { getCategories } from '../services/category.service';

export async function Header() {
  return <HeaderNav categories={await getCategories()} />;
}

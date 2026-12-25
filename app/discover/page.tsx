import { getUnswipedProducts } from '@/lib/db/queries/products';
import DiscoverClient from './DiscoverClient';

export default async function DiscoverPage() {
  const userId = process.env.DEMO_USER_ID!;
  const initialCards = await getUnswipedProducts(userId, 10);
  return <DiscoverClient userId={userId} initialCards={initialCards} />;
}

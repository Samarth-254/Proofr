import { redirect } from 'next/navigation';
import { getPageContext } from '@/lib/server-context';

export const dynamic = 'force-dynamic';

export default async function DossierIndexPage() {
  const ctx = await getPageContext();
  const founders = await ctx.repo.getFounders();
  if (founders.length > 0) {
    redirect(`/dossier/${founders[0].id}`);
  }
  redirect('/discover');
}

import { getTranslations } from 'next-intl/server';
import { PageHeader } from '../../components/page-surface';
import { RolesAdminLink } from '../../components/roles-admin-link';

export const instant = false;

export default async function HomePage() {
  const t = await getTranslations('Session');

  return (
    <>
      <PageHeader title={t('homeTitle')} description={t('homeBody')} />
      <RolesAdminLink />
    </>
  );
}

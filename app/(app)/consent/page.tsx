import { ConsentForm } from '../../../features/auth/components/consent-form';

export const instant = false;

export default function AttendanceConsentPage() {
  return (
    <section className="mx-auto w-full max-w-xl border border-rule bg-surface p-6">
      <ConsentForm />
    </section>
  );
}

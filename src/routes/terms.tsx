import { createFileRoute } from '@tanstack/react-router';
import { LegalPage, Section } from '@/components/legal-page';
import { APP_NAME, SUPPORT_EMAIL } from '@/lib/app-info';

export const Route = createFileRoute('/terms')({
  head: () => ({ meta: [{ title: `Terms of use · ${APP_NAME}` }] }),
  component: Terms,
});

function Terms() {
  return (
    <LegalPage title="Terms of use" subtitle={`The rules for using ${APP_NAME}`}>
      <Section title="The service">
        <p>{APP_NAME} helps you record and understand your own money. It is provided free of charge, as is, and may change over time.</p>
      </Section>
      <Section title="Not financial advice">
        <p>Totals, charts, coach tips and prices are for information only. They may be incomplete or delayed and are not financial, tax or investment advice. {APP_NAME} does not move money, make payments or offer loans; payment links open your own UPI app.</p>
      </Section>
      <Section title="Your responsibilities">
        <ul>
          <li>Keep your device, PIN and password secure. The on-device PIN is a convenience lock, not encryption.</li>
          <li>Keep backups of data you care about. Guest data exists only on your device.</li>
          <li>Do not misuse the service, try to access other people's data or disrupt it.</li>
        </ul>
      </Section>
      <Section title="Liability">
        <p>To the extent the law allows, we are not liable for losses arising from decisions made using the app or from lost data.</p>
      </Section>
      <Section title="Ending use">
        <p>You can stop using {APP_NAME} and delete your account at any time from Settings.</p>
      </Section>
      <Section title="Contact">
        <p><a className="text-primary underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
      </Section>
    </LegalPage>
  );
}

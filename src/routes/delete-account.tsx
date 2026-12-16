import { createFileRoute } from '@tanstack/react-router';
import { LegalPage, Section } from '@/components/legal-page';
import { APP_NAME, SUPPORT_EMAIL } from '@/lib/app-info';

export const Route = createFileRoute('/delete-account')({
  head: () => ({ meta: [{ title: `Delete your account · ${APP_NAME}` }] }),
  component: DeleteAccountInfo,
});

function DeleteAccountInfo() {
  return (
    <LegalPage title="Delete your account" subtitle={`Remove your ${APP_NAME} account and data`}>
      <Section title="In the app">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Open {APP_NAME} and sign in.</li>
          <li>Go to <strong>Settings</strong>.</li>
          <li>Tap <strong>Delete account</strong>, enter your password and confirm.</li>
        </ol>
        <p>Your sign-in and the cloud copy of your data are deleted immediately. Data stored only on that device is cleared too.</p>
      </Section>
      <Section title="Without the app">
        <p>Email <a className="text-primary underline" href={`mailto:${SUPPORT_EMAIL}?subject=Delete%20my%20Ledgerly%20account`}>{SUPPORT_EMAIL}</a> from the address you signed up with and ask us to delete your account. We will delete it within 30 days and confirm by email.</p>
      </Section>
      <Section title="What is deleted">
        <ul>
          <li>Your email sign-in.</li>
          <li>All synced records: entries, budgets, goals, holdings, loans, borrowings, assets and settings.</li>
        </ul>
        <p>Nothing is kept afterwards, except encrypted Google Cloud backups that expire within about 30 days. Guest data never leaves your device: remove it with Settings → Delete all data, or by uninstalling the app.</p>
      </Section>
    </LegalPage>
  );
}

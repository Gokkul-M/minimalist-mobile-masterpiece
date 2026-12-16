import { createFileRoute } from '@tanstack/react-router';
import { LegalPage, Section } from '@/components/legal-page';
import { APP_NAME, SUPPORT_EMAIL } from '@/lib/app-info';

export const Route = createFileRoute('/privacy')({
  head: () => ({ meta: [{ title: `Privacy policy · ${APP_NAME}` }, { name: 'description', content: `How ${APP_NAME} handles your financial data.` }] }),
  component: Privacy,
});

function Privacy() {
  return (
    <LegalPage title="Privacy policy" subtitle={`How ${APP_NAME} handles your data`}>
      <p>{APP_NAME} is a personal finance tracker. You type in your own transactions, budgets, savings, investments and debts. {APP_NAME} does not connect to your bank, does not show ads and does not sell or share your data for advertising.</p>
      <Section title="Data stored on your device">
        <p>Everything you enter is saved in your device's app storage. If you use {APP_NAME} as a guest, your data never leaves your device. Uninstalling the app or clearing its storage deletes it unless you made a backup.</p>
        <p>Receipt photos and UPI screenshots are read with on-device text recognition. The images are not uploaded.</p>
      </Section>
      <Section title="If you create an account">
        <ul>
          <li><strong>Email address and password</strong>: used only to sign you in. Passwords are handled by Google Firebase Authentication; we never see them.</li>
          <li><strong>Your financial records</strong>: entries, budgets, goals, holdings, loans and settings are copied to a private Google Cloud Firestore document that only your account can read, so they sync between your devices. Receipt images are not uploaded.</li>
        </ul>
        <p>Data is encrypted in transit (HTTPS) and at rest by Google Cloud.</p>
      </Section>
      <Section title="Optional features that send data">
        <ul>
          <li><strong>Investment prices</strong>: when you add or refresh a holding, its ticker or fund code is sent to public market-data services to fetch the latest price. No personal details are included.</li>
          <li><strong>AI money coach</strong>: only when you ask it for advice, a summary of your totals and categories plus your question is sent to an AI service to write suggestions. It is not stored for training. If it is unavailable, tips are generated on your device instead.</li>
          <li><strong>Sharing and exports</strong>: summaries, CSV and JSON files go only where you choose to send them.</li>
        </ul>
      </Section>
      <Section title="Permissions">
        <ul>
          <li><strong>Camera</strong>: only to scan receipts and payment QR codes when you open the scanner.</li>
          <li><strong>Notifications</strong>: reminders for bills, EMIs and budgets, created on your device. You can turn them off at any time.</li>
        </ul>
      </Section>
      <Section title="Your choices">
        <ul>
          <li>Export a full backup or CSV from Settings at any time.</li>
          <li>Delete everything on the device with <strong>Settings → Delete all data</strong>.</li>
          <li>Delete your account and its cloud copy with <strong>Settings → Delete account</strong>, or follow the steps at <a className="text-primary underline" href="/delete-account">/delete-account</a>. Cloud data is removed immediately; Google's backups expire within about 30 days.</li>
        </ul>
      </Section>
      <Section title="Children">
        <p>{APP_NAME} is not directed at children under 13 and we do not knowingly collect their data.</p>
      </Section>
      <Section title="Contact">
        <p>Questions or requests: <a className="text-primary underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. We will tell you here and in the app before making material changes to this policy.</p>
      </Section>
    </LegalPage>
  );
}

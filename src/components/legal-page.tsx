import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { APP_NAME, POLICY_UPDATED } from '@/lib/app-info';

/** Public, sign-in-free page (privacy policy, terms, account deletion) in the app's gradient-header and sheet style. */
export function LegalPage({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="hero-surface px-5 pt-8 pb-16">
        <div className="mx-auto max-w-3xl">
          <a href="/" className="inline-flex items-center gap-2 text-sm opacity-80 hover:opacity-100">
            <ArrowLeft className="size-4" /> {APP_NAME}
          </a>
          <h1 className="mt-6 text-3xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm opacity-70">{subtitle}</p>
        </div>
      </header>
      <main className="sheet relative -mt-8 mx-auto max-w-3xl px-5 py-8 sm:px-8">
        <div className="legal space-y-6 text-[15px] leading-relaxed text-foreground">{children}</div>
        <p className="mt-10 text-xs text-muted-foreground">Last updated {POLICY_UPDATED}.</p>
        <nav className="mt-4 flex flex-wrap gap-4 text-sm">
          <a className="text-primary underline-offset-4 hover:underline" href="/privacy">Privacy policy</a>
          <a className="text-primary underline-offset-4 hover:underline" href="/terms">Terms of use</a>
          <a className="text-primary underline-offset-4 hover:underline" href="/delete-account">Delete your account</a>
        </nav>
      </main>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">{title}</h2>
      <div className="space-y-2 text-muted-foreground [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-foreground">{children}</div>
    </section>
  );
}

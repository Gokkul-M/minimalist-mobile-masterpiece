import { useState } from 'react';
import { UserX } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authMessage } from '@/lib/firebase';
import { deleteAccount } from '@/lib/account';
import { pauseSync } from '@/lib/cloud-sync';
import { useLedger } from '@/store/ledger';

/** Permanently deletes the signed-in account and its cloud copy (required by app stores for apps with sign-up). */
export function DeleteAccount({ onDone }: { onDone: () => void }) {
  const email = useLedger((s) => s.profile?.email);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  if (!email) return null;
  const run = async () => {
    if (!password) {
      toast.error('Enter your password to confirm.');
      return;
    }
    if (!confirm('Permanently delete your Ledgerly account and all data saved in it? This cannot be undone.')) return;
    setBusy(true);
    try {
      await deleteAccount(password);
      useLedger.getState().reset();
      pauseSync(false);
      toast.success('Your account and its data were deleted.');
      onDone();
    } catch (e) {
      toast.error(authMessage(e));
    } finally {
      setBusy(false);
      setPassword('');
    }
  };
  if (!open)
    return (
      <Button variant="ghost" className="pill mt-2 w-full text-destructive" onClick={() => setOpen(true)}>
        <UserX /> Delete account
      </Button>
    );
  return (
    <div className="mt-3 space-y-2">
      <p className="text-xs text-muted-foreground">This removes your sign-in and the cloud copy of your data for {email}. Download a backup first if you want to keep anything.</p>
      <Input type="password" autoComplete="current-password" placeholder="Password" aria-label="Password to confirm account deletion" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void run(); }} />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" className="pill" disabled={busy} onClick={() => { setOpen(false); setPassword(''); }}>Cancel</Button>
        <Button variant="destructive" className="pill" disabled={busy} onClick={() => void run()}>{busy ? 'Deleting…' : 'Delete forever'}</Button>
      </div>
    </div>
  );
}

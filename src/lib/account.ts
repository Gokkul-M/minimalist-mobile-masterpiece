import { firebase } from '@/lib/firebase';
import { clearPending, pauseSync } from '@/lib/cloud-sync';

/**
 * Permanently delete the signed-in account: its cloud copy (users/{uid}) and the sign-in itself.
 * The password is required again so a borrowed, unlocked phone cannot remove someone's account.
 */
export async function deleteAccount(password: string) {
  const { auth, db } = await firebase();
  const user = auth.currentUser;
  if (!user?.email) throw new Error('You are not signed in to an account.');
  const fa = await import('firebase/auth');
  const fs = await import('firebase/firestore');
  await fa.reauthenticateWithCredential(user, fa.EmailAuthProvider.credential(user.email, password));
  pauseSync(true);
  try {
    await fs.deleteDoc(fs.doc(db, 'users', user.uid));
    await fa.deleteUser(user);
    clearPending(user.uid);
  } catch (e) {
    pauseSync(false);
    throw e;
  }
}

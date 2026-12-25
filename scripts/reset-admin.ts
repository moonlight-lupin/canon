// An administrator who can't sign in any more (the password forgotten, the phone with the two-step codes lost) and has
// no other administrator to help: on the computer Canon runs on, a new password for one administrator account.
//   npm run reset-admin -- <username>
//   docker compose exec --user node canon npm run reset-admin -- <username>
// The password is shown once and is changed at the first sign-in; two-step sign-in is turned off, and the account is
// signed out everywhere. Canon can go on running. It goes into the change log.
import crypto from 'node:crypto';

const username = process.argv.slice(2).join(' ').trim();
const fail = (m: string): never => {
  console.error(m);
  process.exit(1);
};
if (!username) fail('Usage: npm run reset-admin -- <username>');
try {
  const { all, get, run, tx, closeDb } = await import('../server/db.ts');
  const { endSessionsOf, hashPassword, letIn } = await import('../server/auth.ts');
  const { revokeUserGrants } = await import('../server/oauth.ts');
  const { isAdmin } = await import('../server/lib/permissions.ts');
  const { asSystem } = await import('../server/lib/actor.ts');
  const { logChange } = await import('../server/repo/changelog.ts');
  const user = get<{ id: number; username: string; role: string }>('SELECT id, username, role FROM users WHERE username = ?', username);
  if (!user || !isAdmin(user)) {
    const admins = all<{ username: string; role: string }>('SELECT username, role FROM users').filter(isAdmin).map((u) => u.username);
    fail(`There is no administrator account “${username}”. Administrators: ${admins.join(', ') || 'none'}.`);
  }
  const password = crypto.randomBytes(12).toString('base64url');
  const hash = await hashPassword(password);
  asSystem(() => tx(() => {
    run("UPDATE users SET password_hash = ?, must_change_password = 1, totp_enabled = 0, totp_secret = NULL, recovery_codes = '[]', totp_last_step = NULL WHERE id = ?", hash, user!.id);
    letIn(user!.id);
    endSessionsOf(user!.id);
    revokeUserGrants(user!.id);
    logChange({ entity: 'users', entity_id: user!.id, action: 'update', summary: 'Password and two-step sign-in reset on the computer Canon runs on (npm run reset-admin)' });
  }));
  closeDb();
  console.log(`New password for ${user!.username}: ${password}`);
  console.log('Sign in with it and choose your own; then turn two-step sign-in on again (Settings → My profile).');
  process.exit(0);
} catch (e) {
  fail((e as Error).message);
}

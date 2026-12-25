// Settings → Security & privacy → Encryption (administrators): the status, encrypting a database made before
// 0.19.0, and a new recovery key (shown once). Making a new recovery key when there is one needs the
// administrator's password again: a signed-in browser left open is not enough to get a key that opens every backup.
import { apiRouter } from './helpers.ts';
import type express from 'express';
import { z } from 'zod';
import { requireAdmin, sessionUser, verifyPassword } from '../auth.ts';
import { get } from '../db.ts';
import { recoveryInfo } from '../lib/keys.ts';
import { convertCopies, encryptNow, encryptionStatus, newRecoveryKey } from '../repo/encryption.ts';

export const encryptionRoutes = apiRouter();
const h = (fn: (req: express.Request) => unknown) => async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await fn(req));
  } catch (e) {
    next(e);
  }
};

encryptionRoutes.get('/security/encryption', requireAdmin, h(() => encryptionStatus()));
/** The administrator's password again, for what hands out a recovery key (a browser left signed in is not enough). */
async function passwordAgain(req: express.Request) {
  const { password } = z.object({ password: z.string().max(500) }).parse(req.body ?? {});
  const u = sessionUser(req)!;
  const row = get<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = ?', u.id);
  if (!row || !(await verifyPassword(password, row.password_hash))) throw Object.assign(new Error('That password is not right.'), { status: 403 });
}

encryptionRoutes.post('/security/encryption/encrypt', requireAdmin, h(async (req) => {
  await passwordAgain(req);
  const r = await encryptNow();
  // the plain copies once the recovery key is on its way to the administrator
  const copies = () => void convertCopies().catch((e) => console.error('Encrypting the plain copies:', (e as Error).message));
  if (req.res!.closed || req.res!.destroyed) copies();
  else req.res!.once('close', copies);
  return r;
}));
/** Plain copies left after Encrypt now (a drive unplugged, a file in use), encrypted now. */
encryptionRoutes.post('/security/encryption/copies', requireAdmin, h(() => convertCopies()));
encryptionRoutes.post('/security/recovery-key', requireAdmin, h(async (req) => {
  if (recoveryInfo()) await passwordAgain(req);
  return newRecoveryKey();
}));

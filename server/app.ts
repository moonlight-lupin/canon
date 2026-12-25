import express from 'express';
import fs from 'node:fs';
import { config } from './config.ts';
import { believed, cleanForwarded } from './lib/proxies.ts';
import { sentSession, sessionUser } from './auth.ts';
import { personOf } from './repo/lending-self.ts';
import { publicUrl } from './lib/public-url.ts';
import './db.ts';
import { api } from './api.ts';
import { oauthRouter } from './oauth.ts';
import { mcpRouter } from './mcp.ts';
import { visitorFormRouter } from './routes/visitor-form.ts';

/**
 * The web app's Content-Security-Policy (0.20.1). Scripts only from Canon itself — never inline or from elsewhere —
 * so text that slipped into a page as HTML can't run. Styles may be inline (slide themes and print layouts are
 * <style> elements); pictures may be data: (QR codes, signatures) or blob: (a receipt fetched with a sign-in token);
 * nothing is loaded from other sites (fetch() of a data: address is refused too: Canon never needs one). Another site
 * can't frame Canon (clickjacking). A route with a policy of its own
 * (the visitor form, the sign-in consent page, uploaded files) sets it after this one and replaces it.
 */
export const APP_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "frame-src 'self' blob:",
  "worker-src 'self' blob:",
  // a PDF receipt opened in a tab of its own (a blob: from the member's claim page) is a plugin document in Chrome,
  // and inherits this policy: 'none' could leave it blank. Canon embeds no <object> or <embed> of its own.
  "object-src 'self' blob:",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const jsonBody = { signedIn: express.json({ limit: '2mb' }), member: express.json({ limit: '500kb' }), anyone: express.json({ limit: '100kb' }) };
/** How long someone who isn't signed in has to finish sending a request's JSON. */
const ANYONE_MS = 30_000;
/** A member signed in on their phone (claims, the lending library): a drawn signature needs more room than a sign-in. */
function memberOnPhone(req: express.Request): boolean {
  const token = req.get('X-Self-Token');
  if (!token) return false;
  for (const purpose of ['claims', 'library'] as const) {
    try {
      return !!personOf(token, purpose);
    } catch { /* not signed in for this */ }
  }
  return false;
}
/**
 * The JSON of an API request. Its size is held in memory until it has all arrived, so someone who isn't signed in may
 * send only a little, and must finish it soon (review of the 0.22.0 fixes: unfinished 2 MB bodies from anyone).
 */
function readJson(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!req.is('json')) return next();
  if (sessionUser(req)) return jsonBody.signedIn(req, res, next);
  const slow = setTimeout(() => req.destroy(), ANYONE_MS);
  slow.unref();
  const done = () => clearTimeout(slow);
  req.once('end', done).once('close', done);
  (memberOnPhone(req) ? jsonBody.member : jsonBody.anyone)(req, res, (e?: unknown) => {
    // a long text saved after the sign-in ended: say that, not that the text is too long
    if ((e as { type?: string } | undefined)?.type === 'entity.too.large' && sentSession(req)) return res.status(401).json({ error: 'Not signed in' });
    next(e);
  });
}

/** Build the Express app (no listen) so tests can mount it on an ephemeral port. */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // /API/… is not /api/…: the headers below and the sign-in gate read the path as written (routes/helpers.ts)
  app.enable('case sensitive routing');
  // Evaluated per request so the choice in Settings applies without a restart. Only the church's own proxy is believed
  // about the visitor's address (lib/proxies.ts): an address someone writes into X-Forwarded-For themselves can't
  // dodge the sign-in limits (0.18.0 review; 0.22.0 audit: not from the church's own network either).
  app.set('trust proxy', (addr: string) => believed(addr));

  // before anything reads the visitor's address
  app.use((req, _res, next) => {
    if (req.headers['x-forwarded-for'] !== undefined) {
      const clean = cleanForwarded(req.headers['x-forwarded-for']);
      if (clean) req.headers['x-forwarded-for'] = clean;
      else delete req.headers['x-forwarded-for'];
    }
    next();
  });
  app.use((req, res, next) => {
    // every "too many" says when to try again (0.19.9 review): each limit sets its own Retry-After; one that doesn't
    // gets a minute
    const writeHead = res.writeHead;
    res.writeHead = function (this: typeof res, ...args: Parameters<typeof writeHead>) {
      if (this.statusCode === 429 || args[0] === 429) {
        if (!this.getHeader('Retry-After')) this.setHeader('Retry-After', '60');
      }
      return writeHead.apply(this, args);
    } as typeof writeHead;
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', APP_CSP);
    // reached over https at its public address: that browser keeps to https there (half a year, renewed at each visit)
    if (req.secure && publicUrl() === `https://${req.get('host')}`) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
    // the API's answers carry members' data: never kept in a browser's cache on a shared office PC (a route that
    // serves something cacheable, e.g. a picture, sets its own)
    if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // OAuth 2.1 authorization server + MCP endpoint (for claude.ai and other agents)
  app.use(oauthRouter);
  app.use('/mcp', mcpRouter);

  app.use('/api', readJson, api);
  // the public visitor form (/v/<token>): no sign-in, its own small HTML page
  app.use(visitorFormRouter);

  // Web app (production build). In development Vite serves the client and proxies here.
  if (fs.existsSync(config.distDir)) {
    app.use(express.static(config.distDir, { index: false, maxAge: '1h' }));
    // a script from before an update is gone: 404, not the page itself (which the browser would try to run)
    app.use('/assets', (_req, res) => void res.status(404).type('text').send('Not found'));
    app.get(/^\/(?!api\/|mcp|oauth\/|\.well-known\/|v\/).*/, (_req, res) => {
      // by root, not an absolute path: send refuses a path with a dot-folder in it (an install under .something)
      res.sendFile('index.html', { root: config.distDir });
    });
  }

  // what goes wrong before a route sees the request (a body that isn't JSON, or is too large): said as the API says
  // things, without the inner workings
  app.use((err: Error & { status?: number }, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(err);
    const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 413 ? 'That is too large.' : status === 500 ? 'Something went wrong in Canon. The log has the details.' : 'Canon could not read that request.' });
  });
  return app;
}

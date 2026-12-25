// Whose word Canon takes for a visitor's address (X-Forwarded-For) and for https (X-Forwarded-Proto): a tunnel or
// proxy on this computer, in Docker also one in Canon's own Docker network (the tunnel container), and the addresses
// an administrator lists in Settings → Church for a proxy on another computer. Docker's gateway is not one of them: on
// Docker Desktop every visitor arrives from it, so its word would be anyone's (review of the 0.22.0 fixes). Before 0.22.0 any private address was
// believed, so someone on the church's own Wi-Fi could write a new address with every guess at a password.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import type { Request } from 'express';
import { getSettings } from '../repo/settings.ts';
import { trustProxy } from './public-url.ts';

const plain = (a: string | undefined) => (a ?? '').replace(/^::ffff:(?=\d+\.)/i, '').split('%')[0];
const familyOf = (a: string) => (net.isIPv6(a) ? 'ipv6' : 'ipv4');
const inDocker = () => process.env.CANON_DOCKER === '1';

/** The first address of a network ("172.18.0.2/16" → 172.18.0.1), which Docker gives its gateway unless told otherwise. */
function firstAddress(cidr: string): string {
  const [a, bits] = cidr.split('/');
  const n = a.split('.').reduce((x, p) => x * 256 + Number(p), 0);
  const size = 2 ** (32 - Number(bits));
  const g = Math.floor(n / size) * size + 1;
  return [24, 16, 8, 0].map((s) => Math.floor(g / 2 ** s) % 256).join('.');
}
/** The default routes in Linux's /proc/net/route (addresses in hexadecimal, last byte first). */
export function defaultRoutes(table: string): string[] {
  return table.split('\n').slice(1).map((l) => l.trim().split(/\s+/)).filter((c) => c[1] === '00000000' && /^[0-9A-F]{8}$/i.test(c[2] ?? '') && c[2] !== '00000000')
    .map((c) => [6, 4, 2, 0].map((i) => parseInt(c[2].slice(i, i + 2), 16)).join('.'));
}

let own: { at: number; self: net.BlockList; docker: net.BlockList; gateway: net.BlockList } | null = null;
/** For tests: look at the networks afresh. */
export const forgetNetworks = () => { own = null; };
/** This computer's own addresses, and (in Docker) the networks Docker gave Canon; looked up again every minute. */
function ownNetworks() {
  if (own && Date.now() - own.at < 60_000) return own;
  const self = new net.BlockList();
  const docker = new net.BlockList();
  const gateway = new net.BlockList();
  self.addSubnet('127.0.0.0', 8, 'ipv4');
  self.addAddress('::1', 'ipv6');
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) {
      const family = a.family === 'IPv6' ? 'ipv6' : 'ipv4';
      self.addAddress(plain(a.address), family);
      // Docker's own range (172.16/12): with "network_mode: host" the church's network is not taken for Docker's
      if (inDocker() && family === 'ipv4' && /^172\.(1[6-9]|2\d|3[01])\./.test(a.address) && a.cidr) {
        docker.addSubnet(a.address, Number(a.cidr.split('/')[1]), 'ipv4');
        gateway.addAddress(firstAddress(a.cidr), 'ipv4');
      }
    }
  }
  if (inDocker()) {
    try {
      for (const g of defaultRoutes(fs.readFileSync('/proc/net/route', 'utf8'))) gateway.addAddress(g, 'ipv4');
    } catch { /* not Linux (a test): the first address is known */ }
  }
  own = { at: Date.now(), self, docker, gateway };
  return own;
}
const has = (list: net.BlockList, a: string) => !!net.isIP(a) && list.check(a, familyOf(a));

/** The addresses in Settings, read: "192.168.1.5", "192.168.1.0/28", several with commas. */
export function parseProxies(text: string): { list: string[] } | { error: string } {
  const list = text.split(/[\s,;]+/).filter(Boolean);
  for (const p of list) {
    const [a, bits, more] = p.split('/');
    const max = net.isIPv6(a) ? 128 : 32;
    // a whole church network is exactly what must not be believed
    if (!net.isIP(a) || more !== undefined || (bits !== undefined && (!/^\d{1,3}$/.test(bits) || Number(bits) > max || Number(bits) < (max === 32 ? 24 : 64)))) {
      return { error: `“${p}” is not a proxy’s address: enter the IP address of the computer it runs on, e.g. 192.168.1.5.` };
    }
  }
  return { list };
}

/** Is this the address of a proxy Canon believes? */
export function believed(address: string | undefined): boolean {
  if (!trustProxy()) return false;
  const a = plain(address);
  const mine = ownNetworks();
  if (has(mine.self, a) || (has(mine.docker, a) && !has(mine.gateway, a))) return true;
  const p = parseProxies(getSettings().trusted_proxies ?? '');
  if ('error' in p || !p.list.length) return false;
  const listed = new net.BlockList();
  for (const x of p.list) {
    const [addr, bits] = x.split('/');
    if (bits) listed.addSubnet(addr, Number(bits), familyOf(addr));
    else listed.addAddress(addr, familyOf(addr));
  }
  return has(listed, a);
}

// Addresses whose requests name other visitors, though Canon doesn't take their word: the visitors each has named. One
// request with a made-up header is no proxy; three different visitors look like one.
const named = new Map<string, Set<string>>();
let unlisted: { address: string; at: number } | null = null;
function noteProxy(peer: string, visitor: string) {
  const seen = named.get(peer) ?? new Set<string>();
  named.delete(peer);
  named.set(peer, seen);
  if (seen.size < 3) seen.add(visitor);
  while (named.size > 100) named.delete(named.keys().next().value!);
  if (seen.size >= 3) unlisted = { address: peer, at: Date.now() };
}
/** A proxy whose word Canon doesn't take, seen in the last week (the security checklist says so), and where it runs. */
export function unlistedProxy(): { address: string; where: 'here' | 'docker' | 'elsewhere' } | null {
  if (!unlisted || Date.now() - unlisted.at > 7 * 86400_000 || believed(unlisted.address)) return null;
  const mine = ownNetworks();
  return { address: unlisted.address, where: has(mine.self, unlisted.address) ? 'here' : has(mine.gateway, unlisted.address) ? 'docker' : 'elsewhere' };
}

/**
 * X-Forwarded-For with only addresses in it (a port after one is dropped). The rest of Canon takes the visitor's
 * address from it: for limits, the log and account notices, where any other text could pass for something it isn't.
 */
export function cleanForwarded(header: string | string[] | undefined): string | undefined {
  const all = String(header ?? '').split(',').map((x) => x.trim().replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1').replace(/^\[([^\]]+)\](:\d+)?$/, '$1'));
  // what stands left of an entry that is no address was there before the proxy wrote it: the visitor may have typed it
  const list = all.slice(all.findLastIndex((x) => !net.isIP(x)) + 1);
  return list.length ? list.join(', ') : undefined;
}

/**
 * Whether many people stand behind the address Canon sees for this request: a proxy it doesn't take the word of (or
 * one on this computer that doesn't say who the visitor is), or Docker's own gateway. Eight wrong passwords from "one
 * address" would then shut everyone out (0.22.0 audit), so such an address gets a wider limit; each account's own wait
 * after wrong passwords holds as ever.
 */
export function sharedAddress(req: Request): boolean {
  const peer = plain(req.socket.remoteAddress);
  if (plain(req.ip) !== peer) return false; // a believed proxy told us the visitor's own address
  const visitor = String(req.headers['x-forwarded-for'] ?? req.headers['cf-connecting-ip'] ?? '').split(',').at(-1)!.trim();
  if (visitor) {
    if (!believed(peer)) noteProxy(peer, visitor);
    return true;
  }
  const mine = ownNetworks();
  return has(mine.docker, peer) || has(mine.gateway, peer) || (trustProxy() && has(mine.self, peer));
}

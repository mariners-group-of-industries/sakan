/** Passwords, sessions and attempt limits. */
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { sql } from './db.mjs';

const derive = promisify(scrypt);
const COOKIE = 'sakan_session';
const DAYS = { customer: 30, staff: 7, admin: 7 };
const sha = (text) => createHash('sha256').update(text).digest('hex');
export const fail = (status, message) => Object.assign(new Error(message), { status, expose: true });

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}.${(await derive(password, salt, 64)).toString('base64')}`;
}
export async function checkPassword(password, stored) {
  const [salt, hash] = stored.split('.');
  const actual = await derive(password, Buffer.from(salt, 'base64'), 64);
  return timingSafeEqual(actual, Buffer.from(hash, 'base64'));
}
// Checked when no account matches, so both cases take the same time.
let decoy;
export const wastePassword = async (password) => checkPassword(password, (decoy ||= await hashPassword('no such account')));

export function sameSecret(given, expected) {
  return timingSafeEqual(Buffer.from(sha(String(given))), Buffer.from(sha(String(expected))));
}

const cookie = (req, value, seconds, name = COOKIE) =>
  `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${req.secure ? '; Secure' : ''}`;

export async function startSession(req, res, user) {
  const token = randomBytes(32).toString('base64url');
  const days = DAYS[user.role];
  await sql('delete from sessions where expires_at < now()');
  await sql(`insert into sessions(token_hash, user_id, expires_at) values ($1, $2, now() + $3::int * interval '1 day')`, [sha(token), user.id, days]);
  res.setHeader('Set-Cookie', cookie(req, token, days * 86400));
}
const tokenOf = (req, name = COOKIE) => (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

export async function endSession(req, res) {
  const token = tokenOf(req);
  if (token) await sql('delete from sessions where token_hash = $1', [sha(token)]);
  res.setHeader('Set-Cookie', cookie(req, '', 0));
}
/** Signs the user out everywhere, for example after a password change. */
export const endAllSessions = (userId) => sql('delete from sessions where user_id = $1', [userId]);

export async function currentUser(req) {
  const token = tokenOf(req);
  if (!token) return null;
  const [user] = await sql(
    `select u.id, u.role, u.name, u.phone, u.email, u.address, u.zone, u.title, u.permissions from sessions s join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now() and u.active`, [sha(token)]);
  return user || null;
}

/** The stored form of this browser's own key, or null when it has none. Only a hash reaches the database. */
const DEVICE = 'sakan_device';
export const deviceOf = (req) => { const token = tokenOf(req, DEVICE); return token ? sha(token) : null; };
/** Gives the browser a key if it has none, and keeps it for a year from now. */
export function keepDevice(req, res) {
  const token = tokenOf(req, DEVICE) || randomBytes(32).toString('base64url');
  res.setHeader('Set-Cookie', cookie(req, token, 365 * 86400, DEVICE));
  return sha(token);
}

/** Counts this attempt and refuses once there are more than `max` within `minutes`. */
export async function limit(key, max, minutes) {
  await sql("delete from attempts where at < now() - interval '1 day'");
  await sql('insert into attempts(key) values ($1)', [key]);
  const [{ n }] = await sql(`select count(*)::int as n from attempts where key = $1 and at > now() - $2::int * interval '1 minute'`, [key, minutes]);
  if (n > max) throw fail(429, 'Too many attempts. Please wait a few minutes and try again.');
}
export const clearLimit = (key) => sql('delete from attempts where key = $1', [key]);

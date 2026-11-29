import { createHash, randomBytes, randomUUID, scrypt as derive, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { emailAddress, profileFields, validatePassword } from '../web/assets/credentials.js';
import { transaction } from './db.mjs';
import { checked, HttpError, json, readJson } from './http.mjs';

const scrypt = promisify(derive);
const sessionAge = 7 * 24 * 60 * 60;
const cookieName = 'qfly_session';
const dummySalt = randomBytes(16).toString('hex');
const dummyKey = Buffer.alloc(64);
const sessionHash = (token) => createHash('sha256').update(token).digest('hex');

async function passwordRecord(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}

async function checkPassword(password, record) {
  const [salt, encoded] = record?.split(':') ?? [dummySalt, null];
  const key = await scrypt(password, salt, 64);
  return timingSafeEqual(key, encoded ? Buffer.from(encoded, 'hex') : dummyKey);
}

function tokenFrom(request) {
  const tokens = (request.headers.cookie ?? '').split(';').map((piece) => piece.trim());
  const token = tokens.find((piece) => piece.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  return /^[a-f0-9]{64}$/.test(token ?? '') ? token : null;
}

function sessionCookie(token, age, secure) {
  return `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`;
}

export function accounts(db, { secure = false } = {}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, role TEXT NOT NULL CHECK (role IN ('customer', 'admin')),
      name TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL, password_record TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);
  `);

  const publicFields = 'id, email, role, name, phone, address';
  const byId = db.prepare(`SELECT ${publicFields} FROM users WHERE id = ?`);
  const byEmail = db.prepare('SELECT id, role, password_record FROM users WHERE email = ?');
  const insertUser = db.prepare('INSERT INTO users (id, email, role, name, phone, address, password_record) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const userForToken = db.prepare(`
    SELECT u.id, u.email, u.role, u.name, u.phone, u.address FROM users u
    JOIN sessions s ON s.user_id = u.id WHERE s.token_hash = ? AND s.expires_at > ?
  `);
  const insertSession = db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)');
  const deleteSession = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const purge = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
  const saveProfile = db.prepare('UPDATE users SET name = ?, phone = ?, address = ? WHERE id = ?');

  function sessionUser(request) {
    const token = tokenFrom(request);
    return token ? userForToken.get(sessionHash(token), Date.now()) ?? null : null;
  }

  function requireUser(request) {
    const user = sessionUser(request);
    if (!user) throw new HttpError(401, 'Войдите в кабинет.');
    return user;
  }

  function revoke(request) {
    const token = tokenFrom(request);
    if (token) deleteSession.run(sessionHash(token));
  }

  function issue(request, userId) {
    const token = randomBytes(32).toString('hex');
    const now = Date.now();
    purge.run(now);
    revoke(request);
    insertSession.run(sessionHash(token), userId, now + sessionAge * 1000);
    return sessionCookie(token, sessionAge, secure);
  }

  async function seedAdmin(address, password) {
    if (!address && !password) return;
    if (!address || !password) throw Error('Set both QFLY_ADMIN_EMAIL and QFLY_ADMIN_PASSWORD.');
    const email = emailAddress(address);
    const record = await passwordRecord(validatePassword(password));
    transaction(db, () => {
      const existing = byEmail.get(email);
      if (existing?.role === 'admin') return;
      if (existing) throw Error('QFLY_ADMIN_EMAIL is already used by a customer.');
      insertUser.run(randomUUID(), email, 'admin', 'Диспетчер QFly', '', '', record);
    });
  }

  async function register(request, response) {
    const data = await readJson(request);
    const email = checked(() => emailAddress(data.email));
    const { name, phone, address } = checked(() => profileFields(data));
    const record = await passwordRecord(checked(() => validatePassword(data.password)));
    const userId = randomUUID();
    const cookie = transaction(db, () => {
      if (byEmail.get(email)) throw new HttpError(409, 'Этот email уже зарегистрирован. Войдите в кабинет.');
      insertUser.run(userId, email, 'customer', name, phone, address, record);
      return issue(request, userId);
    });
    response.setHeader('Set-Cookie', cookie);
    json(response, 201, { user: byId.get(userId) });
  }

  async function login(request, response) {
    const data = await readJson(request);
    const email = checked(() => emailAddress(data.email));
    const password = checked(() => validatePassword(data.password));
    const user = byEmail.get(email);
    if (!await checkPassword(password, user?.password_record) || !user) {
      throw new HttpError(401, 'Неверный email или пароль.');
    }
    const cookie = transaction(db, () => issue(request, user.id));
    response.setHeader('Set-Cookie', cookie);
    json(response, 200, { user: byId.get(user.id) });
  }

  async function router(request, response, path) {
    switch (`${request.method} ${path}`) {
      case 'GET /api/session':
        json(response, 200, { user: sessionUser(request) });
        return true;
      case 'POST /api/register':
        await register(request, response);
        return true;
      case 'POST /api/login':
        await login(request, response);
        return true;
      case 'POST /api/logout':
        revoke(request);
        response.setHeader('Set-Cookie', sessionCookie('', 0, secure));
        json(response, 200, {});
        return true;
      case 'PATCH /api/profile': {
        const user = requireUser(request);
        const data = await readJson(request);
        const { name, phone, address } = checked(() => profileFields(data));
        saveProfile.run(name, phone, address, user.id);
        json(response, 200, { user: byId.get(user.id) });
        return true;
      }
      default:
        return false;
    }
  }

  return { router, seedAdmin, requireUser };
}

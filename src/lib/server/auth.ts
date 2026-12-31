import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RequestEvent } from '@sveltejs/kit';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { parseSetCookieHeader } from 'better-auth/cookies';
import { hashPassword } from 'better-auth/crypto';
import { username } from 'better-auth/plugins/username';
import { DATA_DIR } from '$app/env/private';
import type { Db } from './db/connect.js';
import { openDatabase } from './db/index.js';
import * as schema from './db/schema.js';

export const MIN_PASSWORD_LENGTH = 10;
const DAY = 60 * 60 * 24;

/** The key that signs session cookies. It is created once and stays with the data. */
function secret() {
	const file = join(DATA_DIR, 'auth-secret');
	if (!existsSync(file)) {
		writeFileSync(file, randomBytes(32).toString('base64url'), { mode: 0o600 });
	}
	return readFileSync(file, 'utf8');
}

// Better Auth's own HTTP endpoints are not mounted: the app calls it from form actions only,
// so nobody can sign up or change an account from outside those forms.
function createAuth(https: boolean) {
	return betterAuth({
		baseURL: https ? 'https://localhost' : 'http://localhost',
		secret: secret(),
		database: drizzleAdapter(openDatabase().db, { provider: 'sqlite', schema }),
		emailAndPassword: {
			enabled: true,
			disableSignUp: true,
			minPasswordLength: MIN_PASSWORD_LENGTH
		},
		session: { expiresIn: 30 * DAY, updateAge: DAY },
		advanced: { useSecureCookies: https },
		telemetry: { enabled: false },
		plugins: [username()]
	});
}

// The app answers on both HTTP and HTTPS. Each has its own cookie, and the HTTPS one is Secure.
const instances: Partial<Record<'http' | 'https', ReturnType<typeof createAuth>>> = {};
function authFor(event: RequestEvent) {
	const https = event.url.protocol === 'https:';
	return (instances[https ? 'https' : 'http'] ??= createAuth(https));
}

function applyCookies(event: RequestEvent, headers: Headers) {
	for (const [name, cookie] of parseSetCookieHeader(headers.get('set-cookie') ?? '')) {
		event.cookies.set(name, decodeURIComponent(cookie.value), {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			secure: event.url.protocol === 'https:',
			maxAge: cookie['max-age']
		});
	}
}

export async function getUser(event: RequestEvent) {
	const { response, headers } = await authFor(event).api.getSession({
		headers: event.request.headers,
		returnHeaders: true
	});
	applyCookies(event, headers);
	return response ? { id: response.user.id, name: response.user.name } : null;
}

/** Returns false when the name or the password is wrong. */
export async function signIn(event: RequestEvent, name: string, password: string) {
	try {
		const { headers } = await authFor(event).api.signInUsername({
			body: { username: name, password },
			headers: event.request.headers,
			returnHeaders: true
		});
		applyCookies(event, headers);
		return true;
	} catch (error) {
		if (isClientError(error)) return false;
		throw error;
	}
}

export async function signOut(event: RequestEvent) {
	const { headers } = await authFor(event).api.signOut({
		headers: event.request.headers,
		returnHeaders: true
	});
	applyCookies(event, headers);
}

/** Also signs out every other device. Returns false when the current password is wrong. */
export async function changePassword(event: RequestEvent, current: string, next: string) {
	try {
		const { headers } = await authFor(event).api.changePassword({
			body: { currentPassword: current, newPassword: next, revokeOtherSessions: true },
			headers: event.request.headers,
			returnHeaders: true
		});
		applyCookies(event, headers);
		return true;
	} catch (error) {
		if (isClientError(error)) return false;
		throw error;
	}
}

function isClientError(error: unknown) {
	const code = (error as { statusCode?: unknown } | null)?.statusCode;
	return typeof code === 'number' && code >= 400 && code < 500;
}

export function hasUsers(db: Db) {
	return db.select({ id: schema.user.id }).from(schema.user).limit(1).get() !== undefined;
}

/** Returns false when the name is taken or, with `onlyIfFirst`, when a user exists already. */
export async function createUser(
	db: Db,
	name: string,
	password: string,
	{ onlyIfFirst = false } = {}
) {
	const hash = await hashPassword(password);
	const id = crypto.randomUUID();
	const now = new Date();
	return db.transaction((tx) => {
		if (onlyIfFirst && hasUsers(tx as unknown as Db)) return false;
		const added = tx
			.insert(schema.user)
			.values({
				id,
				name,
				username: name.toLowerCase(),
				displayUsername: name,
				email: `${name.toLowerCase()}@user.invalid`, // required by Better Auth, never used
				updatedAt: now
			})
			.onConflictDoNothing()
			.run();
		if (added.changes === 0) return false;
		tx.insert(schema.account)
			.values({
				id: crypto.randomUUID(),
				accountId: id,
				providerId: 'credential',
				userId: id,
				password: hash,
				updatedAt: now
			})
			.run();
		return true;
	});
}

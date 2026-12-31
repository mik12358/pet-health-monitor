// Sets a new random password for a user and signs them out everywhere.
// Usage: node scripts/reset-password.js <username>
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { hashPassword } from 'better-auth/crypto';

const name = process.argv[2]?.toLowerCase();
const db = new Database(join(process.env.DATA_DIR ?? './data', 'pet-health.db'), {
	fileMustExist: true
});
const users = db.prepare('select id, username from user').all();
const user = users.find((u) => u.username === name);
if (!user) {
	console.error(`Usage: node scripts/reset-password.js <username>`);
	console.error(`Users: ${users.map((u) => u.username).join(', ') || 'none'}`);
	process.exit(1);
}

const password = randomBytes(12).toString('base64url');
const hash = await hashPassword(password);
db.transaction(() => {
	db.prepare('update account set password = ? where user_id = ?').run(hash, user.id);
	db.prepare('delete from session where user_id = ?').run(user.id);
})();
console.log(`New password for ${user.username}: ${password}`);

import { DATA_DIR } from '$app/env/private';
import { connect } from './connect.js';

let connection: ReturnType<typeof connect> | undefined;

export function openDatabase() {
	connection ??= connect(DATA_DIR);
	return connection;
}

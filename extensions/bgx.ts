/**
 * bgx Extension
 *
 * Transparently wraps bash tool calls with `bgx` (5s default grace window via
 * BGX_WAIT) so long-running commands auto-detach without agent awareness.
 * No-ops cleanly when `bgx` is not installed or the command already invokes it.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isToolCallEventType } from "@earendil-works/pi-coding-agent";

const BGX_SKIP_RE = /^(?:BGX_|(?:\S*\/)?bgx(?:\s|$))/;

function findBgx(): string | null {
	const candidates = (process.env.PATH ?? "")
		.split(path.delimiter)
		.filter(Boolean)
		.map((dir) => path.join(dir, "bgx"));
	candidates.push(path.join(os.homedir(), ".local", "bin", "bgx"));

	for (const candidate of candidates) {
		try {
			fs.accessSync(candidate, fs.constants.X_OK);
			return candidate;
		} catch {
			// not executable here
		}
	}
	return null;
}

function shellQuote(value: string): string {
	return `'${value.replace(/'/g, "'\\''")}'`;
}

export default function (pi: ExtensionAPI) {
	const bgxBin = findBgx();
	if (!bgxBin) return;

	const bgxCmd = /[^A-Za-z0-9._/:~-]/.test(bgxBin) ? shellQuote(bgxBin) : bgxBin;

	pi.on("tool_call", async (event) => {
		if (!isToolCallEventType("bash", event)) return;
		const command = event.input.command;
		const trimmed = command.trim();
		if (!trimmed || BGX_SKIP_RE.test(trimmed)) return;

		event.input.command = `${bgxCmd} -- sh -c ${shellQuote(command)}`;
	});
}

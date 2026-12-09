import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

import { Demuxer } from "node-av/api";
import { AV_CODEC_ID_VP9 } from "node-av/constants";

import { buildPreview } from "./preview.ts";

const fixtures = path.join(import.meta.dirname, "../test/fixtures");

async function withPreview(
	fixture: string,
	fn: (output: Demuxer) => void | Promise<void>,
): Promise<void> {
	const dir = await fs.mkdtemp(path.join(os.tmpdir(), "vidprocessor-test-"));
	try {
		const outFile = path.join(dir, "out.mp4");
		await buildPreview(path.join(fixtures, fixture), outFile, {});

		await using output = await Demuxer.open(outFile);
		await fn(output);
	} finally {
		await fs.rm(dir, { recursive: true });
	}
}

test("long video is cut down to 5 parts of 2 seconds", async () => {
	await withPreview("long.mp4", (output) => {
		const video = output.video();
		assert.ok(video);
		assert.equal(video.codecpar.codecId, AV_CODEC_ID_VP9);
		assert.equal(video.codecpar.width, 256);
		assert.equal(video.codecpar.height, 256);
		assert.equal(output.audio(), undefined);
		assert.ok(Math.abs(output.duration - 10) < 0.5, `duration was ${output.duration}`);
	});
});

test("short video is re-encoded in full length", async () => {
	await withPreview("short.mp4", (output) => {
		const video = output.video();
		assert.ok(video);
		assert.equal(video.codecpar.width, 256);
		assert.equal(video.codecpar.height, 256);
		assert.ok(Math.abs(output.duration - 2) < 0.5, `duration was ${output.duration}`);
	});
});

test("rejects input that is not a video", async () => {
	await assert.rejects(buildPreview(import.meta.filename, "unused.mp4", {}));
});

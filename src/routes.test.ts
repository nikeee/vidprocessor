import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import { after, before, test } from "node:test";

import { Demuxer } from "node-av/api";

import { app } from "./app.ts";

const fixture = await fs.readFile(path.join(import.meta.dirname, "../test/fixtures/short.mp4"));

// Serves the fixture for the URL based route
const fileServer = createServer((req, res) => {
	if (req.url === "/short.mp4") {
		res.writeHead(200, { "Content-Type": "video/mp4" }).end(fixture);
	} else {
		res.writeHead(404).end();
	}
});
let fileServerUrl: string;

before(async () => {
	await new Promise<void>((resolve) => fileServer.listen(0, "127.0.0.1", resolve));
	fileServerUrl = `http://127.0.0.1:${(fileServer.address() as AddressInfo).port}`;
});

after(() => {
	fileServer.close();
});

function upload(fieldName: string, fileName: string) {
	const body = new FormData();
	body.append(fieldName, new File([fixture], fileName));
	return app.request("/preview", { method: "POST", body });
}

async function assertIsPreview(res: Response) {
	assert.equal(res.status, 200);
	assert.equal(res.headers.get("Content-Type"), "video/mp4");

	await using output = await Demuxer.open(Buffer.from(await res.arrayBuffer()));
	assert.equal(output.video()?.codecpar.width, 256);
}

test("GET /_health", async () => {
	const res = await app.request("/_health");
	assert.equal(res.status, 200);
	assert.deepEqual(await res.json(), { status: "ok" });
});

test("GET /docs/json contains the preview routes", async () => {
	const res = await app.request("/docs/json");
	assert.equal(res.status, 200);
	const spec = (await res.json()) as { paths: Record<string, object> };
	assert.deepEqual(Object.keys(spec.paths["/preview"] ?? {}).sort(), ["get", "post"]);
});

test("POST /preview returns a preview", async () => {
	await assertIsPreview(await upload("video", "short.mp4"));
});

test("POST /preview rejects unsupported file extensions", async () => {
	const res = await upload("video", "short.txt");
	assert.equal(res.status, 400);
	assert.deepEqual(await res.json(), { message: "Invalid file" });
});

test("POST /preview rejects a missing video field", async () => {
	const res = await upload("other", "short.mp4");
	assert.equal(res.status, 400);
});

test("GET /preview returns a preview", async () => {
	const url = encodeURIComponent(`${fileServerUrl}/short.mp4`);
	await assertIsPreview(await app.request(`/preview?url=${url}`));
});

test("GET /preview rejects a failed download", async () => {
	const url = encodeURIComponent(`${fileServerUrl}/missing.mp4`);
	const res = await app.request(`/preview?url=${url}`);
	assert.equal(res.status, 400);
	assert.deepEqual(await res.json(), { message: "Could not download file" });
});

test("GET /preview rejects a missing url", async () => {
	const res = await app.request("/preview");
	assert.equal(res.status, 400);
});

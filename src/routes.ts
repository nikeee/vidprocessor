import * as fs from "node:fs/promises";
import * as path from "node:path";
import { createRoute, z } from "@hono/zod-openapi";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import mime from "mime-types";
import config from "./config.ts";
import type { ServerInstance } from "./index.ts";
import { buildPreview } from "./preview.ts";

const previewResponses = {
	200: {
		description: "The generated preview video",
		content: {
			"video/mp4": {
				schema: z.string().openapi({ format: "binary" }),
			},
		},
	},
	400: {
		description: "Invalid request",
		content: {
			"application/json": {
				schema: z.object({
					message: z.string(),
				}),
			},
		},
	},
};

export default function routes(server: ServerInstance) {
	server.get("/_health", (c) => c.json({ status: "ok" }));

	server.openapi(
		createRoute({
			method: "get",
			path: "/preview",
			request: {
				query: z.object({
					url: z.string(),
				}),
			},
			responses: previewResponses,
		}),
		async (c) => {
			const { url } = c.req.valid("query");

			const res = await fetch(url, {
				method: "GET",
				headers: {
					"User-Agent": config.fetchUserAgent,
				},
			});

			if (!res.ok || !res.body) {
				throw new HTTPException(400, { message: "Could not download file" });
			}

			const u = new URL(url);
			const filename = path.basename(u.pathname);

			const result = await processFile(filename, res.body);
			return c.body(result.data, 200, { "Content-Type": result.mimeType });
		},
	);

	server.openapi(
		createRoute({
			method: "post",
			path: "/preview",
			middleware: [bodyLimit({ maxSize: config.maxFileSize })] as const,
			request: {
				body: {
					content: {
						"multipart/form-data": {
							schema: z.object({
								video: z.file().openapi({ type: "string", format: "binary" }),
							}),
						},
					},
				},
			},
			responses: previewResponses,
		}),
		async (c) => {
			const { video } = c.req.valid("form");

			const result = await processFile(video.name, video.stream());
			return c.body(result.data, 200, { "Content-Type": result.mimeType });
		},
	);

	interface ConversionResult {
		data: Buffer<ArrayBuffer>;
		mimeType: string;
	}

	async function processFile(
		inputBaseName: string,
		input: ReadableStream<Uint8Array>,
	): Promise<ConversionResult> {
		const fileExtension = path.extname(inputBaseName).toLowerCase();
		if (fileExtension !== ".mp4" && fileExtension !== ".webm") {
			throw new HTTPException(400, { message: "Invalid file" });
		}

		let dir = null;
		try {
			dir = await fs.mkdtemp("conv-");

			const inFileName = `in${fileExtension}`;
			const tempInFile = path.join(dir, inFileName);

			await fs.writeFile(tempInFile, input);

			const outFileName = "out.mp4";
			const tempOutFile = path.join(dir, outFileName);

			await buildPreview(tempInFile, tempOutFile, {});

			const content = await fs.readFile(tempOutFile, {});
			const mimeType = mime.lookup(outFileName) || "application/octet-stream";

			return {
				data: content,
				mimeType,
			};
		} finally {
			if (dir) {
				await fs.rm(dir, { recursive: true });
			}
		}
	}
}

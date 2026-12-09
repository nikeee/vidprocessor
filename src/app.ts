import { swaggerUI } from "@hono/swagger-ui";
import { OpenAPIHono, z } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";

import routes from "./routes.ts";

export const app = new OpenAPIHono({
	defaultHook: (result, c) => {
		if (!result.success) {
			return c.json({ message: z.prettifyError(result.error) }, 400);
		}
	},
});

export type ServerInstance = typeof app;

if (process.env.NODE_ENV !== "test") {
	app.use(logger());
}

app.onError((err, c) => {
	if (err instanceof HTTPException) {
		return c.json({ message: err.message }, err.status);
	}
	console.error(err);
	return c.json({ message: "Internal Server Error" }, 500);
});

app.doc("/docs/json", {
	openapi: "3.0.3",
	info: {
		title: "vidprocessor API",
		version: "0.1.0",
	},
});

app.get("/docs", swaggerUI({ url: "/docs/json" }));

routes(app);

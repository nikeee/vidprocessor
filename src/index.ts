import { serve } from "@hono/node-server";

import { app } from "./app.ts";
import config from "./config.ts";

const server = serve({ fetch: app.fetch, port: config.port, hostname: config.host }, () =>
	console.info("vidprocessor started"),
);

function closeGracefully(signal: string) {
	console.info(`Received ${signal}. Closing gracefully...`);
	server.close((err) => {
		if (err) {
			console.error("Error while closing server gracefully.", err);
		} else {
			console.info("Server closed gracefully.");
		}
		process.kill(process.pid, signal);
	});
}

process.once("SIGINT", closeGracefully);
process.once("SIGTERM", closeGracefully);

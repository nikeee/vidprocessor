import { defineConfig } from "vite-plus";

export default defineConfig({
	lint: {
		options: {
			typeAware: true,
			typeCheck: true,
		},
		overrides: [
			{
				// test() from node:test returns a promise that is not meant to be awaited
				files: ["**/*.test.ts"],
				rules: {
					"typescript/no-floating-promises": "off",
				},
			},
		],
	},
	staged: {
		"*": "vp check --fix",
	},
});

import { varlockNextConfigPlugin } from "@varlock/nextjs-integration/plugin";

const withVarlock = varlockNextConfigPlugin();

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	typedRoutes: true,
	reactCompiler: true,
	async headers() {
		return [
			{
				source: "/:path*",
				headers: [
					{ key: "X-Content-Type-Options", value: "nosniff" },
					{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
					{ key: "X-Frame-Options", value: "DENY" },
					// Camera for guided capture, microphone for spoken consent and questions; nothing else.
					{
						key: "Permissions-Policy",
						value: "camera=(self), microphone=(self), geolocation=()",
					},
				],
			},
		];
	},
};

export default withVarlock(nextConfig);

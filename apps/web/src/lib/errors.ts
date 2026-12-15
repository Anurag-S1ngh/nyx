/** Code and speakable message from an oRPC error thrown by our pipeline. */
export function errorInfo(error: unknown): {
	code: string;
	message: string;
	retryAfter?: number;
} {
	const e = error as
		| { message?: string; data?: { code?: string; retryAfter?: number } }
		| undefined;
	return {
		code: e?.data?.code ?? "INTERNAL_ERROR",
		message:
			e?.data?.code && e.message
				? e.message
				: "Something went wrong on our side. Please try again in a moment.",
		retryAfter: e?.data?.retryAfter,
	};
}

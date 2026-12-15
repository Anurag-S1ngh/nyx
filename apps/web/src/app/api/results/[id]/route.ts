import { readResult } from "@nyx/api/tryon";

import { db, storageDir } from "../../../../services";

/** Serves a stored try-on result, byte-for-byte, so the embedded AI label survives. */
export async function GET(
	_req: Request,
	{ params }: { params: Promise<{ id: string }> },
) {
	const { id } = await params;
	const result = /^[0-9a-f-]{36}$/.test(id)
		? await readResult({ db, storageDir }, id)
		: null;
	if (!result) return new Response("Not found", { status: 404 });
	return new Response(result.bytes, {
		headers: {
			"content-type": result.type,
			"cache-control": "private, max-age=86400",
			"x-content-type-options": "nosniff",
		},
	});
}

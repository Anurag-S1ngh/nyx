import type { Context as ApiContext } from "@nyx/api/context";
import type { NextRequest } from "next/server";

import { ENV } from "./env.server";
import { clothsy, db, publicDir, storageDir } from "./services";

export async function createContext(_req: NextRequest): Promise<ApiContext> {
	return {
		db,
		clothsy,
		clothsyMode: ENV.CLOTHSY_MODE,
		creditFloor: ENV.CLOTHSY_CREDIT_FLOOR,
		storageDir,
		publicDir,
	};
}

export type Context = Awaited<ReturnType<typeof createContext>>;

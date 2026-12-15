import type { Clothsy, ClothsyMode } from "@nyx/clothsy";
import type { Database } from "@nyx/db";

import type { VisionConfig } from "./fit-report";

export type Context = {
	db: Database;
	clothsy: Clothsy;
	clothsyMode: ClothsyMode;
	/** Refuse new try-ons once the balance is at or below this. */
	creditFloor: number;
	/** Most new try-ons per consent. */
	perPersonLimit: number;
	/** Private folder for photos and results. */
	storageDir: string;
	/** Web app public/ folder, for locally hosted garment images. */
	publicDir: string;
	/** Vision model for fit reports. */
	vision: VisionConfig;
};

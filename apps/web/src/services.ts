import { createDb } from "@mira/db";

import { ENV } from "./env.server";

export const db = createDb(ENV);

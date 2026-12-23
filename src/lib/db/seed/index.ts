import type { DB } from "@/lib/db";
import { isDemoMode } from "@/lib/demo";
import { seed as core } from "./core";
import { seed as master } from "./master";
import { seed as crm } from "./crm";
import { seed as sales } from "./sales";
import { seed as service } from "./service";
import { seed as accounts } from "./accounts";

/** Runs inside one transaction (see seedIfEmpty). Order matters: later seeds look up earlier data by sku/phone/email. */
export async function runSeeds(db: DB): Promise<void> {
  await core(db);
  if (!isDemoMode()) return; // real deployment: settings + admin only, no sample catalogue/customers/transactions
  await master(db);
  await crm(db);
  await sales(db);
  await service(db);
  await accounts(db);
}

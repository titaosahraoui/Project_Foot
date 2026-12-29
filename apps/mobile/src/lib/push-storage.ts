import { phoneStorage } from "./phone-storage";
import { NEVER_OFFERED, type OfferRecord } from "./push";

/** The address this phone last registered with, so signing out can remove it. */
export const pushAddress = phoneStorage("fc_push_address");

const offerRecord = (userId: string) => phoneStorage(`fc_push_offer.${userId}`);

export async function readOfferRecord(userId: string): Promise<OfferRecord> {
  const saved = await offerRecord(userId).read();
  return saved ? (JSON.parse(saved) as OfferRecord) : NEVER_OFFERED;
}

export function saveOfferRecord(userId: string, record: OfferRecord): Promise<void> {
  return offerRecord(userId).save(JSON.stringify(record));
}

import type { DecodedIdToken } from "firebase-admin/auth";
import type { IncomingMessage } from "node:http";

export type AuthenticatedRequest = IncomingMessage & {
  user?: DecodedIdToken;
  integration?: { tokenId: string; roomId: string };
};

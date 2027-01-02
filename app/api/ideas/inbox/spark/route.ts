import { CardError } from "@/lib/cards";
import { ModelError } from "@/lib/openrouter";
import { ownerOnly } from "@/lib/private-api";
import { dailyRound } from "@/lib/sparks";

// It may check every source and then think for a while.
export const maxDuration = 240;

export function POST(request: Request) {
  return ownerOnly(request, () =>
    dailyRound().catch((error) => {
      throw error instanceof ModelError ? new CardError(error.message, 502) : error;
    }),
  );
}

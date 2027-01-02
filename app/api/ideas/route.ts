import { addCard, listCards } from "@/lib/cards";
import { ownerOnly } from "@/lib/private-api";

export function GET(request: Request) {
  return ownerOnly(request, async () => ({ cards: await listCards() }));
}

export function POST(request: Request) {
  return ownerOnly(request, async () => ({ id: await addCard(await request.json()) }));
}

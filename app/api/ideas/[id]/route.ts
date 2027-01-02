import { CardError, changeCard, removeCard } from "@/lib/cards";
import { ownerOnly } from "@/lib/private-api";

type Context = { params: Promise<{ id: string }> };

async function cardId({ params }: Context) {
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) throw new CardError("That card is gone.", 404);
  return Number(id);
}

export function PATCH(request: Request, context: Context) {
  return ownerOnly(request, async () => changeCard(await cardId(context), await request.json()));
}

export function DELETE(request: Request, context: Context) {
  return ownerOnly(request, async () => removeCard(await cardId(context)));
}

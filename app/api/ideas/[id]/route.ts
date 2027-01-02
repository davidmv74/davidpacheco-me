import { changeCard, removeCard } from "@/lib/cards";
import { ownerOnly, pathId } from "@/lib/private-api";

type Context = { params: Promise<{ id: string }> };

const cardId = async ({ params }: Context) => pathId((await params).id);

export function PATCH(request: Request, context: Context) {
  return ownerOnly(request, async () => changeCard(await cardId(context), await request.json()));
}

export function DELETE(request: Request, context: Context) {
  return ownerOnly(request, async () => removeCard(await cardId(context)));
}

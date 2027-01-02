import { CardError } from "@/lib/cards";
import { answerFind } from "@/lib/finds";
import { ownerOnly } from "@/lib/private-api";

export function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return ownerOnly(request, async () => {
    const { id } = await params;
    if (!/^\d{1,9}$/.test(id)) throw new CardError("That one is gone.", 404);
    return answerFind(Number(id), await request.json());
  });
}

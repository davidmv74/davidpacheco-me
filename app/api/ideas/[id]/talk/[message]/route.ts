import { ownerOnly, pathId } from "@/lib/private-api";
import { saveVersion, startIdea } from "@/lib/talk";

type Context = { params: Promise<{ id: string; message: string }> };

export function POST(request: Request, { params }: Context) {
  return ownerOnly(request, async () => {
    const { id, message } = await params;
    return startIdea(pathId(id), pathId(message));
  });
}

export function PATCH(request: Request, { params }: Context) {
  return ownerOnly(request, async () => {
    const { id, message } = await params;
    return saveVersion(pathId(id), pathId(message), await request.json());
  });
}

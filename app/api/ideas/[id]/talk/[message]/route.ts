import { ownerOnly, pathId } from "@/lib/private-api";
import { saveVersion } from "@/lib/talk";

export function PATCH(request: Request, { params }: { params: Promise<{ id: string; message: string }> }) {
  return ownerOnly(request, async () => {
    const { id, message } = await params;
    return saveVersion(pathId(id), pathId(message), await request.json());
  });
}

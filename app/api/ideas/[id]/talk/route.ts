import { ownerOnly, pathId } from "@/lib/private-api";
import { readTalk, say } from "@/lib/talk";

// It may look things up and then think for a while before it answers.
export const maxDuration = 150;

type Context = { params: Promise<{ id: string }> };

export function GET(request: Request, { params }: Context) {
  return ownerOnly(request, async () => readTalk(pathId((await params).id)));
}

export function POST(request: Request, { params }: Context) {
  return ownerOnly(request, async () => say(pathId((await params).id), await request.json()));
}

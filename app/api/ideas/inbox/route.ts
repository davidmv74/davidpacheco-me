import { changeTopics, checkNow, readInbox } from "@/lib/finds";
import { ownerOnly } from "@/lib/private-api";

// Checking every source takes a while.
export const maxDuration = 120;

export function GET(request: Request) {
  return ownerOnly(request, readInbox);
}

export function PUT(request: Request) {
  return ownerOnly(request, async () => changeTopics(await request.json()));
}

export function POST(request: Request) {
  return ownerOnly(request, checkNow);
}

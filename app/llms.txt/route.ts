import { agentText } from "@/content/profile";

export function GET() {
  return new Response(agentText(), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

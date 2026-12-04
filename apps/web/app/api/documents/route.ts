import { listDocuments } from "@/lib/documents";
import { parseListFilters } from "@/lib/validation";

export async function GET(request: Request) {
  const filters = parseListFilters(new URL(request.url).searchParams);
  return Response.json(await listDocuments(filters));
}

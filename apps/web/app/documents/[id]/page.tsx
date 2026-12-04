import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocumentDetail } from "@/components/document-detail";
import { getDocument } from "@/lib/documents";
import { uuidSchema } from "@/lib/validation";

async function Detail({ params }: { params: PageProps<"/documents/[id]">["params"] }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const doc = await getDocument(id);
  if (!doc) notFound();
  return <DocumentDetail initial={doc} />;
}

export default function DocumentPage(props: PageProps<"/documents/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-8 w-80 animate-pulse rounded bg-stone-200" />
          <div className="h-96 animate-pulse rounded-xl bg-white" />
        </div>
      }
    >
      <Detail params={props.params} />
    </Suspense>
  );
}

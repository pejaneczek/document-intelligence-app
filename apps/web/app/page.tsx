import { Suspense } from "react";
import { DocumentsTable } from "@/components/documents-table";
import { UploadDropzone } from "@/components/upload-dropzone";
import { listDocuments } from "@/lib/documents";
import { parseListFilters } from "@/lib/validation";

const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 15);

async function Documents({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const filters = parseListFilters(await searchParams);
  const initial = await listDocuments(filters);
  return <DocumentsTable initial={initial} filters={filters} />;
}

function TableSkeleton() {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="h-9 w-full animate-pulse rounded-lg bg-stone-100" />
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="mt-3 h-10 animate-pulse rounded bg-stone-50" />
      ))}
    </div>
  );
}

export default function DashboardPage(props: PageProps<"/">) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Documents</h1>
        <p className="mt-1 text-sm text-stone-500">
          Upload contracts, invoices and CVs. Each PDF is classified and its people, organizations, dates and amounts are extracted.
        </p>
      </div>
      <UploadDropzone maxUploadMb={MAX_UPLOAD_MB} />
      <Suspense fallback={<TableSkeleton />}>
        <Documents searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

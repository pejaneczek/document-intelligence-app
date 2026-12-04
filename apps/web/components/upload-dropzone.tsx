"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { useDropzone, type FileRejection } from "react-dropzone";

type Item = { key: string; name: string; progress: number; state: "uploading" | "queued" | "done" | "error"; error?: string };

async function postJson(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.detail || `Request failed (${res.status})`);
  return data;
}

function uploadToS3(url: string, fields: Record<string, string>, file: File, onProgress: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const form = new FormData();
    Object.entries(fields).forEach(([k, v]) => form.append(k, v));
    form.append("file", file); // must be the last field
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Storage rejected the upload (${xhr.status})`));
    xhr.onerror = () => reject(new Error("Network error while uploading"));
    xhr.send(form);
  });
}

export function UploadDropzone({ maxUploadMb }: { maxUploadMb: number }) {
  const queryClient = useQueryClient();
  const [items, setItems] = useState<Item[]>([]);
  const update = (key: string, patch: Partial<Item>) =>
    setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const uploadOne = useCallback(
    async (file: File, key: string) => {
      let id: string | undefined;
      try {
        const created = await postJson("/api/uploads", { filename: file.name, size: file.size, contentType: "application/pdf" });
        id = created.id;
        await uploadToS3(created.upload.url, created.upload.fields, file, (p) => update(key, { progress: p }));
        update(key, { progress: 1, state: "queued" });
        await postJson(`/api/documents/${id}/process`);
        update(key, { state: "done" });
      } catch (e) {
        update(key, { state: "error", error: (e as Error).message });
        // Remove the row if the file never reached storage; otherwise keep it (it shows as failed)
        if (id) {
          const status = await fetch(`/api/documents/${id}`).then((r) => r.json()).catch(() => null);
          if (status?.status === "uploaded") await fetch(`/api/documents/${id}`, { method: "DELETE" });
        }
      } finally {
        queryClient.invalidateQueries({ queryKey: ["documents"] });
      }
    },
    [queryClient],
  );

  const onDrop = useCallback(
    (accepted: File[], rejected: FileRejection[]) => {
      const now = Date.now();
      const fresh: Item[] = [
        ...accepted.map((f, i) => ({ key: `${now}-${i}`, name: f.name, progress: 0, state: "uploading" as const })),
        ...rejected.map((r, i) => ({
          key: `${now}-r${i}`,
          name: r.file.name,
          progress: 0,
          state: "error" as const,
          error: r.errors[0]?.code === "file-too-large" ? `Larger than ${maxUploadMb} MB` : "Only PDF files are accepted",
        })),
      ];
      setItems((xs) => [...fresh, ...xs].slice(0, 20));
      // Small concurrency limit keeps the NLP service from being flooded
      const queue = accepted.map((f, i) => [f, `${now}-${i}`] as const);
      const worker = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) await uploadOne(next[0], next[1]);
      };
      void Promise.all([worker(), worker(), worker()]);
    },
    [uploadOne, maxUploadMb],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "application/pdf": [".pdf"] },
    maxSize: maxUploadMb * 1024 * 1024,
    multiple: true,
  });

  return (
    <section aria-label="Upload documents">
      <div
        {...getRootProps()}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
          isDragActive ? "border-indigo-500 bg-indigo-50" : "border-stone-300 bg-white hover:border-stone-400 hover:bg-stone-50"
        }`}
      >
        <input {...getInputProps()} data-testid="file-input" />
        <svg aria-hidden className="mb-1 size-7 text-stone-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 16.5V3.75m0 0L7.5 8.25M12 3.75l4.5 4.5M3.75 15v3.75A1.5 1.5 0 0 0 5.25 20.25h13.5a1.5 1.5 0 0 0 1.5-1.5V15" />
        </svg>
        <p className="text-sm font-medium text-stone-800">
          {isDragActive ? "Drop the PDFs here" : "Drop PDFs here, or click to choose files"}
        </p>
        <p className="text-xs text-stone-500">Invoices, contracts, CVs · up to {maxUploadMb} MB each</p>
      </div>

      {items.length > 0 && (
        <ul className="mt-3 divide-y divide-stone-100 rounded-lg border border-stone-200 bg-white text-sm">
          {items.map((it) => (
            <li key={it.key} className="flex items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-stone-800">{it.name}</span>
              {it.state === "uploading" && (
                <span className="flex w-40 items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-stone-100">
                    <span className="block h-full bg-indigo-500 transition-all" style={{ width: `${Math.round(it.progress * 100)}%` }} />
                  </span>
                  <span className="w-9 text-right text-xs tabular-nums text-stone-500">{Math.round(it.progress * 100)}%</span>
                </span>
              )}
              {it.state === "queued" && <span className="text-xs text-stone-500">Starting analysis…</span>}
              {it.state === "done" && <span className="text-xs text-emerald-700">Uploaded · analysing</span>}
              {it.state === "error" && <span className="text-xs text-red-700">{it.error}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

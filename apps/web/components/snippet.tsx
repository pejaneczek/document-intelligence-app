import { splitSnippet } from "@/lib/highlight";

export function Snippet({ value }: { value: string }) {
  return (
    <p className="mt-1 line-clamp-2 text-xs text-stone-500">
      {splitSnippet(value).map((p, i) =>
        p.match ? (
          <mark key={i} className="rounded-sm bg-yellow-200 px-0.5 text-stone-900">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  );
}

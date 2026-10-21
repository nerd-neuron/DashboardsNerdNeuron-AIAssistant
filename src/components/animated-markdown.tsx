"use client";

import { cn } from "@momentumworld/ui-react";
import { useMemo, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { staggerGap } from "../words";

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

/** Elements whose whitespace is the content: their words are not split (a code block would lose its layout). */
const LITERAL = new Set(["pre", "code"]);

/**
 * A rehype plugin that wraps every word of the prose in `<span class="ada-w">`. The span's position in the tree
 * is its identity, so a word that is already on screen keeps its element across renders and never animates
 * again; only the words past `seen` are new, and each gets a delay fixed when it first appeared. Cards and
 * blocks are not Markdown at all, so they are never touched.
 */
function wordWrapper(state: { seen: number; delays: number[] }) {
  return () => (tree: HastNode) => {
    let index = 0;
    const fresh: number[] = [];
    const walk = (node: HastNode) => {
      if (!node.children) return;
      const out: HastNode[] = [];
      for (const child of node.children) {
        if (child.type === "text" && child.value && !LITERAL.has(node.tagName ?? "")) {
          for (const part of child.value.split(/(\s+)/)) {
            if (!part) continue;
            if (/^\s+$/.test(part)) {
              out.push({ type: "text", value: part });
              continue;
            }
            const mine = index++;
            if (mine >= state.seen && state.delays[mine] === undefined) fresh.push(mine);
            out.push({
              type: "element",
              tagName: "span",
              properties: { className: ["ada-w"], "data-w": String(mine) },
              children: [{ type: "text", value: part }],
            });
          }
        } else {
          if (child.type === "element") walk(child);
          out.push(child);
        }
      }
      node.children = out;
    };
    walk(tree);
    const gap = staggerGap(fresh.length);
    fresh.forEach((word, order) => {
      state.delays[word] = order * gap;
    });
    for (const span of collect(tree)) {
      const word = Number(span.properties?.["data-w"]);
      const delay = state.delays[word];
      if (delay) span.properties = { ...span.properties, style: `--ada-d:${Math.round(delay)}ms` };
    }
    state.seen = Math.max(state.seen, index);
  };
}

function collect(node: HastNode, found: HastNode[] = []): HastNode[] {
  if (node.type === "element" && node.tagName === "span" && node.properties?.["data-w"] !== undefined) found.push(node);
  node.children?.forEach((child) => collect(child, found));
  return found;
}

// The kit's own Markdown look (ui-react `Markdown`), copied class for class: the streamed bubble and the settled
// message that replaces it must be the same shapes, or the swap is a visible tick.
const components = {
  a: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"a">) => (
    <a className="font-medium text-primary underline underline-offset-2 hover:opacity-80" rel="noreferrer noopener" target="_blank" {...p} />
  ),
  blockquote: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"blockquote">) => (
    <blockquote className="border-border border-l-2 pl-3 text-muted-foreground italic" {...p} />
  ),
  code: ({ node: _n, className, ...p }: { node?: unknown } & React.ComponentProps<"code">) => (
    <code
      className={cn("rounded bg-muted font-mono text-[0.85em]", /language-/.test(className ?? "") ? "block overflow-x-auto p-3" : "px-1 py-0.5", className)}
      {...p}
    />
  ),
  h1: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"h1">) => <h1 className="font-semibold text-base" {...p} />,
  h2: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"h2">) => <h2 className="font-semibold text-base" {...p} />,
  h3: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"h3">) => <h3 className="font-semibold text-sm" {...p} />,
  hr: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"hr">) => <hr className="border-border" {...p} />,
  li: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"li">) => <li className="my-0.5" {...p} />,
  ol: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"ol">) => <ol className="list-decimal space-y-1 pl-5" {...p} />,
  pre: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"pre">) => (
    <pre className="overflow-x-auto rounded-lg bg-muted p-0 text-[0.85em]" {...p} />
  ),
  table: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"table">) => (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-left text-sm" {...p} />
    </div>
  ),
  td: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"td">) => (
    <td className="border-border border-t px-3 py-1.5 align-top" {...p} />
  ),
  th: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"th">) => (
    <th className="bg-muted px-3 py-1.5 font-medium text-muted-foreground" {...p} />
  ),
  ul: ({ node: _n, ...p }: { node?: unknown } & React.ComponentProps<"ul">) => <ul className="list-disc space-y-1 pl-5" {...p} />,
};

/**
 * Ada's answer while it streams: Markdown, drawn like the kit's, with each new word easing in (opacity and blur,
 * ~200 ms, staggered so a long answer still ends inside ~2 s). Words already shown keep their elements.
 */
export function AnimatedMarkdown({ children }: { children: string }) {
  const state = useRef({ seen: 0, delays: [] as number[] });
  const plugins = useMemo(() => [wordWrapper(state.current)], []);
  return (
    <div className="space-y-2 break-words text-foreground text-sm leading-relaxed" data-slot="markdown">
      <ReactMarkdown components={components} rehypePlugins={plugins} remarkPlugins={[remarkGfm]} skipHtml>
        {children}
      </ReactMarkdown>
    </div>
  );
}

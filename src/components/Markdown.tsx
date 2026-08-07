import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Memoised markdown renderer — re-parses only when the text actually changes. */
const Markdown = memo(({ children }: { children: string }) => (
  <ReactMarkdown remarkPlugins={[remarkGfm]}>{children || "\u200B"}</ReactMarkdown>
));

Markdown.displayName = "Markdown";

export default Markdown;

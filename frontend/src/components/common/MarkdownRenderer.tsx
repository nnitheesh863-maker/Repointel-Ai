import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-3 overflow-hidden rounded-md border border-subtle bg-canvas">
      <div className="flex items-center justify-between border-b border-subtle bg-elevated px-3 py-1.5 text-xs text-secondary">
        <span className="font-mono">{language || 'text'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-secondary hover:bg-surface hover:text-primary"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-signal" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-primary">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInlineFormatting(line: string) {
  const parts = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded border border-subtle bg-elevated px-1.5 py-0.5 font-mono text-xs text-accent"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-primary">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const segments = content.split(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g);
  const elements: JSX.Element[] = [];

  for (let i = 0; i < segments.length; i += 3) {
    const prose = segments[i] ?? '';
    const lang = segments[i + 1];
    const code = segments[i + 2];

    if (prose.trim()) {
      const lines = prose.split(/\r?\n/);
      elements.push(
        <div key={`p-${i}`} className="space-y-1.5 text-sm leading-relaxed text-secondary">
          {lines.map((line, lIdx) => {
            if (line.startsWith('### ')) {
              return (
                <h4 key={lIdx} className="pt-2 text-sm font-semibold text-primary">
                  {renderInlineFormatting(line.slice(4))}
                </h4>
              );
            }
            if (line.startsWith('## ')) {
              return (
                <h3 key={lIdx} className="pt-2 text-base font-semibold text-primary">
                  {renderInlineFormatting(line.slice(3))}
                </h3>
              );
            }
            if (line.startsWith('- ') || line.startsWith('  - ')) {
              const indent = line.startsWith('  - ') ? 'ml-4' : '';
              return (
                <div key={lIdx} className={`flex gap-2 ${indent}`}>
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  <div className="min-w-0 flex-1">
                    {renderInlineFormatting(line.replace(/^\s*-\s*/, ''))}
                  </div>
                </div>
              );
            }
            if (line.startsWith('> ')) {
              return (
                <div
                  key={lIdx}
                  className="rounded-md border-l-2 border-warn bg-warn/10 px-3 py-2 text-xs text-primary"
                >
                  {renderInlineFormatting(line.slice(2))}
                </div>
              );
            }
            if (!line.trim()) {
              return <div key={lIdx} className="h-1" />;
            }
            return <p key={lIdx}>{renderInlineFormatting(line)}</p>;
          })}
        </div>,
      );
    }

    if (code !== undefined) {
      elements.push(<CodeBlock key={`c-${i}`} language={lang ?? 'text'} code={code.trimEnd()} />);
    }
  }

  return <div className="max-w-[78ch] space-y-2">{elements}</div>;
}

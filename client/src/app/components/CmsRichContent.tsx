"use client";

import React from "react";
import { Card } from "./ui/card";

interface CmsRichContentProps {
  content: string;
}

function sanitizeHtml(rawHtml: string): string {
  return rawHtml
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

function renderInlineFormatting(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

/**
 * Renders CMS page body content cleanly in both Light and Dark mode.
 * Supports structured Markdown-like sections (`## Heading`, `### Subheading`,
 * `- Bullet`, `**bold**`, paragraphs) as well as sanitized HTML.
 */
export function CmsRichContent({ content }: CmsRichContentProps) {
  const trimmed = (content || "").trim();
  if (!trimmed) return null;

  // If the admin pasted HTML markup, render sanitized HTML inside a clean card
  const looksLikeHtml = /<\/?(h[1-6]|p|ul|ol|li|div|section|article|table|br)\b/i.test(trimmed);
  if (looksLikeHtml) {
    return (
      <Card className="p-6 sm:p-8">
        <div
          className="prose prose-slate dark:prose-invert max-w-none text-muted-foreground leading-relaxed [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-foreground [&_h1]:mb-4 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-foreground [&_h2]:mt-6 [&_h2]:mb-3 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-foreground [&_h3]:mt-4 [&_h3]:mb-2 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_ul]:mb-4 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1.5 [&_ol]:mb-4 [&_strong]:text-foreground"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(trimmed) }}
        />
      </Card>
    );
  }

  // Parse Markdown-like sections split by `## Heading` into clean cards
  type Block =
    | { type: "subheading"; text: string }
    | { type: "paragraph"; text: string }
    | { type: "list"; items: string[] };

  interface Section {
    heading?: string;
    blocks: Block[];
  }

  const lines = trimmed.split(/\r?\n/);
  const sections: Section[] = [];
  let currentSection: Section = { blocks: [] };
  let currentList: string[] | null = null;

  const flushList = () => {
    if (currentList && currentList.length > 0) {
      currentSection.blocks.push({ type: "list", items: currentList });
    }
    currentList = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (line.startsWith("## ")) {
      flushList();
      if (currentSection.heading || currentSection.blocks.length > 0) {
        sections.push(currentSection);
      }
      currentSection = { heading: line.slice(3).trim(), blocks: [] };
    } else if (line.startsWith("### ")) {
      flushList();
      currentSection.blocks.push({ type: "subheading", text: line.slice(4).trim() });
    } else if (/^[-*•]\s+/.test(line)) {
      const itemText = line.replace(/^[-*•]\s+/, "").trim();
      if (!currentList) currentList = [];
      currentList.push(itemText);
    } else {
      flushList();
      currentSection.blocks.push({ type: "paragraph", text: line });
    }
  }
  flushList();
  if (currentSection.heading || currentSection.blocks.length > 0) {
    sections.push(currentSection);
  }

  return (
    <div className="space-y-6">
      {sections.map((section, sIdx) => (
        <Card key={sIdx} className="p-6 sm:p-8">
          {section.heading && (
            <h2 className="text-xl sm:text-2xl font-bold text-foreground mb-4 flex items-center gap-2.5">
              <span className="w-1.5 h-6 rounded-full bg-[var(--primary-color)] shrink-0" />
              <span>{section.heading}</span>
            </h2>
          )}
          <div className="space-y-3.5">
            {section.blocks.map((block, bIdx) => {
              if (block.type === "subheading") {
                return (
                  <h3 key={bIdx} className="text-base font-bold text-foreground pt-2">
                    {renderInlineFormatting(block.text)}
                  </h3>
                );
              }
              if (block.type === "list") {
                return (
                  <ul key={bIdx} className="space-y-2.5 pl-1">
                    {block.items.map((item, iIdx) => (
                      <li
                        key={iIdx}
                        className="flex items-start gap-2.5 text-sm sm:text-base text-muted-foreground leading-relaxed"
                      >
                        <span className="text-[var(--primary-color)] font-bold mt-0.5 shrink-0">•</span>
                        <span>{renderInlineFormatting(item)}</span>
                      </li>
                    ))}
                  </ul>
                );
              }
              return (
                <p key={bIdx} className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                  {renderInlineFormatting(block.text)}
                </p>
              );
            })}
          </div>
        </Card>
      ))}
    </div>
  );
}

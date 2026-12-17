import React from "react";

/**
 * Renders comment text with lightweight inline formatting into React nodes.
 * Supported markers (the toolbar inserts these):
 *   **bold**, *italic*, __underline__, and @Mentions.
 *
 * This intentionally returns React elements (never dangerouslySetInnerHTML),
 * so all user text is escaped by React and there is no XSS surface.
 */

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Decode common entities in plain-text comments (e.g. contenteditable `&nbsp;` saved without tags). */
export function decodeHtmlEntities(text: string): string {
  if (!text) return "";
  if (typeof document !== "undefined") {
    const el = document.createElement("textarea");
    el.innerHTML = text;
    return el.value;
  }
  return text
    .replace(/&nbsp;/gi, "\u00A0")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/** Normalize contenteditable HTML before save or sanitize (entities → real characters). */
export function normalizeEditorHtml(html: string): string {
  return html.replace(/&amp;nbsp;/gi, "\u00A0").replace(/&nbsp;/gi, "\u00A0");
}

/** True when the stored content is rich HTML (produced by the WYSIWYG editor). */
export function looksLikeHtml(content: string): boolean {
  return /<(b|strong|i|em|u|br|span|div|p)\b[^>]*>/i.test(content);
}

export function prepareCommentForDisplay(content: string): string {
  if (!content) return "";
  if (looksLikeHtml(content)) return content;
  return decodeHtmlEntities(content);
}

/**
 * Whitelist-sanitises editor HTML before it is rendered. We rebuild the markup
 * from a parsed DOM, keeping only safe inline tags and the mention span styling,
 * and escaping all text — so there is no XSS surface even via dangerouslySetInnerHTML.
 */
const ALLOWED_TAGS = new Set(["B", "STRONG", "I", "EM", "U", "BR", "SPAN", "DIV", "P"]);

export function sanitizeCommentHtml(html: string): string {
  const htmlIn = normalizeEditorHtml(html);
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return escapeHtml(decodeHtmlEntities(htmlIn));
  }
  const doc = new DOMParser().parseFromString(htmlIn, "text/html");

  const walk = (node: Node): string => {
    let out = "";
    node.childNodes.forEach((child) => {
      if (child.nodeType === 3) {
        out += escapeHtml(child.textContent || "");
        return;
      }
      if (child.nodeType !== 1) return;
      const el = child as HTMLElement;
      const tag = el.tagName;
      if (tag === "BR") {
        out += "<br>";
        return;
      }
      const inner = walk(el);
      if (tag === "SPAN" && el.classList.contains("mention")) {
        out += `<span style="color:#A00000;font-weight:600">${inner}</span>`;
      } else if (tag === "DIV" || tag === "P") {
        const blockInner = inner.replace(/^(<br>)+|(<br>)+$/g, "").trim();
        if (!blockInner) return;
        if (out.length > 0) out += "<br>";
        out += blockInner;
      } else if (ALLOWED_TAGS.has(tag)) {
        const t = tag.toLowerCase();
        out += `<${t}>${inner}</${t}>`;
      } else {
        out += inner;
      }
    });
    return out;
  };

  return walk(doc.body).replace(/^(<br>)+/g, "").replace(/(<br>)+$/g, "");
}

export function renderRichText(text: string, mentionNames: string[] = []): React.ReactNode[] {
  if (!text) return [];

  // Longest names first so "Ali Parvaiz" wins over "Ali".
  const names = [...new Set(mentionNames.filter(Boolean))]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp);
  const mentionKnown = names.length ? `@(?:${names.join("|")})` : "";

  const tokenSources = [
    "\\*\\*[\\s\\S]+?\\*\\*", // bold
    "__[\\s\\S]+?__", // underline
    "\\*[\\s\\S]+?\\*", // italic
    mentionKnown, // known full-name mentions
    "@[A-Za-z][\\w.'-]*", // fallback single-token mention
  ].filter(Boolean);

  const re = new RegExp(`(${tokenSources.join("|")})`, "g");

  const out: React.ReactNode[] = [];
  let last = 0;
  let key = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**") && tok.endsWith("**")) {
      out.push(<strong key={key++}>{tok.slice(2, -2)}</strong>);
    } else if (tok.startsWith("__") && tok.endsWith("__")) {
      out.push(<u key={key++}>{tok.slice(2, -2)}</u>);
    } else if (tok.startsWith("*") && tok.endsWith("*")) {
      out.push(<em key={key++}>{tok.slice(1, -1)}</em>);
    } else if (tok.startsWith("@")) {
      out.push(
        <span key={key++} style={{ color: "#A00000", fontWeight: 600 }}>
          {tok}
        </span>
      );
    } else {
      out.push(tok);
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

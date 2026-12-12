// Мини-разметка для текстов уроков.
// ## Заголовок, ### Подзаголовок, - пункт, 1. пункт, > выделенный блок,
// **жирный**, *курсив*, [текст](ссылка). Пустая строка — новый абзац.

function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function inline(s) {
  let out = esc(s);
  out = out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<em>$2</em>");
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  return out;
}

export function mdToHtml(src) {
  if (!src) return "";
  const lines = src.replace(/\r/g, "").split("\n");
  const out = [];
  let list = null; // 'ul' | 'ol'
  let para = [];
  let quote = [];
  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  const flushQuote = () => {
    if (quote.length) out.push(`<div class="callout">${quote.map((q) => `<p>${inline(q)}</p>`).join("")}</div>`);
    quote = [];
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const t = line.trim();
    if (!t) {
      flushPara();
      flushList();
      flushQuote();
      continue;
    }
    let m;
    if (t.startsWith("> ") || t === ">") {
      flushPara();
      flushList();
      quote.push(t.replace(/^>\s?/, ""));
      continue;
    }
    flushQuote();
    if ((m = t.match(/^(#{2,4})\s+(.*)$/))) {
      flushPara();
      flushList();
      const lvl = m[1].length + 1;
      out.push(`<h${lvl}>${inline(m[2])}</h${lvl}>`);
    } else if ((m = t.match(/^[-•–]\s+(.*)$/))) {
      flushPara();
      if (list !== "ul") {
        flushList();
        out.push("<ul>");
        list = "ul";
      }
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = t.match(/^\d+[.)]\s+(.*)$/))) {
      flushPara();
      if (list !== "ol") {
        flushList();
        out.push("<ol>");
        list = "ol";
      }
      out.push(`<li>${inline(m[1])}</li>`);
    } else {
      flushList();
      para.push(t);
    }
  }
  flushPara();
  flushList();
  flushQuote();
  return out.join("\n");
}

export function Md({ text, className = "prose" }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: mdToHtml(text) }} />;
}

export function videoEmbed(url) {
  if (!url) return null;
  let m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([\w-]{11})/);
  if (m) return { type: "iframe", src: `https://www.youtube.com/embed/${m[1]}` };
  m = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  if (m) return { type: "iframe", src: `https://drive.google.com/file/d/${m[1]}/preview` };
  m = url.match(/vimeo\.com\/(\d+)/);
  if (m) return { type: "iframe", src: `https://player.vimeo.com/video/${m[1]}` };
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return { type: "video", src: url };
  return { type: "link", src: url };
}

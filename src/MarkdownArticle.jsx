import { createElement } from "react";

function slug(text) {
  return text.toLowerCase().replace(/^\d+\.\s*/, "").replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-");
}

function inline(text) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, index) => {
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    return part;
  });
}

function tableCells(line) {
  return line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
}

export function headings(markdown) {
  return markdown.split("\n").filter((line) => /^## (?!Introduction$)/.test(line)).map((line) => {
    const title = line.slice(3);
    return { title, id: slug(title) };
  });
}

export default function MarkdownArticle({ markdown }) {
  const lines = markdown.trim().split("\n");
  const nodes = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) { i++; continue; }

    if (line.startsWith("```")) {
      const language = line.slice(3);
      const code = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) code.push(lines[i++]);
      nodes.push(<div className="blog-code" key={i}><span>{language === "mermaid" ? "Flow diagram source" : language}</span><pre><code>{code.join("\n")}</code></pre></div>);
      i++;
      continue;
    }

    if (/^#{1,3} /.test(line)) {
      const level = line.match(/^#+/)[0].length;
      const title = line.slice(level + 1);
      nodes.push(createElement(`h${level}`, { key: i, id: slug(title) }, title));
      i++;
      continue;
    }

    if (line === "---") { nodes.push(<hr key={i} />); i++; continue; }

    if (line.startsWith("|") && lines[i + 1]?.trim().match(/^\|[\s|:-]+\|$/)) {
      const header = tableCells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(tableCells(lines[i++]));
      nodes.push(<div className="blog-table-wrap" key={i}><table><thead><tr>{header.map((cell, j) => <th key={j} scope="col">{inline(cell)}</th>)}</tr></thead><tbody>{rows.map((row, j) => <tr key={j}>{row.map((cell, k) => <td key={k}>{inline(cell)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }

    if (/^(-|\d+\.) /.test(line)) {
      const ordered = /^\d+\. /.test(line);
      const items = [];
      while (i < lines.length && (ordered ? /^\d+\. / : /^- /).test(lines[i].trim())) items.push(lines[i++].trim().replace(ordered ? /^\d+\. / : /^- /, ""));
      nodes.push(createElement(ordered ? "ol" : "ul", { key: i }, items.map((item, j) => <li key={j}>{inline(item)}</li>)));
      continue;
    }

    if (line.startsWith("> ")) { nodes.push(<blockquote key={i}>{inline(line.slice(2))}</blockquote>); i++; continue; }

    const paragraph = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !/^(#{1,3} |```|---$|\||> |- |\d+\. )/.test(lines[i].trim())) paragraph.push(lines[i++].trim());
    nodes.push(<p key={i}>{inline(paragraph.join(" "))}</p>);
  }

  return <div className="blog-prose">{nodes}</div>;
}

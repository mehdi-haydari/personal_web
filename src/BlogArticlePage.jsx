import SiteHeader from "./SiteHeader.jsx";
import MarkdownArticle, { headings } from "./MarkdownArticle.jsx";
import markdown from "./blog/beyond-the-prototype.md?raw";

export default function BlogArticlePage() {
  return <>
    <SiteHeader homePage="../../" />
    <main id="main" className="shell blog-page blog-article-page">
      <a className="case-back" href="../">← All blog posts</a>
      <div className="blog-article-layout">
        <article><div className="blog-card-meta">Applied AI · Architecture · Retrospective</div><img className="blog-cover" src="../../assets/anuxti-architecture-cover.webp" width="1672" height="941" alt="A sound wave branches through modular signal paths and recombines into a refined wave" /><MarkdownArticle markdown={markdown} /><div className="blog-article-end"><a className="project-link" href="../../projects/real-estate-voice-assistant/">Explore the Anuxti case study <span aria-hidden="true">↗</span></a></div></article>
        <aside className="blog-toc"><div className="eyebrow">In this article</div><nav aria-label="Article contents">{headings(markdown).map(({ title, id }) => <a key={id} href={`#${id}`}>{title}</a>)}</nav></aside>
      </div>
      <footer className="blog-footer"><span>© 2026 Mehdi Heydari</span><a className="footer-mark" href="../">All blog posts ↗</a></footer>
    </main>
  </>;
}

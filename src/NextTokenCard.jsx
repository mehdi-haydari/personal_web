export const title = "From Prompt to First Token";
export const category = "LLM fundamentals · An interactive walkthrough";

export default function NextTokenCard({ base = "", heading: Heading = "h2" }) {
  const url = base + "blog/how-an-llm-chooses-the-next-token/";
  return (
    <div className="blog-card">
      <a href={url} aria-label={title}>
        <img className="blog-card-image" src={base + "assets/token-draw.svg"} width="960" height="420" loading="lazy" alt="" />
      </a>
      <div className="blog-card-body">
        <div className="blog-card-meta">{category}</div>
        <Heading><a className="text-link" href={url}>{title} ↗</a></Heading>
        <p>I followed one question from tokenization to sampling. Inspect the embeddings, read the attention matrix and draw the next token yourself.</p>
        <a className="project-link" href={url}>Read the article <span aria-hidden="true">↗</span></a>
      </div>
    </div>
  );
}

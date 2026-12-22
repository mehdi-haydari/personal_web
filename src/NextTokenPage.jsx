import { useState } from "react";
import SiteHeader from "./SiteHeader.jsx";
import { title, category } from "./NextTokenCard.jsx";
import TokenSampler, { defaults } from "./blog/TokenSampler.jsx";
import { sample, question, prompt, tokenize, rows, visible, vocabSize, final, ranked } from "./blog/tiny-transformer.js";

const chapters = [
  ["tokenization", "How text becomes IDs"],
  ["embeddings", "Two numbers per token"],
  ["attention", "How the tokens interact"],
  ["block", "Inside the transformer block"],
  ["logits", "Scoring the vocabulary"],
  ["sampling", "Choosing the next token"],
  ["repeat", "One more turn of the loop"],
];
const vec = (v, digits=2) => "[" + v.map(x => x.toFixed(digits).replace("-", "−")).join(", ") + "]";
const pad = n => String(n).padStart(2, "0");

function Chapter({ n, children }) {
  const [id, label] = chapters[n-1];
  return <section id={id}>
    <h2><span>{pad(n)}</span>{label}</h2>
    {children}
  </section>;
}
function More({ title, children }) {
  return <details><summary>{title}</summary><div className="nt-more">{children}</div></details>;
}
function Table({ label, columns, data, highlight = -1 }) {
  return <div className="nt-scroll">
    <table aria-label={label}>
      <thead><tr>{columns.map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
      <tbody>{data.map(([name,...cells],i) => <tr key={i} data-focus={i===highlight}>
        <th scope="row">{name}</th>{cells.map((v,j) => <td key={j}>{v}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}
function Tokens({ parts, ids }) {
  return <div className="nt-tokens">
    {parts.map((t,i) => <span key={i}>{visible(t)}{ids && <small>ID {ids[i]}</small>}</span>)}
  </div>;
}

function Tokenization() {
  const [step,setStep] = useState(0);
  const history = tokenize(" capital").history;
  const [variation,setVariation] = useState(0);
  const alternate = tokenize(variation === 2 ? question.replace(" France", "  France") : question, variation===1);
  return <Chapter n={1}>
    <div className="nt-box nt-prompt">
      <div className="nt-kicker">Input text</div>
      <div className="nt-question">{question}</div>
      <div className="nt-kicker">↓ &nbsp; {prompt.ids.length} tokens · ␣ marks a space</div>
      <Tokens {...prompt} />
    </div>
    <p>The tokenizer splits the text into pieces called <strong>tokens</strong>. Its vocabulary lists the pieces it recognizes. I think of each ID as a primary key. The number 59 tells me where to look up “␣France” and nothing about the country itself.</p>
    <More title="Build ␣capital one merge at a time">
      <p>In byte-pair encoding (BPE), training builds a ranked list of merges from frequent adjacent pairs. During tokenization we replay the applicable rules in priority order. This small example starts with characters and uses hand-written rules.</p>
      <div className="nt-merge">
        <Tokens parts={history[step]} />
        <div className="nt-between">
          <button onClick={() => setStep(s => s-1)} disabled={step===0}>Back</button>
          <output>Merge {step} / {history.length-1}</output>
          <button onClick={() => setStep(s => s===history.length-1 ? 0 : s+1)}>{step===history.length-1 ? "Restart" : "Merge →"}</button>
        </div>
      </div>
      <p>The last merge joins the space and the word into one token. A byte-level tokenizer can start with UTF-8 bytes. Other tokenizers may normalize text or split it into chunks before applying merges.</p>
    </More>
    <More title="Same sentence, different token count">
      <p>I wanted a fair comparison, so I kept the text identical and removed just the last merge rule. Then I tried changing the text instead.</p>
      <div className="nt-options">{["Original","Skip last merge","Extra space"].map((label,i) =>
        <button key={i} aria-pressed={variation===i} onClick={() => setVariation(i)}>{label}</button>)}</div>
      <Tokens {...alternate} />
      <p role="status"><strong>{alternate.ids.length} tokens.</strong> {["The example below follows these seven IDs.","The pieces ␣Fra and nce now take two slots.","The extra space gets its own ID here. France and the question mark each move one position."][variation]}</p>
      <p>A context window is measured in tokens. In a decoder with a shared window, the prompt, chat formatting, history and generated answer all take up space. Counting words can give a very different estimate.</p>
    </More>
  </Chapter>;
}

function Embeddings() {
  const [index,setIndex] = useState(6);
  const r = rows[index];
  return <Chapter n={2}>
    <p>Each ID selects a vector from the embedding table. Each occurrence of a token starts with the same vector. Here I add a second vector for its position. <strong>Pick a token to inspect its row.</strong></p>
    <div className="nt-box">
      <div className="nt-options">{rows.map((row,i) => <button key={i} aria-pressed={index===i} onClick={() => setIndex(i)}>{row.token.trim()}</button>)}</div>
      <div className="nt-equation" aria-live="polite">
        <span><small>Embedding · ID {r.id}</small>{vec(r.e)}</span>
        <b>+</b><span><small>Position {index}</small>{vec(r.p)}</span>
        <b>=</b><span><small>Input row X</small>{vec(r.x)}</span>
      </div>
    </div>
    <More title="Open the full 7 × 2 input matrix">
      <p>Each pair in the last column is a row of X. The seven IDs selected seven rows from a {vocabSize} × 2 embedding table. All seven positions use the same two coordinates.</p>
      <Table label="Token inputs" columns={["Token","Embedding","Position","X"]} highlight={index}
        data={rows.map(t => [visible(t.token),vec(t.e),vec(t.p),vec(t.x)])} />
    </More>
    <More title="Does each dimension represent a concept?">
      <p>I imagined a noun axis, a country axis and so on. A feature can be distributed across many coordinates, and one coordinate can contribute to several features. Related vectors may cluster or share a direction without either axis having a convenient name.</p>
      <p>Think of “bank” in “river bank” and “savings bank.” If the token is identical, the starting embedding is identical. Later layers can build different representations from the surrounding words.</p>
      <p>Order matters too. Swapping the nouns in “dogs chase cats” changes who is doing the chasing. This example adds position vectors. Models using rotary position embeddings (RoPE) rotate pairs of query and key coordinates so their dot products can depend on relative positions.</p>
    </More>
  </Chapter>;
}

function Attention() {
  const [index,setIndex] = useState(6);
  const reader = rows[index];
  return <Chapter n={3}>
    <p>I kept wondering how a question mark could help predict a city. The first clue was that each row plays three roles in self-attention.</p>
    <div className="nt-qkv">{[["Query","What am I looking for?","q"],["Key","How well do I match?","k"],["Value","What can I pass on?","v"]].map(([name,copy,key]) =>
      <div key={key}><small>{name} · ?</small><b>{vec(final[key])}</b><span>{copy}</span></div>)}</div>
    <More title="Multiply X by the three weight matrices">
      <p>Every input row [a, b] is multiplied by each 2 × 2 matrix. The three output matrices Q, K and V each have seven rows and two columns.</p>
      <div className="nt-weights">{[["Wq","2","0","1","2"],["Wk","4","0","0","4"],["Wv","1","1","1","−1"]].map(([name,...cells]) =>
        <div key={name}>{name}<span>{cells.map((x,i) => <b key={i}>{x}</b>)}</span></div>)}</div>
      <p>For “?” the input is [0.13, 0.26]. Its query is [2 × 0.13 + 0.26, 2 × 0.26] = [0.52, 0.52]. The keys and values follow from the same row with different weights.</p>
      <Table label="Queries, keys and values" columns={["Token","Q","K","V"]} highlight={6} data={rows.map(t => [t.token,vec(t.q),vec(t.k),vec(t.v)])} />
    </More>
    <p>The query at “?” meets all seven keys. A <strong>causal mask</strong> hides future positions from earlier rows. Softmax turns the remaining scores into weights that sum to 100% per row.</p>
    <div className="nt-box nt-map">
      <div className="nt-kicker">Attention weights (%) · Select a row</div>
      <div className="nt-grid nt-labels" aria-hidden="true"><span />{rows.map(t => <span key={t.id}>{t.token.trim()}</span>)}</div>
      {rows.map((r,i) => <button className="nt-grid" key={r.id} aria-pressed={i===index}
        aria-label={"Inspect attention from " + r.token.trim()} onClick={() => setIndex(i)}>
        <b>{r.token.trim()}</b>
        {r.attention.map((a,j) => <span key={j} style={j<=i ? {backgroundColor:"rgba(183,244,71,"+(a>.14 ? .34+.65*Math.sqrt(a) : .08+.6*Math.sqrt(a))+")",color:a>.14?"#030803":"#fff"} : undefined}>{j>i ? "×" : (a*100).toFixed(1)}</span>)}
      </button>)}
      <div className="nt-caption" aria-live="polite">“{reader.token.trim()}” can read {index+1} of 7 positions. {index < 5 ? "France is still masked." : "France is visible."} <span>× means masked</span></div>
    </div>
    <p>Look at the last row. “capital” and “France” each get <strong>24.8%</strong>. Their values point in different directions. Multiply each value by its weight and add all seven. The question mark receives <strong>{vec(final.mixed,3)}</strong>.</p>
    <More title="Follow one score from the dot product to the weighted sum">
      <p>For “?” reading “France”, multiply matching coordinates and add. Divide by the square root of the key width to keep the score scale manageable.</p>
      <div className="nt-formula">(0.52 × 1.00 + 0.52 × 3.68) / √2 ≈ 1.7208</div>
      <p>The full score matrix is QKᵀ / √2. Masked entries become −∞ before softmax, so they contribute zero. For this final row the seven exponentials sum to 22.514. The weight for France is exp(1.7208) / 22.514 ≈ 0.2483.</p>
      <Table label="Contributions to the final position" columns={["Source","Weight","Value × weight"]} highlight={5}
        data={rows.map((r,i) => [r.token, final.attention[i].toFixed(4), vec(final.contributions[i],4)])} />
      <p>Adding those seven weighted vectors gives <strong>{vec(final.mixed,4)}</strong>. In matrix form this step is AV. A model with multiple heads combines their outputs through a learned projection. Our single head uses an identity projection.</p>
    </More>
  </Chapter>;
}

function Block() {
  return <Chapter n={4}>
    <p>Attention mixes information <strong>across positions</strong>. The feed-forward network (FFN) works <strong>within each row</strong>. I followed the question mark through both updates.</p>
    <div className="nt-box nt-path">
      {[
        ["Input at “?”",final.x],["Add attention",final.residual],["Normalize",final.norm],
        ["Add FFN update",final.sum],["Normalize → hidden state",final.h],
      ].map(([label,values]) => <div key={label}>
        <span>{label}</span><b>{vec(values,3)}</b>
        <span className="nt-pair" aria-hidden="true">{values.map((v,i) => <i key={i} style={{width:v*60+"%"}} />)}</span>
      </div>)}
    </div>
    <More title="Why add the input back and divide by the width?">
      <p>A residual connection keeps a direct path for the input. Adding the attention update {vec(final.mixed,4)} to [0.13, 0.26] gives {vec(final.residual,4)}.</p>
      <p>I used a simplified RMS normalization after each addition. For two coordinates, the root mean square is √((a² + b²) / 2). Dividing by two gives the mean squared magnitude per coordinate. Repeating [3, 4] twice would double the sum of squares, while its RMS would stay the same.</p>
      <p>Divide each coordinate by that RMS to rescale the vector. Real implementations typically add a small constant inside the square root and learn scale parameters. Many decoders normalize before each sublayer.</p>
    </More>
    <More title="See the four neurons, activations and learned weights">
      <p>For normalized input [a, b], four neurons compute [a, b, a − b, b − a]. ReLU sets negative results to zero. The activations for this prompt are {vec(final.activated,3)}.</p>
      <p>Call those activations [u, v, w, z]. A second projection gives [0.2u − 0.1w, 0.5v + 0.1w] ≈ {vec(final.delta,3)}. The fourth neuron has zero output weights in this example. The second residual adds this update to the normalized row.</p>
      <p>Weights are parameters shared across inputs. Activations depend on the input. During training, a next-token loss such as −ln p(correct token) measures prediction error. Backpropagation computes gradients and an optimizer adjusts the weights. Running this example leaves the weights unchanged.</p>
    </More>
  </Chapter>;
}

function Logits() {
  return <Chapter n={5}>
    <p>I used to call only the last vector a hidden state. <strong>Every position has one.</strong> The row at “?” has seen the whole question. The language model head multiplies that row by a matrix to get one score per vocabulary entry. Each score is a <strong>logit</strong>.</p>
    <div className="nt-box">
      <div className="nt-kicker">Language model head · Highest three of {vocabSize} logits</div>
      <div className="nt-formula">{vec(final.h,3)} × output matrix</div>
      {ranked.slice(0,3).map(r => <div className="nt-logit" key={r.id}>
        <span>{visible(r.token)}</span><span><i style={{width:r.logit*25+"%"}} /></span><b>{r.logit.toFixed(1)}</b>
      </div>)}
    </div>
    <More title="Is the output matrix the embedding table again?">
      <p>The embedding lookup takes one ID to a vector. The language model head takes a contextual vector to a score for every possible ID. Some models share the weights for these operations, a technique called weight tying. I used separate tables.</p>
      <Table label="Logit calculation" columns={["Token","Output weights","Logit"]} data={ranked.slice(0,3).map(t=>[visible(t.token),vec(t.w,3),t.logit.toFixed(1)])} />
      <p>The matrix product has shape (1 × 2) × (2 × {vocabSize}). The Paris dot product is 1.328 × 2 + 0.486 × 2.765 ≈ 4. Each remaining token outside the top three uses [−2, −2] and scores about −3.63.</p>
      <p>These city rankings were built into the example. A real model learns them from data. I would need many different prompts to test whether it could answer questions about capitals.</p>
    </More>
  </Chapter>;
}

export default function NextTokenPage() {
  const [settings,setSettings] = useState(defaults);
  const { k, temperature, topP, draw } = settings;
  const { pick: picked } = sample(k, temperature, topP, draw);
  return <>
    <SiteHeader homePage="../../" />
    <main id="main" className="shell blog-page blog-article-page">
      <a className="case-back" href="../">← All blog posts</a>
      <div className="blog-article-layout">
        <article className="nt">
          <div className="blog-card-meta">{category}</div>
          <h1>{title}</h1>
          <p className="nt-lead">I knew a large language model predicts the next token. What I couldn’t explain was how a question mark turns into a score for Paris.</p>
          <p>So I followed one question through a tiny model I could calculate by hand. I chose the weights to make the arithmetic easy to check.</p>
          <div className="nt-facts"><span>7 tokens</span><span>2 dimensions</span><span>1 head</span><span>1 block</span></div>
          <Tokenization />
          <Embeddings />
          <Attention />
          <Block />
          <Logits />
          <Chapter n={6}>
            <p>Here’s where I got stuck. Divide every logit by the same positive temperature and Paris still ranks first. Why would I ever get London?</p>
            <p><strong>Greedy decoding</strong> takes the highest score. <strong>Sampling</strong> draws a number between 0 and 1 and picks the interval containing it. Keep the draw at 0.850 and lower the temperature from 2 to 1.</p>
            <TokenSampler settings={settings} setSettings={setSettings} />
            <More title="Check the two softmax calculations and the cutoffs">
              <p>The first softmax mixed information from seven input positions. This one assigns probabilities to possible output tokens.</p>
              <ol>
                <li><strong>Top-k</strong> keeps the k highest logits. Here k = 3 leaves [4, 2, 0]. A positive temperature preserves rank, so I can apply this cutoff before scaling.</li>
                <li><strong>Temperature</strong> divides those logits by T. At T = 2, softmax of [2, 1, 0] gives [66.5%, 24.5%, 9.0%].</li>
                <li><strong>Top-p</strong> keeps the shortest ranked prefix reaching the threshold. At p = 0.80, Paris alone falls short. Adding London reaches 91.0%. Rescaling the two survivors gives 73.1% and 26.9%.</li>
                <li><strong>Draw</strong> 0.850 lands in London. At T = 1, Paris alone passes the 80% cutoff and gets the entire interval. Try top-p = 1 to see temperature’s effect without that cutoff.</li>
              </ol>
            </More>
          </Chapter>
          <Chapter n={7}>
            <div className="nt-box nt-finish">
              <div className="nt-kicker">Decode ID {picked.id} · Append one token</div>
              <div className="nt-question">{question}<mark>{picked.token}</mark></div>
              <div className="nt-caption">{picked.token === " Paris" ? "This draw matches the capital." : "A possible draw, even though the correct answer is Paris."}</div>
              <div className="nt-caption">{prompt.ids.join(" · ")} · <strong>{picked.id}</strong></div>
            </div>
            <p>The selected ID goes into the eighth slot. The next prediction can use the city we just picked. A full decoder repeats this loop until it produces a stop token or reaches a limit.</p>
            <More title="Why cache K and V, but leave Q behind?">
              <p>During the initial pass, each attention layer can store its keys and values. Appending one token leaves earlier causal rows unchanged. The new position supplies its own query, key and value.</p>
              <p>Its query reads the cached keys and the new key, then mixes the corresponding values. Old queries never enter that calculation. Each layer has its own cache because it sees different hidden states. Changing a previous token usually means recomputing the affected suffix.</p>
              <p>This toy model stops after one draw. In a larger model, caching saves repeated work at the cost of memory that grows with the retained context.</p>
            </More>
          </Chapter>
          <section className="nt-end">
            <h2>What I took back to my code</h2>
            <p>In my <a href="../beyond-the-prototype/">real-estate voice assistant</a>, a caller can ask for an apartment without mentioning bedrooms. If the model fills in “two,” that guess can become a database filter.</p>
            <p>Changing the temperature might give me a different answer. My backend test stays the same. <strong>If the caller gives no room count, the search must leave that filter out.</strong></p>
            <More title="A similar test for invoice extraction">
              <p>Given “Total due 1,250.00”, I expect a parsed amount and a null currency. Given “Deposit USD 100 / Total due EUR 1,250.00”, I expect EUR with evidence on the total line. Valid JSON alone would accept an invented currency in the first case and the wrong one in the second.</p>
            </More>
            <More title="Further reading">
              <ul>
                <li><a href="https://huggingface.co/learn/llm-course/en/chapter6/5">Byte-pair encoding tokenization</a></li>
                <li><a href="https://arxiv.org/abs/1706.03762">Attention Is All You Need</a></li>
                <li><a href="https://arxiv.org/abs/2104.09864">RoFormer and rotary position embeddings</a></li>
                <li><a href="https://huggingface.co/blog/how-to-generate">Greedy decoding and sampling</a></li>
                <li><a href="https://huggingface.co/docs/transformers/en/cache_explanation">How KV caching works</a></li>
              </ul>
            </More>
          </section>
        </article>
        <aside className="blog-toc">
          <div className="eyebrow">In this article</div>
          <nav aria-label="Article contents">{chapters.map(([id,label],i) =>
            <a key={id} href={"#"+id}>{pad(i+1)} &nbsp; {label}</a>
          )}</nav>
        </aside>
      </div>
      <footer className="blog-footer"><span>© 2026 Mehdi Heydari</span><a className="footer-mark" href="../">All blog posts ↗</a></footer>
    </main>
  </>;
}

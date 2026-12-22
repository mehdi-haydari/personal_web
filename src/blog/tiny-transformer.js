// An intentionally small, reproducible decoder. Every calculation uses full precision.
export const question = "What is the capital of France?";
const cities = [" Paris", " London", " Berlin"];
// A fixed character-level BPE merge list. Each pair is a rule, in priority order.
const rules = [
  ["W","h"], ["a","t"], ["Wh","at"], ["i","s"], ["t","h"], ["th","e"],
  ["c","a"], ["p","i"], ["ca","pi"], ["t","a"], ["ta","l"], ["capi","tal"],
  ["o","f"], ["F","r"], ["Fr","a"], ["n","c"], ["nc","e"],
  ["P","a"], ["Pa","r"], ["Par","is"], ["L","o"], ["Lo","n"], ["d","o"],
  ["do","n"], ["Lon","don"], ["B","e"], ["Be","r"], ["l","i"], ["li","n"], ["Ber","lin"],
  ...["is","the","capital","of","Paris","London","Berlin","Fra"].map(w => [" ", w]),
  [" Fra","nce"],
];
const alphabet = [...new Set(question + cities.join(""))];
const vocabulary = [...alphabet, ...rules.map(([a, b]) => a + b)];
export const vocabSize = vocabulary.length;
export const visible = token => token.replaceAll(" ", "␣");
export const decode = ids => ids.map(id => vocabulary[id]).join("");

export function tokenize(text, splitFrance = false) {
  let parts = [...text];
  const history = [parts];
  for (const [left, right] of rules.slice(0, rules.length - Number(splitFrance))) {
    const result = [];
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] === left && parts[i+1] === right) {
        result.push(left + right);
        i++;
      } else result.push(parts[i]);
    }
    if (result.length !== parts.length) history.push(result);
    parts = result;
  }
  const ids = parts.map(t => vocabulary.indexOf(t));
  if (ids.includes(-1)) throw new Error("Character outside the demo alphabet");
  return { parts, ids, history };
}

export const prompt = tokenize(question);
const embeddings = {
  "What": [.5,.2], " is": [.3,.4], " the": [.2,.1], " capital": [.8,.3],
  " of": [.1,.3], " France": [.2,.9], "?": [.1,.2],
};
const positions = [[.01,.02],[.03,.01],[.02,.04],[.04,.03],[.01,.05],[.05,.02],[.03,.06]];
const Wq = [[2,0],[1,2]], Wk = [[4,0],[0,4]], Wv = [[1,1],[1,-1]];
const W1 = [[1,0,1,-1],[0,1,-1,1]], W2 = [[.2,0],[0,.5],[-.1,.1],[0,0]];
const dot = (a,b) => a.reduce((s,x,i) => s + x*b[i], 0);
const add = (a,b) => a.map((x,i) => x + b[i]);
const scale = (a,t) => a.map(x => x*t);
const project = (a,W) => W[0].map((_,j) => dot(a, W.map(r => r[j])));
const normalize = a => scale(a, 1/Math.sqrt(dot(a,a)/a.length));

function softmax(a) {
  const max = Math.max(...a);
  const e = a.map(x => Math.exp(x - max));
  return scale(e, 1/e.reduce((s,x) => s+x, 0));
}

function forward() {
  const E = vocabulary.map(t => embeddings[t] ?? [0,0]);
  const rows = prompt.ids.map((id, i) => {
    const e = E[id], p = positions[i], x = add(e,p);
    return { id, token: vocabulary[id], e, p, x, q: project(x,Wq), k: project(x,Wk), v: project(x,Wv) };
  });
  return rows.map((row, i) => {
    const scores = rows.map((other,j) => j > i ? -Infinity : dot(row.q,other.k)/Math.SQRT2);
    const attention = softmax(scores);
    const contributions = rows.map((other,j) => scale(other.v,attention[j]));
    const mixed = contributions.reduce(add);
    const residual = add(row.x, mixed);
    const norm = normalize(residual);
    const activated = project(norm,W1).map(n => Math.max(0,n));
    const delta = project(activated,W2);
    const sum = add(norm,delta);
    return { ...row, scores, attention, contributions, mixed, residual, norm, activated, delta, sum, h: normalize(sum) };
  });
}
export const rows = forward();
export const final = rows.at(-1);
// Hand-picked output weights give the three cities logits of approximately 4, 2, 0.
const c = 1.3825162640317759;
const output = { " Paris": [2,2*c], " London": [1,c], " Berlin": [0,0] };
export const ranked = vocabulary.map((token, id) => {
  const w = output[token] ?? [-2,-2];
  return { token, id, w, logit: dot(final.h,w) };
}).sort((a,b) => b.logit - a.logit);

export function sample(k, temperature, topP, draw) {
  const probs = softmax(ranked.slice(0,k).map(r => r.logit/temperature));
  let mass = 0, count = 0;
  while (count < k && mass < topP) mass += probs[count++];
  let end = 0;
  const options = ranked.slice(0,3).map((r,i) => {
    const p = i < count ? probs[i]/mass : 0;
    end = i === count-1 ? 1 : end + p;
    return { ...r, before: probs[i] ?? 0, p, end, reason: i >= k ? "top-k" : i >= count ? "top-p" : "" };
  });
  return { options, pick: options.find(r => draw < r.end) };
}

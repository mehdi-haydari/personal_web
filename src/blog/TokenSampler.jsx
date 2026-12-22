import { sample, visible } from "./tiny-transformer.js";

export const defaults = { k: 3, temperature: 2, topP: .8, draw: .85 };
const percent = p => p < 0.0005 && p > 0 ? "<0.05%" : (p * 100).toFixed(1) + "%";

export default function TokenSampler({ settings, setSettings }) {
  const { k, temperature, topP, draw } = settings;
  const { options, pick } = sample(k, temperature, topP, draw);
  const update = key => event => setSettings({ ...settings, [key]: Number(event.target.value) });
  return <div className="nt-box nt-sampler">
    <div className="nt-between">
      <div className="nt-kicker">Try the sampler</div>
      <button onClick={() => setSettings(defaults)}>Reset</button>
    </div>
    <div className="nt-controls">
      <label>Top-k <select value={k} onChange={update("k")}>{[1,2,3].map(n => <option key={n}>{n}</option>)}</select></label>
      <label>Temperature <output>{temperature.toFixed(1)}</output>
        <input type="range" min=".2" max="3" step=".1" value={temperature} onChange={update("temperature")} />
      </label>
      <label>Top-p <output>{topP.toFixed(2)}</output>
        <input type="range" min=".1" max="1" step=".01" value={topP} onChange={update("topP")} />
      </label>
    </div>
    <table aria-label="Next-token probabilities">
      <thead><tr><th>Token</th><th>Logit</th><th>Before top-p</th><th>Final</th></tr></thead>
      <tbody>{options.map(r => <tr key={r.id} data-focus={r.id===pick.id}>
        <th scope="row">{visible(r.token)}</th><td>{r.logit.toFixed(1)}</td>
        <td>{r.reason==="top-k" ? "Removed" : percent(r.before)}</td>
        <td>{r.reason ? "0%" : percent(r.p)}</td>
      </tr>)}</tbody>
    </table>
    <div className="nt-band" aria-hidden="true">
      {options.map(o => <i key={o.id} style={{width:o.p*100+"%"}} />)}
      <b style={{left:draw*100+"%"}} />
    </div>
    <div className="nt-legend">{options.map(o => <span key={o.id}>{o.token}</span>)}</div>
    <label>Draw <output>{draw.toFixed(3)}</output>
      <input type="range" min="0" max=".999" step=".001" value={draw} onChange={update("draw")} />
    </label>
    <div className="nt-between">
      <div role="status">Greedy → Paris<br />Sampled → <strong>{pick.token.trim()}</strong></div>
      <button className="nt-primary" onClick={() => setSettings({...settings, draw: Math.random()})}>Draw again</button>
    </div>
  </div>;
}

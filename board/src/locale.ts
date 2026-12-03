/** Russian for the board's interface: an exact-label dictionary (ru.json) plus rules for text the pages assemble
 * (ru-fragments.json, the ones that apply to visible text). The choice lives in the browser; English stays available. */
import { readFileSync } from 'node:fs';
const read = (name: string) => JSON.parse(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8'));
const dictionary = read('ru.json') as Record<string, string>;
/** Rules written against page source (quotes, markup, code) cannot match rendered text; only plain-text rules ship. */
export const textRules = (read('ru-fragments.json') as [string, string][]).filter(([from]) => !/["']|<\/|>/.test(from));
const client = readFileSync(new URL('./locale-client.js', import.meta.url), 'utf8');
const style = `[data-language]{display:flex;align-items:center;gap:12px;margin:10px 0}[data-language] select{font:inherit;color:var(--text);background:var(--ink);border:1px solid var(--rule);border-radius:5px;padding:5px 10px}`
  + `.lang-switch{display:inline-flex;align-items:center;gap:0;margin:0 4px;border:1px solid var(--rule);border-radius:6px;overflow:hidden;flex:none}`
  + `.lang-switch button{font:inherit;font-size:12px;letter-spacing:.04em;line-height:1;padding:6px 8px;border:0;border-radius:0;background:transparent;color:var(--mute);cursor:pointer}`
  + `.lang-switch button[aria-pressed=true]{background:var(--rule);color:var(--text);font-weight:600}.lang-switch button:hover{color:var(--text)}`;
export function injectLocale(html: string, settingsOnly = false): string {
  const data = JSON.stringify(dictionary).replace(/</g, '\\u003c'), rules = JSON.stringify(textRules).replace(/</g, '\\u003c');
  const tag = `<script>window.__boardSettingsLanguage=${settingsOnly};window.__boardRussian=${data};window.__boardRussianRules=${rules};${client}</script><style>${style}</style>`;
  return html.includes('</body>') ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => tag + '</body>') : html + tag;
}

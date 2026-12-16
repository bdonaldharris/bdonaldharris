import {readFileSync} from "node:fs";
import {METRICS,validateMetrics} from "./collect-github-metrics.mjs";
const COLORS={gold:"#ffbf39", green:"#1cbd51", red:"#f02847", purple:"#ac58da", ivory:"#f5e8cc"};
const FONT='Arial, Helvetica, sans-serif';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const fmt=n=>n===null||n===undefined?"—":new Intl.NumberFormat("en-US").format(n);
const names={commits:'Commits',pullRequests:'Pull requests',mergedPullRequests:'Merged PRs',codeReviews:'Code reviews',issues:'Issues',discussions:'Discussions',currentStreak:'Current streak',longestStreak:'Longest streak'};
const paths={
  commits:'<path d="M10 6 2 14l8 8m12-16 8 8-8 8M18 2 14 26"/>',
  pullRequests:'<circle cx="8" cy="5" r="3"/><circle cx="8" cy="25" r="3"/><circle cx="24" cy="25" r="3"/><path d="M8 8v14m9-16h3a4 4 0 0 1 4 4v12"/>',
  mergedPullRequests:'<circle cx="8" cy="5" r="3"/><circle cx="8" cy="25" r="3"/><path d="M8 8v14m0-9h22m-7-7 7 7-7 7"/>',
  codeReviews:'<path d="M5 4h22a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H16l-8 5v-5H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z"/><path d="M9 13h1m6 0h1m6 0h1"/>',
  issues:'<circle cx="16" cy="14" r="13"/><path d="M16 6v9m0 6h.1"/>',
  discussions:'<path d="M25 15A11 11 0 0 0 15 3C8 2 2 6 2 12s4 9 10 10l-5 5 10-3m4-12c7 0 11 4 11 9 0 4-3 7-7 8l2 4-8-4c-5 0-9-4-9-8 0-5 4-9 11-9Z"/>',
  currentStreak:'<path d="M18 1c4 11-6 13 0 18 3-2 5-5 6-9 6 7 7 13 2 18-7 7-20 3-21-7C4 12 11 9 13 4c1 6 2 7 5-3Z"/>',
  longestStreak:'<path d="M8 3h16v9a8 8 0 0 1-16 0Zm0 3H1v6c0 4 3 7 9 7m14-13h7v6c0 4-3 7-9 7m-6 1v9m-8 0h16"/>'
};
const colorFor={Go:"green",TypeScript:"gold",Python:"red","C#":"purple",Other:"ivory"};
const palette=["green","gold","red","purple"];
function coloredLanguages(languages){
  const used=new Set(languages.map(l=>colorFor[l.name]).filter(Boolean));
  return languages.map(l=>{
    const color=colorFor[l.name]??palette.find(c=>!used.has(c))??"ivory"; used.add(color); return {...l,color};
  });
}
const cx=550,cy=238;
const point=(r,a)=>[cx+r*Math.cos(a*Math.PI/180),cy+r*Math.sin(a*Math.PI/180)];
const arc=(r,a,b)=>{const [x,y]=point(r,a),[u,v]=point(r,b);return `M${x.toFixed(2)} ${y.toFixed(2)} A${r} ${r} 0 ${b-a>180?1:0} 1 ${u.toFixed(2)} ${v.toFixed(2)}`};
const tint={gold:["#633900","#efaa24","#fff5ca","#a66b09"],green:["#053a19","#11a54b","#8bffad","#075325"],red:["#5e0a1d","#da1237","#ff9aa8","#760d20"],purple:["#4a1763","#a84ad2","#e8abff","#612580"],ivory:["#79694e","#e4d0a9","#fffbed","#c4ad82"]};
function definitions(){
  return `<defs><radialGradient id="bg"><stop stop-color="#221a0f"/><stop offset=".55" stop-color="#0d0b09"/><stop offset="1" stop-color="#080808"/></radialGradient>
  <linearGradient id="rule"><stop stop-color="#c8922c" stop-opacity="0"/><stop offset=".5" stop-color="#d6ac59"/><stop offset="1" stop-color="#c8922c" stop-opacity="0"/></linearGradient>
  <linearGradient id="number" x2="0" y2="1"><stop stop-color="#fff1aa"/><stop offset=".44" stop-color="#FFD454"/><stop offset="1" stop-color="#E89C08"/></linearGradient>
  <filter id="glow" x="-40%" y="-100%" width="180%" height="300%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.5"/></filter>
  <clipPath id="barclip"><rect x="90" y="452" width="920" height="26" rx="13"/></clipPath>
  ${Object.entries(tint).map(([k,v])=>`<linearGradient id="metal-${k}" x1="0" x2="1" y1="0" y2="1"><stop stop-color="${v[0]}"/><stop offset=".26" stop-color="${v[1]}"/><stop offset=".48" stop-color="${v[2]}"/><stop offset=".7" stop-color="${v[1]}"/><stop offset="1" stop-color="${v[3]}"/></linearGradient><linearGradient id="bar-${k}" x2="0" y2="1"><stop stop-color="${v[2]}"/><stop offset=".2" stop-color="${v[1]}"/><stop offset=".65" stop-color="${v[0]}"/><stop offset="1" stop-color="${v[1]}"/></linearGradient>`).join("")}</defs>`;
}
function metric(key,x,y,color,value){
  return `<g><g transform="translate(${x} ${y-17}) scale(1.15)" stroke="${COLORS[color]}" fill="none" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">${paths[key]}</g><path d="M${x+53} ${y-18}v44" stroke="#b99044" stroke-width="1"/><text x="${x+71}" y="${y}" fill="#f5ebd7" font-size="20" font-weight="600">${names[key]}</text><text x="${x+71}" y="${y+26}" font-size="23" font-weight="700" fill="#f5ebd7">${fmt(value)}${key.endsWith("Streak")&&value!==null&&value!==undefined?" days":""}</text></g>`;
}
function logo(name,x){
  if(!/^(go|python|csharp|typescript|react|git)$/.test(name)) throw new Error("Unknown technology logo");
  const source=readFileSync(new URL("../../assets/engineering-icons/"+name+".svg",import.meta.url),"utf8");
  // Trusted, vendored MIT-licensed Devicon assets; never load remote or API markup.
  const svg=source.trim().replace(/^<svg\s/, `<svg x="${x}" y="537" width="56" height="56" `);
  return svg;
}
export function render(data,config,{preview=false,pending=false}={}){
  if (!pending) validateMetrics(data);
  const m=pending?Object.fromEntries(METRICS.map(k=>[k,null])):data.metrics;
  const langs=pending?[]:coloredLanguages(data.languages);
  const num=fmt(m.contributions), numberSize=Math.min(87, Math.floor(250/(Math.max(1,num.length)*.57)));
  const title=pending?"Awaiting first successful update":preview?"Illustrative preview · sample data":`Accessible public + authorized private aggregate · as of ${data.asOf} UTC`;
  const segments=["gold","green","gold","red","gold","green","gold","red"];
  const dial=segments.map((color,i)=>{const a=-87+i*45,b=a+39,d=arc(159,a,b);return `<path d="${d}" fill="none" stroke="${COLORS[color]}" stroke-width="24" filter="url(#glow)" opacity=".28"/><path d="${d}" fill="none" stroke="url(#metal-${color})" stroke-width="24"/><path d="${arc(170,a,b)}" stroke="${COLORS[color]}" stroke-width="1.4" fill="none"/><path d="${arc(148,a,b)}" stroke="#fff4ba" stroke-width=".6" opacity=".65" fill="none"/>`}).join("");
  const ticks=Array.from({length:72},(_,i)=>{const a=i*5-90;const [x,y]=point(i%6===0?124:132,a),[u,v]=point(141,a);return `<path d="M${x} ${y}L${u} ${v}" stroke="#ffc43b" stroke-width="${i%6===0?2.8:0.8}" opacity="${i%6===0?1:0.6}"/>`}).join("");
  let barX=90;
  const barGlow=langs.map((l,i)=>{const x=90+920*langs.slice(0,i).reduce((sum,item)=>sum+item.share,0);return `<rect x="${x}" y="454" width="${920*l.share}" height="22" rx="4" fill="${COLORS[l.color]}" opacity=".37" filter="url(#glow)"/>`}).join("");
  const bar=langs.map(l=>{const w=920*l.share;const s=`<rect x="${barX}" y="452" width="${w}" height="26" fill="${COLORS[l.color]}" opacity=".6" filter="url(#glow)"/><rect x="${barX}" y="452" width="${w}" height="26" fill="url(#bar-${l.color})"/><path d="M${barX} 453h${w}" stroke="${tint[l.color][2]}" stroke-width="1.5"/>`;barX+=w;return s;}).join("");
  const legend=langs.map((l,i)=>{const x=90+(i+.5)*920/langs.length, label=l.name.length>16?l.name.slice(0,15)+"…":l.name;return `<g><circle cx="${x-65}" cy="502" r="6.5" fill="${COLORS[l.color]}"/><text x="${x-52}" y="506" font-size="14" fill="#f5ebd7">${esc(label)} ${(l.share*100).toFixed(1)}%</text></g>`}).join("");
  const positions=config.technologies.map((n,i)=>logo(n,550-(config.technologies.length*85-29)/2+i*85)).join("");
  const descriptions=Object.entries(m).map(([k,v])=>`${k}: ${fmt(v)}`).join("; ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="630" viewBox="0 0 1100 630" role="img" aria-labelledby="title description"><title id="title">Engineering Activity</title><desc id="description">${esc(title+"; "+descriptions+"; "+langs.map(l=>l.name+": "+(l.share*100).toFixed(1)+"%").join("; "))}</desc>${definitions()}<rect width="1100" height="630" rx="12" fill="url(#bg)"/><g font-family="${FONT}">
  <path d="M84 39h224m484 0h224" stroke="#ffc650" stroke-width="2" filter="url(#soft)"/><path d="M84 39h224m484 0h224" stroke="url(#rule)" stroke-width="2"/><text x="550" y="47" font-size="37" font-weight="700" fill="#faf1df" text-anchor="middle">Engineering Activity</text>
  <circle cx="550" cy="238" r="176" fill="none" stroke="#f3a725" stroke-width="1.4" filter="url(#glow)" opacity=".8"/><circle cx="550" cy="238" r="174" fill="none" stroke="#987326" stroke-width=".8"/>
  ${dial}${ticks}<text x="550" y="258" font-size="${numberSize}" fill="#ffb31a" text-anchor="middle" font-weight="800" filter="url(#glow)" opacity=".5">${num}</text>
  <text x="550" y="258" font-size="${numberSize}" fill="url(#number)" text-anchor="middle" font-weight="800">${num}</text><text x="550" y="282" font-size="16" fill="#f5ebd7" text-anchor="middle" font-weight="600">Contributions · past 12 months</text><path d="M500 310h100" stroke="#ffc33a" stroke-width="4" stroke-linecap="round" filter="url(#glow)"/><path d="M500 310h100" stroke="#f5cb60" stroke-width="3"/>
  ${["commits","pullRequests","mergedPullRequests","codeReviews"].map((k,i)=>metric(k,83,102+i*75,["gold","green","gold","red"][i],m[k])).join("")}
  ${["issues","discussions","currentStreak","longestStreak"].map((k,i)=>metric(k,790,102+i*75,["red","green","gold","green"][i],m[k])).join("")}
  ${[151,226,301].map(y=>`<path d="M58 ${y}h272m440 0h272" stroke="#9c7635" stroke-opacity=".48" stroke-width=".8"/>`).join("")}
  <path d="M95 426h252m406 0h252" stroke="#b38c42" stroke-opacity=".55" stroke-width="1.1"/><text x="550" y="433" text-anchor="middle" fill="#f5ebd7" font-size="23" font-weight="700">Language distribution</text>
  <rect x="90" y="452" width="920" height="26" rx="13" fill="#28231c" stroke="#6d5c3c"/>
  ${langs.length?`${barGlow}<g clip-path="url(#barclip)">${bar}</g><rect x="90" y="452" width="920" height="26" rx="13" fill="none" stroke="#fff2c6" stroke-opacity=".6"/>`:`<text x="550" y="470" text-anchor="middle" font-size="14" fill="#c8b993">${pending?"Awaiting metrics":"No repository language data"}</text>`}
  ${legend}<path d="M65 565h180m610 0h180" stroke="url(#rule)" stroke-width="1.5"/>${positions}
  <text x="550" y="615" text-anchor="middle" font-size="12" fill="#baa98c">${esc(title)}</text></g></svg>\n`;
}

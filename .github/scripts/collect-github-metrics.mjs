const DAY = 86400000;
export const METRICS = ["contributions", "commits", "pullRequests", "mergedPullRequests", "codeReviews", "issues", "discussions", "currentStreak", "longestStreak"];
const integer = (n) => Number.isSafeInteger(n) && n >= 0;
export function period(now = new Date()) {
  const today = new Date(now).toISOString().slice(0, 10);
  const from = new Date(Date.parse(today) - 364 * DAY).toISOString();
  return { today, from, to: new Date(now).toISOString() };
}
export function calculateStreaks(days, today, start) {
  const sorted = [...days].sort((a,b) => a.date.localeCompare(b.date));
  const expectedDays = (Date.parse(today) - Date.parse(start)) / DAY + 1;
  if (sorted.length !== expectedDays || !sorted.every((d,i) => d.date === new Date(Date.parse(start)+i*DAY).toISOString().slice(0,10) && integer(d.contributionCount))) throw new Error("Incomplete contribution calendar");
  let longestStreak = 0, rolling = 0;
  for (const d of sorted) {
    rolling = d.contributionCount > 0 ? rolling + 1 : 0;
    longestStreak = Math.max(rolling, longestStreak);
  }
  // Today is unfinished; a streak through yesterday still counts.
  if (sorted.at(-1).contributionCount === 0 && sorted.length > 1) {
    rolling = 0;
    for (let i=sorted.length-2; i>=0 && sorted[i].contributionCount>0; i--) rolling++;
  }
  return { currentStreak: rolling, longestStreak };
}
export function summarizeLanguages(entries) {
  const totals = new Map();
  for (const {name,size} of entries) {
    if (typeof name !== "string" || !name.trim() || !integer(size)) throw new Error("Invalid language data");
    totals.set(name, (totals.get(name) ?? 0) + size);
  }
  const all = [...totals].filter(([,size])=>size>0).sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
  const total = all.reduce((sum,[,n])=>sum+n,0);
  if (!integer(total)) throw new Error("Invalid language total");
  if (!total) return [];
  const top = all.slice(0,4);
  const other = all.slice(4).reduce((sum,[,n])=>sum+n,0);
  if (other) top.push(["Other",other]);
  return top.map(([name,bytes])=>({name,bytes,share:bytes/total}));
}
export function validateMetrics(data) {
  if (!data || !METRICS.every(k=>integer(data.metrics?.[k]))) throw new Error("Incomplete or invalid metrics");
  if (data.metrics.currentStreak > data.metrics.longestStreak || data.metrics.longestStreak>365) throw new Error("Invalid streaks");
  if (!Array.isArray(data.languages) || data.languages.length>5 || data.languages.some(l=>typeof l.name!=="string" || !integer(l.bytes) || l.bytes===0 || !Number.isFinite(l.share) || l.share<=0 || l.share>1)) throw new Error("Invalid language distribution");
  if (data.languages.length && Math.abs(data.languages.reduce((s,l)=>s+l.share,0)-1)>1e-8) throw new Error("Incomplete language distribution");
  return data;
}
export function makeClient(token, fetcher=fetch, secretName="PROFILE_METRICS_TOKEN") {
  if (!token) throw new Error(secretName+" is required");
  const headers={Authorization:"Bearer "+token,Accept:"application/vnd.github+json","User-Agent":"profile-engineering-activity"};
  async function request(path, options={}) {
    const response = await fetcher("https://api.github.com"+path,{...options, headers:{...headers,"Content-Type":"application/json"},signal:AbortSignal.timeout(30000)});
    if (!response.ok) throw new Error("GitHub API request failed (HTTP "+response.status+")");
    return response.json();
  }
  return {
    async gql(query,variables={}) {
      const result=await request("/graphql",{method:"POST",body:JSON.stringify({query,variables})});
      if (result.errors?.length || !result.data) throw new Error("GitHub GraphQL returned incomplete data");
      return result.data;
    },
    async mergedCount(login, from, to) {
      const q=encodeURIComponent("is:pr is:merged author:"+login+" merged:"+from+".."+to);
      const result=await request("/search/issues?q="+q+"&per_page=1");
      if (result.incomplete_results!==false || !integer(result.total_count)) throw new Error("Incomplete merged pull request search");
      return result.total_count;
    }
  };
}
async function* pages(fetchPage) {
  let cursor=null; const seen=new Set();
  do {
    const connection=await fetchPage(cursor);
    if (!Array.isArray(connection?.nodes) || typeof connection?.pageInfo?.hasNextPage!=="boolean") throw new Error("Incomplete GitHub connection");
    for (const node of connection.nodes) { if (!node) throw new Error("Missing GitHub record"); yield node; }
    cursor=connection.pageInfo.hasNextPage ? connection.pageInfo.endCursor : null;
    if (connection.pageInfo.hasNextPage && (!cursor || seen.has(cursor))) throw new Error("Invalid GitHub pagination");
    if (cursor) seen.add(cursor);
  } while(cursor);
}
export async function collect(config,client,now=new Date(),contributionsClient=client) {
  if (!/^[a-zA-Z0-9-]+$/.test(config.username)) throw new Error("Invalid GitHub username");
  const {today,from,to}=period(now);
  if (contributionsClient!==client) {
    const repositoryViewer=await client.gql("query { viewer { login } }");
    if (repositoryViewer.viewer?.login?.toLowerCase()!==config.username.toLowerCase()) throw new Error("Metrics token must belong to the profile owner");
  }
  const response=await contributionsClient.gql(`query($login:String!,$from:DateTime!,$to:DateTime!){
    viewer { login }
    user(login:$login){ contributionsCollection(from:$from,to:$to){
      restrictedContributionsCount totalCommitContributions totalPullRequestContributions totalPullRequestReviewContributions totalIssueContributions
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    }}
  }`,{login:config.username,from,to});
  if (response.viewer?.login?.toLowerCase()!==config.username.toLowerCase()) throw new Error("Metrics token must belong to the profile owner");
  const c=response.user?.contributionsCollection;
  if (!c || c.restrictedContributionsCount!==0) throw new Error("Contribution coverage incomplete: restricted activity remains");
  const calendar=c.contributionCalendar;
  const days=calendar.weeks.flatMap(w=>w.contributionDays).filter(d=>d.date>=from.slice(0,10)&&d.date<=today);
  const streaks=calculateStreaks(days,today,from.slice(0,10));
  if (days.reduce((s,d)=>s+d.contributionCount,0)!==calendar.totalContributions) throw new Error("Contribution calendar total mismatch");
  let discussions=0;
  for await (const d of pages(async after=>(await client.gql(`query($login:String!,$after:String){user(login:$login){repositoryDiscussions(first:100,after:$after,orderBy:{field:CREATED_AT,direction:DESC}){nodes{createdAt} pageInfo{hasNextPage endCursor}}}}`,{login:config.username,after})).user.repositoryDiscussions)) {
    if (!d.createdAt || !Number.isFinite(Date.parse(d.createdAt))) throw new Error("Invalid discussion date");
    if (Date.parse(d.createdAt)<Date.parse(from)) break;
    if (Date.parse(d.createdAt)<=Date.parse(to)) discussions++;
  }
  const entries=[];
  for await (const repo of pages(async after=>(await client.gql(`query($login:String!,$after:String){user(login:$login){repositories(first:100,after:$after,ownerAffiliations:[OWNER],isFork:false){nodes{id languages(first:100){edges{size node{name}} pageInfo{hasNextPage endCursor}}} pageInfo{hasNextPage endCursor}}}}`,{login:config.username,after})).user.repositories)) {
    let l=repo.languages;
    while(true) {
      if (!Array.isArray(l?.edges) || typeof l?.pageInfo?.hasNextPage!=="boolean") throw new Error("Incomplete language data");
      entries.push(...l.edges.map(e=>({name:e.node.name,size:e.size})));
      if (!l.pageInfo.hasNextPage) break;
      const cursor=l.pageInfo.endCursor;
      if (!cursor) throw new Error("Invalid language cursor");
      l=(await client.gql(`query($id:ID!,$after:String!){node(id:$id){... on Repository{languages(first:100,after:$after){edges{size node{name}} pageInfo{hasNextPage endCursor}}}}}`,{id:repo.id,after:cursor})).node.languages;
      if (l.pageInfo.hasNextPage && l.pageInfo.endCursor===cursor) throw new Error("Repeated language cursor");
    }
  }
  const mergedPullRequests=await client.mergedCount(config.username,from,to);
  return validateMetrics({metrics:{contributions:calendar.totalContributions,commits:c.totalCommitContributions,pullRequests:c.totalPullRequestContributions,mergedPullRequests,codeReviews:c.totalPullRequestReviewContributions,issues:c.totalIssueContributions,discussions,...streaks},languages:summarizeLanguages(entries),asOf:today});
}

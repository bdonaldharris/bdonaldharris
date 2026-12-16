import test from "node:test";
import assert from "node:assert/strict";
import {period,calculateStreaks,summarizeLanguages,collect,makeClient,validateMetrics,METRICS} from "../.github/scripts/collect-github-metrics.mjs";
import {render} from "../.github/scripts/render-engineering-activity.mjs";
const config={username:"example",technologies:["go","python","csharp","typescript","react","git"]};
const now=new Date("2026-12-15T12:00:00Z");
const p=period(now);
const days=Array.from({length:365},(_,i)=>({date:new Date(Date.parse(p.from)+i*86400000).toISOString().slice(0,10),contributionCount:i>=360&&i<364?2:0}));
function client({restricted=0,wrongUser=false}={}){
  let discussionCalls=0,repositoryCalls=0,languageCalls=0;
  return { async gql(q) {
    if(q.includes("contributionsCollection")) return {viewer:{login:wrongUser?"different":config.username},user:{contributionsCollection:{restrictedContributionsCount:restricted,totalCommitContributions:3,totalPullRequestContributions:1,totalPullRequestReviewContributions:1,totalIssueContributions:1,contributionCalendar:{totalContributions:8,weeks:[{contributionDays:days}]}}}};
    if(q.includes("repositoryDiscussions")){discussionCalls++;return {user:{repositoryDiscussions:{nodes:[{createdAt:discussionCalls===1?"2026-12-14T10:00:00Z":"2026-10-14T10:00:00Z"}],pageInfo:{hasNextPage:discussionCalls===1,endCursor:"d"}}}};}
    if(q.includes("repositories(first")){repositoryCalls++;return {user:{repositories:{nodes:[{id:"internal-fixture-id",languages:{edges:[{node:{name:"Go"},size:100}],pageInfo:{hasNextPage:repositoryCalls===1,endCursor:"l"}}}],pageInfo:{hasNextPage:repositoryCalls===1,endCursor:"r"}}}};}
    if(q.includes("node(id")){languageCalls++;return {node:{languages:{edges:[{node:{name:"C#"},size:50}],pageInfo:{hasNextPage:false,endCursor:null}}}};}
    throw new Error("unexpected fixture request");
  },async mergedCount(){return 1},counts(){return [discussionCalls,repositoryCalls,languageCalls]}};
}
test("rolling period is UTC and 365 days",()=>{assert.equal(p.today,"2026-12-15");assert.equal(p.from,"2025-12-16T00:00:00.000Z")});
test("streak uses yesterday as grace and longest within period",()=>{assert.deepEqual(calculateStreaks(days,p.today,p.from.slice(0,10)),{currentStreak:4,longestStreak:4})});
test("calendar with missing or duplicate days fails",()=>{assert.throws(()=>calculateStreaks(days.slice(1),p.today,p.from.slice(0,10)),/Incomplete/);assert.throws(()=>calculateStreaks([...days.slice(1),days[1]],p.today,p.from.slice(0,10)),/Incomplete/)});
test("language totals aggregate and keep leading four plus Other",()=>{const l=summarizeLanguages([{name:"Go",size:10},{name:"Go",size:20},{name:"C#",size:20},{name:"Python",size:10},{name:"TypeScript",size:8},{name:"Ruby",size:5},{name:"CSS",size:2}]);assert.equal(l[0].bytes,30);assert.equal(l.at(-1).name,"Other");assert.equal(l.at(-1).bytes,7);assert.ok(Math.abs(l.reduce((s,x)=>s+x.share,0)-1)<1e-9)});
test("collect aggregates paginated discussions, repositories, languages",async()=>{const c=client();const d=await collect(config,c,now);assert.deepEqual(c.counts(),[2,2,1]);assert.equal(d.metrics.contributions,8);assert.equal(d.metrics.discussions,2);assert.equal(d.metrics.currentStreak,4);assert.deepEqual(d.languages.map(x=>[x.name,x.bytes]),[["Go",200],["C#",50]]);assert.ok(!JSON.stringify(d).includes("internal-fixture-id"))});
test("restricted contribution coverage and wrong viewer fail closed",async()=>{await assert.rejects(collect(config,client({restricted:2}),now),/restricted/);await assert.rejects(collect(config,client({wrongUser:true}),now),/owner/)});
test("missing credential, graphQL errors and incomplete REST search fail",async()=>{assert.throws(()=>makeClient(""),/required/);const c=makeClient("fake",async()=>({ok:true,json:async()=>({errors:[{message:"private detail"}]})}));await assert.rejects(c.gql("test"),/incomplete/);const d=makeClient("fake",async()=>({ok:true,json:async()=>({incomplete_results:true,total_count:1})}));await assert.rejects(d.mergedCount("example",p.from,p.to),/Incomplete/)});
test("strict validation rejects missing metrics and invalid shares",()=>{assert.throws(()=>validateMetrics({metrics:{},languages:[]}),/Incomplete/);const metrics=Object.fromEntries(METRICS.map(k=>[k,0]));assert.throws(()=>validateMetrics({metrics,languages:[{name:"Go",bytes:2,share:.5}]}),/Incomplete/)});
test("renderer embeds icons and safe text, deterministic output",async()=>{const data=await collect(config,client(),now);data.languages=[{name:"Go",bytes:65,share:.65},{name:"C#",bytes:35,share:.35}];const svg=render(data,config);assert.equal(svg,render(data,config));assert.match(svg,/bar-green/);assert.match(svg,/bar-purple/);assert.match(svg,/as of 2026-12-15 UTC/);assert.doesNotMatch(svg,/<script|href="https?:\/\//);assert.match(svg,/python-original-a/);data.languages=[{name:"<script>",bytes:1,share:1}];assert.match(render(data,config),/&lt;script&gt;/)});
test("pending graphic makes no fabricated contributions claim",()=>{const svg=render({},config,{pending:true});assert.match(svg,/Awaiting first successful update/);assert.doesNotMatch(svg,/9,281/);assert.match(svg,/Awaiting metrics/)});

test("separate tokens route the contribution query only to the contributions client",async()=>{
  const fixture=client();
  let calendarCalls=0, repositoryCalls=0;
  const contributionsClient={async gql(q,v){assert.match(q,/contributionsCollection/);calendarCalls++;return fixture.gql(q,v);}};
  const repoClient={async gql(q,v){assert.doesNotMatch(q,/contributionsCollection/);repositoryCalls++;if(q.includes("viewer { login }"))return {viewer:{login:config.username}};return fixture.gql(q,v);},mergedCount:(...args)=>fixture.mergedCount(...args)};
  const data=await collect(config,repoClient,now,contributionsClient);
  assert.equal(data.metrics.contributions,8);assert.equal(calendarCalls,1);assert.equal(repositoryCalls,6);
  const wrong={...repoClient,async gql(){return {viewer:{login:"wrong"}}}};
  await assert.rejects(collect(config,wrong,now,contributionsClient),/owner/);
});
test("missing contribution credential has explicit fail-closed error",()=>assert.throws(()=>makeClient("",fetch,"PROFILE_CONTRIBUTIONS_TOKEN"),/PROFILE_CONTRIBUTIONS_TOKEN is required/));

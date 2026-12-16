import fs from "node:fs/promises";
import {collect,makeClient} from "./collect-github-metrics.mjs";
import {render} from "./render-engineering-activity.mjs";
const config=JSON.parse(await fs.readFile(new URL("./engineering-activity.config.json",import.meta.url),"utf8"));
const destination=new URL("../../assets/engineering-activity.svg",import.meta.url);
try {
  const repositoryClient=makeClient(process.env.PROFILE_METRICS_TOKEN);
  const contributionsClient=makeClient(process.env.PROFILE_CONTRIBUTIONS_TOKEN,fetch,"PROFILE_CONTRIBUTIONS_TOKEN");
  const data=await collect(config,repositoryClient,new Date(),contributionsClient);
  const svg=render(data,config);
  // Only replace last good result after complete collection and rendering.
  const temp=new URL("../../assets/.engineering-activity.tmp",import.meta.url);
  await fs.writeFile(temp,svg,{encoding:"utf8",mode:0o644});
  await fs.rename(temp,destination);
  console.log("Engineering activity graphic generated successfully.");
} catch(error) {
  // Never print API response bodies, repository names, or credentials.
  console.error("Engineering activity update failed; last successful graphic retained.");
  process.exitCode=1;
}

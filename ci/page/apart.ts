// 「[Opus 5.6] The one I'd use is Static Web Apps, for the pages of Z and A.」
// "yeah, can you like complete it until the end?"
//
// 「[Opus 5.6] dist/ as a page that stands apart from its node: at a.example it asks api.a.example. One build does for」
// 「[Opus 5.6] every name it is served at, for the name is read where it is opened.」
//
//   bun ci/page/apart.ts <dist> <where it goes>
import { cp } from "node:fs/promises";
import { join } from "node:path";

const [dist, page] = process.argv.slice(2);
if (!dist || !page) throw new Error("apart.ts <dist> <where it goes>");

await cp(dist, page, { recursive: true });
await cp(join(import.meta.dir, "staticwebapp.config.json"), join(page, "staticwebapp.config.json"));

const index = join(page, "index.html");
const html = await Bun.file(index).text();
if (html.split("</head>").length !== 2) throw new Error(`${index} has not one </head>`);
if (html.includes("window.__BACKEND_URL__ =")) throw new Error(`${index} already says which node it asks`);
await Bun.write(
  index,
  html.replace("</head>", `<script>window.__BACKEND_URL__ = "https://api." + window.location.host;</script>\n</head>`),
);

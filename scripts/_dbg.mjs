import { chromium } from "playwright";
const b = await chromium.launch();
for (const w of [320,360,390,480,600,641,700,768,1024,1280]) {
  const p = await b.newPage({viewport:{width:w,height:900}});
  await p.goto("http://127.0.0.1:3000/#entry-list",{waitUntil:"networkidle"});
  await p.getByRole("tab",{name:"View entry list"}).click();
  await p.waitForSelector(".band-filter");
  const r = await p.evaluate(()=>{
    const f=document.querySelector(".band-filter").getBoundingClientRect();
    const chipsClipped=[...document.querySelectorAll(".band-filter-tag")].filter(c=>{const cr=c.getBoundingClientRect();return [...c.querySelectorAll("span")].some(s=>{const sr=s.getBoundingClientRect();return sr.left<cr.left-0.5||sr.right>cr.right+0.5})}).length;
    return {overflow:document.documentElement.scrollWidth-innerWidth, filter:[Math.round(f.left),Math.round(f.right)], chipsClipped};
  });
  console.log(w, JSON.stringify(r));
  await p.close();
}
await b.close();

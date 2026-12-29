// Exercise the actual Core provider and packaged plugin. Only the Buzz host,
// account changes and API responses are fictional. No customer login or network.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { chromium } from "playwright";

function bundle(path) {
  const raw = readFileSync(path, "utf8");
  return path.endsWith(".json") ? JSON.parse(raw).code : raw;
}
const core = bundle(process.env.CORE_PLUGIN || "../black4-buzz/plugins/black4/plugin.js");
const app = bundle(process.env.MAP_PLUGIN || "dist/money-map.json");
const react = await build({
  stdin: {contents: 'import React from "react"; import {createRoot} from "react-dom/client"; Object.assign(window,{React,createRoot})', resolveDir: process.cwd()},
  bundle: true, write: false,
});
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
try {
  const page = await browser.newPage({offline: true, viewport: {width:1440,height:900}});
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", e => {errors.push(e.message);console.error(e.message)});
  page.on("request", r => {if (/^https?:/.test(r.url())) errors.push(r.url())});
  await page.addScriptTag({ content: react.outputFiles[0].text });
  await page.evaluate(async ({core,app})=>{
    const load = code => import(URL.createObjectURL(new Blob([code], {type:"text/javascript"})));
    const {createBlack4AppProvider,readAnswer} = await load(core);
    const {apply} = await load(app);
    const permissions = ["money-map:view","money-map:edit"];
    const account = {kind:"customer",email:"alex@example.test",businesses:["Alpine","Birch"].map(businessId=>({businessId, name:businessId, permissions}))};
    let visit, notify, Page, connected = true, provider, reflectChanged;
    const test = window.test = {
      access:"edit", mode:"ok", writes:[], reads:0,
      change(name,mode="ok"){
        test.mode=mode;
        connected=!!name;
        visit={account,current:account.businesses.find(b=>b.businessId===name)};
        notify?.();
      },
      recheck(level){test.access=level;window.dispatchEvent(new Event("focus"))},
      legacy(){provider={attach:()=>{throw Error("unsupported version")}};reflectChanged("black4App")},
    };
    test.change("Alpine");
    const reply=data=>({structuredContent:{data}});
    provider=createBlack4AppProvider({
      isConnected:()=>connected, getState:()=>({account,status:connected?"connected":"signed-out"}),
      getWorkspaceVisit:()=>visit, getGeneration:()=>1,
      subscribeWorkspace:fn=>{notify=fn;return ()=>{notify=null}},
      unwrapAnswer:readAnswer,
      async invokeRequest(method,{name,arguments:args}){
        if(name==="whoami" && test.access==="stall"){ test.polls++;return new Promise(resolve=>test.finish=resolve) }
        if(name==="whoami")return reply({...account,businesses:account.businesses.map(b=>({...b,
          permissions:test.access==="edit"?permissions:test.access==="view"?permissions.slice(0,1):[]}))});
        const id=args.businessId;
        if(name==="update_money_map"){test.writes.push(args);return reply({ok:true})}
        if(name!=="get_money_map")throw Error(name);
        test.reads++;
        if(test.mode==="slow")await new Promise(resolve=>test.release=resolve);
        if(test.mode==="deny")throw Error("Access denied");
        const reqKey=args.mapKey||"primary";
        const primaryTitle=test.mode==="legacy-title"?"Money Map":id+" private map";
        const availableMaps=[
          {mapKey:"primary",title:primaryTitle,revision:4},
          {mapKey:"blueprint",title:id+" v2 blueprint",revision:2}
        ];
        if(reqKey==="blueprint"){
          if(test.mode==="deny-compare")throw Error("Access denied");
          return reply({businessId:test.mode==="wrong"?"wrong":id,mapKey:"blueprint",title:id+" v2 blueprint",
            revision:2,availableMaps,
            nodes:[{id:"bp-router",title:id+" v2 router",laneId:"stage",status:"staged",externalId:"WF-SHARED-1",attributes:{Replaces:"sales"},children:[]},
              {id:"bp-seq",title:"Follow-up sequence",laneId:"stage",status:"staged",children:[]}],
            lanes:[{id:"stage",title:"Staged rollout"}],edges:[{id:"bp-e1",fromNodeId:"bp-router",toNodeId:"bp-seq",label:"Routes",status:"staged"}],notes:[]});
        }
        return reply({businessId:test.mode==="wrong"?"wrong":id,mapKey:"primary",title:primaryTitle,
          revision:4,availableMaps,updatedAt:"2026-04-01T12:00:00Z",
          nodes:[{id:"sales",name:id+" sales",title:id+" sales",laneId:"sales",status:"live",externalId:"WF-SHARED-1",children:[],attributes:{"Path / Orders":1}},
            {id:"ship",title:"Dispatch",laneId:"sales",status:"attention",attributes:{"Path / Orders":2,Owner:"Logistics",Decision:"Check dispatch"}}],
          lanes:[{id:"sales",title:"Operations"}],edges:[{id:"handoff",fromNodeId:"sales",toNodeId:"ship",label:"Order accepted",status:"planned"}],notes:[]});
      }
    });
    const current=provider;
    provider=null;
    test.restart=()=>{provider=current;reflectChanged("black4App")};
    test.remove=()=>{provider=null;reflectChanged("black4App")};
    apply({react:window.React,effect:fn=>fn(),pages:{register:v=>{test.pageTitle=v.title;Page=v.component}},
      reflect:{get:()=>provider},on:(event,fn)=>{if(event==="internal/service")reflectChanged=fn}});
    window.createRoot(document.body.appendChild(document.createElement("div"))).render(window.React.createElement(Page));
  },{core,app});
  const expect = t=>page.getByText(t,{exact:true}).first().waitFor();
  const button = name=>page.getByRole("button",{name,exact:true});
  const absent = async t=>assert.ok(!(await page.locator('body').innerText()).includes(t),t);
  await expect("Black 4 Core required");
  await page.evaluate(()=>test.restart());
  await expect("Alpine private map");
  // A quick drag can move and let go before React applies the moves. The map must
  // keep the last position instead of reading a drag start that is already cleared.
  const dragged = await page.evaluate(async ()=>{
    const canvas=document.querySelector(".mm-world").parentElement;
    const at=()=>{const m=new DOMMatrix(document.querySelector(".mm-world").style.transform);return [Math.round(m.e),Math.round(m.f)]};
    const box=canvas.getBoundingClientRect(), x=box.right-40, y=box.top+40;
    const send=(type,dx,dy)=>canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,button:0,pointerId:1,clientX:x+dx,clientY:y+dy}));
    const settle=()=>new Promise(resolve=>setTimeout(resolve,100));
    canvas.setPointerCapture=()=>{};
    const from=at();
    send("pointerdown",0,0);await settle();
    send("pointermove",-10,5);send("pointermove",-30,15);send("pointermove",-60,25);send("pointerup",-60,25);
    await settle();
    return document.querySelector(".mm-world") ? {from,to:at()} : {from,to:null};
  });
  assert.deepEqual(errors,[],"a quick drag must not crash the map");
  assert.deepEqual(dragged.to,[dragged.from[0]-60,dragged.from[1]+25]);
  await page.setViewportSize({width:920,height:740});
  await page.waitForFunction(()=>document.querySelector(".mm-world")?.style.transform.includes("scale(1)"));
  await page.getByText(/Saved .*Select → for a handoff/).waitFor();
  assert.equal(await button("Inspect handoff to Dispatch").innerText(),"?");
  await button("Inspect handoff to Dispatch").click();
  assert.equal(await button("Inspect handoff to Dispatch").getAttribute("aria-pressed"),"true");
  await page.setViewportSize({width:1440,height:900});
  await expect("Logistics");
  await page.getByRole("tab",{name:/Decisions/}).click();
  await expect("Check dispatch");
  await page.locator(".mm-decision button").click();
  await button("Data health").click();
  await expect("This Core version or account cannot open that section. Check the selected business and access in Core.");
  await button("Notes (0)").click();
  await page.locator("textarea").fill("unsubmitted");
  await page.evaluate(()=>test.change("Birch","deny"));
  await expect("Map unavailable");
  await absent("Alpine");
  await page.evaluate(()=>{test.mode="ok"});
  await button("Retry").click();
  await expect("Birch private map");
  await button("Notes (0)").click();
  assert.equal(await page.locator("textarea").inputValue(),"");
  await page.locator("textarea").fill("test note");
  await button("Save note").click();
  await page.waitForFunction(()=>test.writes.length===1);
  assert.equal(await page.evaluate(()=>test.writes[0].businessId),"Birch");
  assert.equal(await page.evaluate(()=>test.writes[0].expectedRevision),4);
  await page.evaluate(()=>test.recheck("view"));
  await button("Sync connections").waitFor({state:"detached"});
  await expect("View only");
  await absent("Data health");
  await expect("Birch private map");
  await button("Notes (0)").click();
  assert.equal(await page.locator("textarea").count(),0);
  await page.evaluate(()=>test.recheck("off"));
  await expect("Map unavailable");
  await absent("Birch");
  await page.evaluate(()=>{test.access="edit";test.change("Alpine","slow")});
  await page.waitForFunction(()=>!!test.release);
  await page.evaluate(()=>test.change("Birch"));
  await expect("Birch private map");
  await page.evaluate(()=>{test.release();test.mode="deny"});
  await button("Refresh").click();
  await expect("Map unavailable");
  await absent("Alpine");await absent("Birch");
  await page.evaluate(()=>{test.mode="wrong"});
  await button("Retry").click();
  await page.waitForFunction(()=>test.reads>=8);
  await expect("Map unavailable");
  await page.evaluate(()=>test.change("Alpine"));
  await expect("Alpine private map");
  await page.evaluate(()=>test.remove());
  await expect("Black 4 Core required");
  await absent("Alpine");
  await page.evaluate(()=>test.restart());
  await expect("Alpine private map");
  // A slow new view must not retain actions or data for the previous map.
  await page.evaluate(()=>{test.release=null;test.mode="slow"});
  await page.getByLabel("Map view").selectOption("blueprint");
  await page.waitForFunction(()=>!!test.release);
  await absent("Alpine sales");
  await absent("Sync connections");
  await page.evaluate(()=>{test.mode="ok";test.release()});
  await expect("Alpine v2 blueprint");
  await page.getByLabel("Map view").selectOption("primary");
  await expect("Alpine private map");
  // Multi-view switching & Side-by-side compare
  await page.getByLabel("Map view").selectOption("blueprint");
  await expect("Alpine v2 blueprint");
  await page.getByLabel("Map view").selectOption("primary");
  await expect("Alpine private map");
  await button("Side by side").click();
  await expect("Side-by-side compare");
  await expect("Alpine v2 router");
  await page.locator(".mm-compare-pane").first().getByText("Alpine sales",{exact:true}).click();
  await expect("Related on Alpine v2 blueprint");
  await page.locator(".mm-compare-pane").nth(1).getByText("Follow-up sequence",{exact:true}).click();
  await button("Notes (0)").click();
  await page.locator("textarea").fill("blueprint compare note");
  await button("Save note").click();
  await page.waitForFunction(()=>test.writes.length===2);
  assert.equal(await page.evaluate(()=>test.writes[1].mapKey),"blueprint");
  assert.equal(await page.evaluate(()=>test.writes[1].expectedRevision),2);
  await button("Swap").click();
  assert.equal(await page.getByLabel("Left map view").inputValue(),"blueprint");
  assert.equal(await page.getByLabel("Right map view").inputValue(),"primary");
  await button("Single view").click();
  await expect("Alpine v2 blueprint");
  await page.getByLabel("Map view").selectOption("primary");
  await expect("Alpine private map");
  assert.equal(await page.evaluate(()=>test.pageTitle),"Business Map");
  await page.evaluate(()=>test.change("Birch","legacy-title"));
  await page.locator(".mm-title").filter({hasText:/^Business Map$/}).waitFor();
  await absent("Money Map");
  assert.equal(await page.evaluate(()=>test.writes.length),2);
  await page.evaluate(()=>test.change("Alpine"));
  await expect("Alpine private map");
  await page.clock.install();
  await page.evaluate(()=>{test.polls=0;test.recheck("stall");test.recheck("stall")});
  assert.equal(await page.evaluate(()=>test.polls),1);
  await page.clock.fastForward(10100);
  await expect("Map unavailable");
  await absent("Alpine");
  await page.evaluate(()=>test.change(null));
  await expect("Sign in to Black 4");
  await absent("Alpine");
  await page.evaluate(()=>test.legacy());
  await expect("Update Black 4 Core");
  assert.deepEqual(errors,[]);
  console.log("Paired map passed switching, denial, retry, draft isolation, edit, downgrade, revocation, late response, wrong business, sign-out and old Core.");
} finally { await browser.close() }

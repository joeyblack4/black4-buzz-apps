import {test} from "node:test";
import assert from "node:assert/strict";
import {planInspector} from "../scripts/plan-inspector.mjs";
const scope={businessId:"example",mapKey:"primary"};
const step={id:"a",tool:"crm",connectionId:"account",laneId:"a",title:"Leads"};
const map={...scope,revision:2,notes:[{text:"Manual"}],nodes:[{...step,attributes:{Owner:"Sales"},children:[{id:"old"}]}],
  edges:[],lanes:[{id:"a"}],availableConnections:[{connector:"crm",connectionId:"account"}]};
const plan={...scope,expectedRevision:2,nodes:[{id:"a",children:[{id:"new",externalId:"123"}]},{...step,id:"b",title:"Response"}],
  edges:[{id:"link",fromNodeId:"a",toNodeId:"b",summary:"Check replies"}],paths:{Sales:["a","b"]}};
test("replay preserves notes, manual fields and unrelated records",()=>{
  const {write}=planInspector(map,plan);
  assert.equal(write.nodes[0].children.length,2);
  assert.equal(write.nodes[0].attributes.Owner,"Sales");
  assert.equal(write.notes,undefined);
  assert.equal(planInspector({...map,...write},plan).write,null);
  assert.equal(map.nodes[0].children.length,1);
});
test("reject stale, cross-business, wrong-account, duplicate and broken plans",()=>{
  for(const patch of [{expectedRevision:1},{businessId:"other"},{edges:[]},{nodes:[step,step]},
    {nodes:[{...step,connectionId:"other"}]},{nodes:[{...step,id:"b",connectionId:"other"}]}]){
    assert.throws(()=>planInspector(map,{...plan,...patch}));
  }
});

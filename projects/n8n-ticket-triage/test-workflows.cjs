const assert=require("node:assert/strict");
const offline=require("./offline-demo.json"), ai=require("./local-ai.json");
const run=(w,name,items=[],lookups={})=>new Function("$input","$",w.nodes.find(n=>n.name===name).parameters.jsCode)({all:()=>items,first:()=>items[0]},n=>({first:()=>lookups[n]}));
for(const w of [offline,ai]){
  assert.equal(w.active,false);
  for(let i=0;i<w.nodes.length-1;i++) assert.equal(w.connections[w.nodes[i].name].main[0][0].node,w.nodes[i+1].name);
}
const ticket=run(offline,"Sample Ticket");
const result=run(offline,"Validate & Triage",ticket)[0].json;
assert.equal(result.category,"billing"); assert.equal(result.priority,"high"); assert.equal(result.requiresHumanReview,true);
for(const [message,category,priority] of [["Login locked out","account","high"],["Page crashes","technical","normal"],["How can I contact you?","general","normal"]]){
 const r=run(offline,"Validate & Triage",[{json:{ticketId:"T-2",message}}])[0].json;
 assert.equal(r.category,category); assert.equal(r.priority,priority);
}
for(const name of ["Validate & Triage","Prepare Request"]){
 const w=name==="Prepare Request"?ai:offline;
 assert.throws(()=>run(w,name,[{json:{ticketId:"x",message:""}}]));
 assert.throws(()=>run(w,name,[]));
}
const prepared=run(ai,"Prepare Request",ticket)[0];
assert.equal(prepared.json.request.stream,false); assert.equal(prepared.json.request.messages[1].role,"user");
const valid={category:"billing",priority:"high",summary:"Duplicate charge",draft:"Thanks for reporting this. The team will review it."};
const parse=(content)=>run(ai,"Validate AI Draft",[{json:{message:{content}}}],{"Prepare Request":prepared});
assert.equal(parse(JSON.stringify(valid))[0].json.requiresHumanReview,true);
assert.equal(parse(JSON.stringify(valid))[0].json.ticketId,"DEMO-001");
assert.throws(()=>parse("bad JSON"));
assert.throws(()=>parse(JSON.stringify({...valid,category:"invalid"})));
assert.throws(()=>parse(JSON.stringify({...valid,draft:""})));
console.log("PASS: workflow graph, sample, category/priority rules, input validation, request construction, valid and invalid model responses");

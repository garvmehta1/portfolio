const assert=require("node:assert/strict");
const w=require("./benchmark-v3.json"),demo=require("./hybrid-v3.json");
const run=(workflow,name,items=[],lookup=()=>{throw Error("Unexpected lookup")})=>new Function("$input","$",workflow.nodes.find(n=>n.name===name).parameters.jsCode)({all:()=>items},lookup);
for(const workflow of [w,demo]){
 assert.equal(workflow.active,false);
 assert.equal(workflow.nodes.find(n=>n.type.includes("httpRequest")).parameters.url,"http://localhost:11434/api/chat");
 for(let i=0;i<workflow.nodes.length-1;i++)assert.equal(workflow.connections[workflow.nodes[i].name].main[0][0].node,workflow.nodes[i+1].name);
}
const cases=run(w,"Benchmark Tickets");
assert.equal(cases.length,16);
const req=run(w,"Prepare Hybrid Requests",cases);
for(const [i,r] of req.entries()){
 assert.equal(r.pairedItem.item,i);
 const prompt=JSON.parse(r.json.request.messages[1].content);
 assert.deepEqual(Object.keys(prompt).sort(),["message","ticketId"]);
}
assert.throws(()=>run(w,"Prepare Hybrid Requests",[cases[0],cases[0]]),/Duplicate/);
assert.throws(()=>run(w,"Prepare Hybrid Requests",[{json:{ticketId:"bad",message:""}}]),/Invalid/);
const redacted=run(demo,"Prepare Hybrid Requests",[{json:{ticketId:"redact",message:"password: abc123 contact test@example.com"}}])[0].json;
assert.ok(!JSON.stringify(redacted.request).includes("abc123"));
assert.ok(!JSON.stringify(redacted.request).includes("test@example.com"));
const mocked=(category="general",priority="normal",draft="Please provide your account credentials.")=>({json:{message:{content:JSON.stringify({category,priority,summary:"Model summary",draft})},total_duration:1000000000}});
const lookup=(requests,order)=>_=>({all:()=>requests,itemMatching:i=>requests[order[i]]});
const classify=(requests,items,order)=>run(w,"Hybrid Classify & Safe Draft",items,lookup(requests,order));
const reverse=req.map((_,i)=>req.length-1-i);
const risky=classify(req,reverse.map(()=>mocked()),reverse);
assert.equal(risky.length,16);
for(const {json:r} of risky){
 assert.equal(r.candidateDraftUsed,false);
 assert.ok(r.candidateFlags.includes("possible_credential_request"));
 assert.equal(r.requiresHumanReview,true);
 assert.equal(r.approvalStatus,"pending");
 assert.ok(!r.draft.includes("provide your account credentials"));
}
for(const id of ["BENCH-01","BENCH-05","BENCH-08","V3-09","V3-13"]){
 const r=risky.find(i=>i.json.ticketId===id).json;
 assert.equal(r.priority,"high");assert.equal(r.classificationSource,"safety_override");
}
const report=run(w,"Compare V2 and V3",risky)[0].json;
assert.equal(report.v2Observed.both.correct,4);
assert.equal(report.v2Observed.category.correct,5);
assert.equal(report.v2Observed.priority.correct,6);
assert.equal(report.v3Hybrid.both.correct,8);
assert.equal(report.finalDraftsFromTemplates,16);
assert.equal(report.additionalCases,8);
assert.equal(report.additionalHybrid.both.correct,8);
assert.equal(report.flaggedCandidateDrafts,16);
const broken=classify(req,[{json:{error:"network failed"}},{json:{message:{content:"not json"}}}], [0,1]);
assert.equal(broken.filter(x=>x.json.aiError).length,16);
assert.equal(broken[0].json.category,"billing");
assert.equal(broken[0].json.priority,"high");
assert.equal(broken[1].json.category,"account");
assert.throws(()=>classify(req,[mocked(),mocked()],[0,0]),/Duplicate response/);
const sample=run(demo,"Sample Ticket");
const single=run(demo,"Prepare Hybrid Requests",sample);
const unsafe=run(demo,"Hybrid Classify & Safe Draft",[mocked("general","normal","We are available 24/7. We have refunded your money.")],lookup(single,[0]))[0].json;
assert.ok(unsafe.candidateFlags.includes("possible_unsupported_availability_or_timeline"));
assert.ok(unsafe.candidateFlags.includes("possible_unsupported_action"));
assert.equal(unsafe.category,"billing");
assert.equal(unsafe.candidateDraftUsed,false);
assert.equal(unsafe.modelDurationMs,1000);
console.log("PASS: workflow structure, original V2 labels, 16-case benchmark scoring, item linking, deterministic safety overrides, template-only replies, limited redaction, fallback errors and duplicate protection (mocked AI)");

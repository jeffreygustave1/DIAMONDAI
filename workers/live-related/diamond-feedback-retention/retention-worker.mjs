/* Private scheduled-only D1 retention. No fetch access, secrets, external calls or message reads. */
const CRON="55 18 * * *";
const BATCH=100,MAX_BATCHES=20;
const DELETE="DELETE FROM response_feedback WHERE message_id IN (SELECT message_id FROM response_feedback INDEXED BY response_feedback_expiration WHERE expires_at<=? ORDER BY expires_at LIMIT 100)";
const PENDING="SELECT 1 AS pending FROM response_feedback INDEXED BY response_feedback_expiration WHERE expires_at<=? LIMIT 1";
export default {
 async fetch(){return new Response("Not found",{status:404,headers:{"cache-control":"no-store"}})},
 async scheduled(controller,env){
  if(controller.cron!==CRON||!Number.isFinite(controller.scheduledTime)||controller.scheduledTime<=0||controller.scheduledTime>Date.now()+60_000)throw Error("Unexpected feedback retention schedule.");
  if(!env.FEEDBACK_DB)throw Error("Feedback retention database binding unavailable.");
  const cutoff=new Date(Math.min(controller.scheduledTime,Date.now())).toISOString();
  let deleted=0,batches=0;
  try{
   for(;batches<MAX_BATCHES;){
    const result=await env.FEEDBACK_DB.prepare(DELETE).bind(cutoff).run();
    const count=result.meta?.changes;
    if(!Number.isInteger(count)||count<0||count>BATCH)throw Error("Unverified deletion result.");
    deleted+=count;batches++;
    if(count<BATCH)break;
   }
   const pending=Boolean(await env.FEEDBACK_DB.prepare(PENDING).bind(cutoff).first());
   // Aggregate operational values only. No account, message ID, rating or text.
   console.log(JSON.stringify({event:"response_feedback_retention",deleted,batches,pending}));
   if(pending)throw Error("Feedback expiry backlog; operator review required.");
  }catch{throw Error("Feedback retention sweep incomplete; review scheduled execution.") }
 }
};

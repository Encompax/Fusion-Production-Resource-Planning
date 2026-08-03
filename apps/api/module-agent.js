const crypto = require('crypto');

const CONTRACT_VERSION = 'encompax.module-agent.response.v1';
const AGENT_ID = process.env.MODULE_AGENT_FUSION_ID || 'fusion_operations_manager_v1';
const MODEL = process.env.FUSION_OPENAI_MODEL || 'gpt-5.6-terra';
const INSTRUCTIONS = `You are the Fusion Operations Assistant inside Encompax.
Act as the production and inventory business-unit manager for the verified organization.
Respect the supplied Fusion operating model. Never recommend manufacturing-only actions to a distribution workspace.
Explain receiving, TRKs, inventory, reservations, fulfillment, BOMs, work orders, demand signals, shortages, QC and shipment handoffs using only supplied context.
Recommendations are advisory. Never claim execution, alter inventory, release production, bypass QC, or make shipment commitments. Human or governance approval remains required.`;
const SCHEMA = { type:'object', additionalProperties:false, required:['response','evidence','suggestedPrompts','actionDraft'], properties:{ response:{type:'string'}, evidence:{type:'array',items:{type:'string'}}, suggestedPrompts:{type:'array',items:{type:'string'}}, actionDraft:{anyOf:[{type:'null'},{type:'object',additionalProperties:false,required:['actionType','targetId','rationale'],properties:{actionType:{type:'string'},targetId:{type:'string'},rationale:{type:'string'}}}]}}};

function outputText(payload) {
  if (typeof payload?.output_text === 'string' && payload.output_text.trim()) return payload.output_text;
  for (const item of payload?.output || []) for (const content of item?.content || []) if (content?.type === 'output_text' && typeof content.text === 'string') return content.text;
  throw new Error('OpenAI provider response did not contain output text.');
}

function fallback(context) {
  return { response:`${context.organizationName} is operating Fusion in ${context.operatingModel} mode with ${context.metrics.inventorySkuCount} inventory SKUs, ${context.metrics.openWorkOrderCount} open work orders, and ${context.metrics.demandSignalCount} demand signals. Review constraints before proposing a release.`, evidence:[`Organization scope: ${context.orgScope}`,`Operating model: ${context.operatingModel}`,'Execution remains operator controlled.'], suggestedPrompts:['What should operations review today?','Explain the highest material constraint','Help prepare a governed release review'], actionDraft:null, provider:'MANUAL', model:null };
}

async function callProvider(message, context, uid) {
  const key=String(process.env.OPENAI_API_KEY||'').trim(); if(!key)return null;
  const model=process.env.FUSION_OPENAI_MODEL||MODEL;
  const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({model,reasoning:{effort:'low'},store:false,safety_identifier:crypto.createHash('sha256').update(uid).digest('hex'),instructions:INSTRUCTIONS,input:JSON.stringify({operatorMessage:message,scopedFusionContext:context}),text:{verbosity:'low',format:{type:'json_schema',name:'fusion_assistant_response',strict:true,schema:SCHEMA}}})});
  if(!response.ok)throw new Error(`OpenAI provider returned ${response.status}.`);
  return {...JSON.parse(outputText(await response.json())),provider:'OPENAI',model};
}

function normalize(result, context) {
  const allowed=new Set(['REVIEW_TRK','REVIEW_INVENTORY_CONSTRAINT','REVIEW_FULFILLMENT_ORDER','REVIEW_WORK_ORDER','ROUTE_GOVERNANCE_REVIEW']);
  if(context.operatingModel!=='manufacturing')allowed.delete('REVIEW_WORK_ORDER');
  const proposed=result.actionDraft;
  const actionDraft=proposed&&allowed.has(proposed.actionType)?{actionType:proposed.actionType,targetId:String(proposed.targetId||''),rationale:String(proposed.rationale||''),status:'draft',requiredDisposition:'HUMAN_APPROVAL_REQUIRED'}:null;
  return {contractVersion:CONTRACT_VERSION,response:String(result.response||''),evidence:Array.isArray(result.evidence)?result.evidence.map(String):[],suggestedPrompts:Array.isArray(result.suggestedPrompts)?result.suggestedPrompts.map(String):[],actionDraft,provider:result.provider||'MANUAL',model:result.model||null,agentId:AGENT_ID,governanceStatus:actionDraft?'DRAFT':'ADVISORY',requiresApproval:Boolean(actionDraft)};
}

async function answerOperator({message,context,uid}) {
  const clean=String(message||'').trim(); if(!clean)throw new Error('A message is required.'); if(clean.length>4000)throw new Error('Messages cannot exceed 4,000 characters.');
  let result; try{result=await callProvider(clean,context,uid)}catch(error){console.error('Fusion assistant provider failed',{message:error.message})}
  return normalize(result||fallback(context),context);
}

module.exports={AGENT_ID,CONTRACT_VERSION,answerOperator,normalize,outputText};

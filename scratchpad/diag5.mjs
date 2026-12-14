import dotenv from 'dotenv';
dotenv.config();
const fs = await import('fs');
const key = process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY;
const base = (process.env.OPENAI_BASE_URL || 'https://openrouter.ai').replace(/\/+$/, '');
let endpoint = base + '/api/v1/chat/completions';
const text = fs.readFileSync('scratchpad/test_input.txt','utf8').trim();
const system = 'You are RIVAL.AI document understanding engine for NITREP. Return only valid JSON.';
const userPrompt = 'Understand the following operational report and return ONLY valid JSON.\nREPORT:\n"""' + text + '"""';

const variants = [
  {label:'enabled_false', body:{reasoning:{enabled:false}}},
  {label:'exclude_true', body:{reasoning:{exclude:true}}},
  {label:'effort_none', body:{reasoning_effort:'none'}},
  {label:'max_tokens_0', body:{reasoning:{max_tokens:0}}},
];
for (const v of variants) {
  const body = Object.assign({
    model:'openrouter/auto',
    messages:[{role:'system',content:system},{role:'user',content:userPrompt}],
    max_tokens:4096,
    temperature:0,
    response_format:{type:'json_object'}
  }, v.body);
  const t0=Date.now();
  const resp=await fetch(endpoint,{method:'POST',headers:{'Authorization':'Bearer '+key,'Content-Type':'application/json','X-Title':'NITREP'},body:JSON.stringify(body)});
  const ms=Date.now()-t0;
  const raw=await resp.text();
  let data; try{data=JSON.parse(raw);}catch(e){console.log(v.label,'parse fail',e.message);continue;}
  const choice=data.choices?.[0];
  const content=choice?.message?.content;
  console.log(`${v.label}: status=${resp.status} latency=${ms} finish=${choice?.finish_reason} completion=${data.usage?.completion_tokens} reasoning=${data.usage?.completion_tokens_details?.reasoning_tokens} contentLen=${content?.length??0}`);
}
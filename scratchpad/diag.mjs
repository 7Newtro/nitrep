import dotenv from 'dotenv';
dotenv.config();
const fs = await import('fs');
const key = process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY;
const base = (process.env.OPENAI_BASE_URL || 'https://openrouter.ai').replace(/\/+$/, '');
let endpoint;
if (/\/v1$/i.test(base) || /\/api\/v1$/i.test(base)) endpoint = base + '/chat/completions';
else if (/\/api$/i.test(base)) endpoint = base + '/v1/chat/completions';
else endpoint = base + '/api/v1/chat/completions';

const text = fs.readFileSync('scratchpad/test_input.txt','utf8').trim();
console.log('input chars', text.length);

const system = 'You are RIVAL.AI document understanding engine for NITREP. Return only valid JSON.';
const user = 'Understand the following operational report and return ONLY valid JSON.\nREPORT:\n"""' + text + '"""';

const body = {
  model: process.env.OPENROUTER_MODEL || process.env.OPENAI_MODEL || 'openrouter/auto',
  messages: [{role:'system',content:system},{role:'user',content:user}],
  max_tokens: 4096,
  temperature: 0,
  response_format: {type:'json_object'}
};

const t0 = Date.now();
const resp = await fetch(endpoint, {
  method:'POST',
  headers: {'Authorization':'Bearer '+key,'Content-Type':'application/json','X-Title':'NITREP'},
  body: JSON.stringify(body)
});
const ms = Date.now()-t0;
console.log('HTTP status', resp.status, 'latency', ms, 'ms');
const raw = await resp.text();
console.log('raw length', raw.length);
fs.writeFileSync('scratchpad/raw_response.txt', raw);
let data;
try { data = JSON.parse(raw); } catch(e){ console.log('JSON parse failed:', e.message); console.log(raw.slice(0,2000)); process.exit(0); }
console.log('top keys', Object.keys(data));
console.log('model', data.model);
console.log('usage', JSON.stringify(data.usage));
const choice = data.choices?.[0];
console.log('finish_reason', choice?.finish_reason);
console.log('message keys', Object.keys(choice?.message||{}));
const content = choice?.message?.content;
console.log('content type', typeof content, 'length', content?.length);
console.log('content preview:', String(content).slice(0,500));
if (choice?.message?.refusal) console.log('REFUSAL:', choice.message.refusal);
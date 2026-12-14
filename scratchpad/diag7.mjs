import dotenv from 'dotenv';
dotenv.config();
const fs = await import('fs');
const key = process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY;
const base = (process.env.OPENAI_BASE_URL || 'https://openrouter.ai').replace(/\/+$/, '');
let endpoint = base + '/api/v1/chat/completions';
const text = fs.readFileSync('scratchpad/test_input.txt','utf8').trim();
const fullSystem = `You are RIVAL.AI document understanding engine for NITREP. Return only valid JSON. Do not include reasoning or explanations.`;
const schema = `{"documentType":"string","documentTitleOriginal":"string","documentLanguage":"string","metadata":{"site":"string"},"commonSections":{"findings":["string"]},"dynamicSections":[{"sectionId":"string","sectionType":"string","originalTitle":"string","normalizedTitle":"string","items":[{"itemId":"string","originalLabel":"string","normalizedLabel":"string","extractedValue":"any","unit":"string or null","sourceText":"string","confidence":0.0,"validationStatus":"VALID"}],"observations":["string"],"sourceText":"string","confidence":0.0,"unresolvedFields":["string"]}],"entities":[{"name":"string","type":"string"}],"measurements":[{"name":"string","value":"number or string","unit":"string"}],"operationalStates":[{"subject":"string","state":"string"}],"unresolvedItems":["string"],"conflicts":["string"]}`;
const userPrompt = `Understand the following operational report and return ONLY valid JSON with this schema:
${schema}
Preserve original facts. Mark ambiguous unresolved. Do not invent facts.

REPORT:
"""${text}"""`;

for (const mt of [8192, 12288]) {
  const body = {model:'openrouter/auto', messages:[{role:'system',content:fullSystem},{role:'user',content:userPrompt}], max_tokens:mt, temperature:0, response_format:{type:'json_object'}};
  const t0=Date.now();
  const resp=await fetch(endpoint,{method:'POST',headers:{'Authorization':'Bearer '+key,'Content-Type':'application/json','X-Title':'NITREP'},body:JSON.stringify(body)});
  const ms=Date.now()-t0;
  const raw=await resp.text();
  let data; try{data=JSON.parse(raw);}catch(e){console.log('parse fail',e.message);continue;}
  const choice=data.choices?.[0];
  const content=choice?.message?.content;
  console.log(`maxTokens=${mt} status=${resp.status} latency=${ms} finish=${choice?.finish_reason} completion=${data.usage?.completion_tokens} reasoning=${data.usage?.completion_tokens_details?.reasoning_tokens} contentLen=${content?.length??0}`);
  if (content) { try{JSON.parse(content); console.log('  JSON OK');}catch(e){console.log('  JSON FAIL:',e.message);} }
}
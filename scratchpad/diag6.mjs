import dotenv from 'dotenv';
dotenv.config();
const fs = await import('fs');
const key = process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY;
const base = (process.env.OPENAI_BASE_URL || 'https://openrouter.ai').replace(/\/+$/, '');
let endpoint = base + '/api/v1/chat/completions';
const text = fs.readFileSync('scratchpad/test_input.txt','utf8').trim();

// Replicate dashboardMapOperational user prompt (shortened)
const system = `Anda adalah RIVAL.AI, asisten analis operasional NITREP. TUGAS KHUSUS: dashboard_mapping. Analisis teks laporan operasional dan petakan informasi yang ditemukan ke field dashboard NITREP yang sudah ada. Output HANYA JSON valid.`;
const user = `Petakan laporan berikut ke field dashboard NITREP. Kembalikan HANYA JSON valid.
LAPORAN:
"""${text}"""`;

for (const mt of [8192, 16384]) {
  const body = {model:'openrouter/auto', messages:[{role:'system',content:system},{role:'user',content:user}], max_tokens:mt, temperature:0, response_format:{type:'json_object'}};
  const t0=Date.now();
  const resp=await fetch(endpoint,{method:'POST',headers:{'Authorization':'Bearer '+key,'Content-Type':'application/json','X-Title':'NITREP'},body:JSON.stringify(body)});
  const ms=Date.now()-t0;
  const raw=await resp.text();
  let data; try{data=JSON.parse(raw);}catch(e){console.log('parse fail');continue;}
  const choice=data.choices?.[0];
  const content=choice?.message?.content;
  console.log(`maxTokens=${mt} status=${resp.status} latency=${ms} finish=${choice?.finish_reason} completion=${data.usage?.completion_tokens} reasoning=${data.usage?.completion_tokens_details?.reasoning_tokens} contentLen=${content?.length??0}`);
  if (content) { try{JSON.parse(content); console.log('  JSON OK');}catch(e){console.log('  JSON FAIL:',e.message);} }
}
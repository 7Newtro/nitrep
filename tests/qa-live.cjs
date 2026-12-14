const http = require('http');
function post(path, body) { return new Promise((resolve) => {
  const data = JSON.stringify(body);
  const req = http.request({ hostname:'localhost', port:3000, path, method:'POST', headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)} }, (res) => {
    let buf=''; res.on('data', d=>buf+=d); res.on('end', ()=> resolve({status:res.statusCode, body:buf}));
  });
  req.on('error', e=>resolve({status:0,error:e.message}));
  req.write(data); req.end();
}); }
function get(path){ return new Promise((resolve)=>{ http.get('http://localhost:3000'+path,(res)=>{let buf='';res.on('data',d=>buf+=d);res.on('end',()=>resolve({status:res.statusCode,body:buf}));}).on('error',e=>resolve({status:0,error:e.message}));}); }

(async () => {
  console.log('=== OpenRouter status ===');
  const st = await get('/api/openrouter/status');
  console.log(st.status, st.body.slice(0,200));

  const canonical = {
    identity: { reportId:'QA-1', templateId:'TPL_DAILY_SITE_PATROL', templateVersion:'1.0.0', reportType:'DAILY_SITE_PATROL', reportTitle:'Daily Site Patrol Report', reportCategory:'DAILY_SITE_PATROL', createdAt:new Date().toISOString(), modifiedAt:new Date().toISOString(), lifecycle:'VALIDATED' },
    metadata: { site:'CLS Manado', location:'CLS Manado', date:'2026-12-14', time:'08:00', weather:'CERAH', personnel:['Operator A'], shift:'Pagi' },
    activity: { description:'Patroli rutin area CLS.' },
    findings: [{ id:'F-1', item:'BMH', observation:'Kondisi normal', status:'NORMAL' }],
    technicalMeasurements: { 'BMH_TEMP': 23 },
    operationalStatus: 'NORMAL',
    actions: ['Monitoring'],
    recommendations: ['Lanjutkan'],
    attachments: [],
    sourceProvenance: 'MANUAL',
    validation: { valid:true, missingFields:[], errors:[] },
    aiGenerated: false,
    auditHistory: []
  };

  console.log('=== Generate report (live) ===');
  const gen = await post('/api/report/generate', { canonical });
  console.log('status', gen.status);
  let data; try { data = JSON.parse(gen.body); } catch { data = null; }
  console.log('isAiGenerated', data?.isAiGenerated, 'model', data?.model);
  console.log('narrative title', data?.narrative?.title);
  console.log('summary', (data?.narrative?.summary||'').slice(0,200));
  // fact check
  const wa = data?.narrative?.summary || '';
  console.log('contains 23?', wa.includes('23'));
  console.log('contains CLS Manado?', wa.includes('Manado'));
})();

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
  const baseReport = (id) => ({
    identity: { reportId:id, templateId:'TPL_DAILY_SITE_PATROL', templateVersion:'1.0.0', reportType:'DAILY_SITE_PATROL', reportTitle:'Daily Site Patrol Report', reportCategory:'DAILY_SITE_PATROL', createdAt:new Date().toISOString(), modifiedAt:new Date().toISOString(), lifecycle:'DRAFT' },
    metadata: { site:'CLS Manado', location:'CLS Manado', date:'2026-12-14', time:'08:00', personnel:['Operator A'] },
    activity: { description:'Patroli.' },
    findings: [],
    technicalMeasurements: {},
    operationalStatus: 'NORMAL',
    actions: [],
    recommendations: [],
    attachments: [],
    sourceProvenance: 'MANUAL',
    validation: { valid:true, missingFields:[], errors:[] },
    aiGenerated: false,
    auditHistory: []
  });

  console.log('=== Create ===');
  const c1 = await post('/api/reports', { report: baseReport('QA-STORE-1') });
  console.log(c1.status, c1.body);

  console.log('=== Duplicate ID (upsert) ===');
  const c2 = await post('/api/reports', { report: baseReport('QA-STORE-1') });
  console.log(c2.status, c2.body);

  console.log('=== Read list ===');
  const list = await get('/api/reports');
  console.log(list.status, list.body.slice(0,300));

  console.log('=== Read single ===');
  const single = await get('/api/reports/QA-STORE-1');
  console.log(single.status, single.body.slice(0,120));

  console.log('=== Invalid payload ===');
  const inv = await post('/api/reports', { foo: 'bar' });
  console.log(inv.status, inv.body);

  console.log('=== Missing report (404) ===');
  const miss = await get('/api/reports/NOPE-999');
  console.log(miss.status, miss.body);

  console.log('=== Concurrent writes ===');
  const tasks = Array.from({length:5}, (_,i) => post('/api/reports', { report: baseReport('QA-CONC-'+i) }));
  const res = await Promise.all(tasks);
  console.log(res.map(r=>r.status).join(','));
  const list2 = await get('/api/reports');
  const parsed = JSON.parse(list2.body);
  console.log('total after concurrent:', parsed.reports.length);
})();

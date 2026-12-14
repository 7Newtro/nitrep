import { clearContributionsForTests, recordContribution, listContributions, getContribution, updateContributionValidation, incrementReuse, recordUserFeedback } from '../server/aiContributionRegistry';

let pass = 0; let fail = 0;
function ok(name: string, cond: boolean): void {
  if (cond) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name}`); }
}

clearContributionsForTests();

console.log('# Contribution registry');
const id = recordContribution({
  provider: 'openrouter',
  model: 'openrouter/auto',
  rawResponse: 'secret sk-ABCDEF1234567890 leaked',
  structuredResponse: { reply: 'hi' },
  tokenUsage: { prompt: 10, completion: 5, total: 15 },
  latencyMs: 120,
  processingStatus: 'success'
});
ok('record returns id', typeof id === 'string' && id.startsWith('AIC-'));
const entry = getContribution(id);
ok('get works', !!entry && entry.model === 'openrouter/auto');
ok('token usage stored', entry?.tokenUsage?.total === 15);
ok('latency stored', entry?.latencyMs === 120);
ok('secret redacted in snippet', !String(entry?.rawSnippet).includes('sk-ABCDEF1234567890'));
ok('reuseCount 0', entry?.reuseCount === 0);

// failure recording
const fid = recordContribution({ provider: 'openrouter', model: 'm', processingStatus: 'failure', errorInfo: 'timeout', latencyMs: 5000 });
ok('failure recorded', getContribution(fid)?.processingStatus === 'failure');

// list filter
ok('list all >=2', listContributions().length >= 2);
ok('filter success', listContributions({ status: 'success' }).every(e => e.processingStatus === 'success'));

// validation
ok('validate accepted', updateContributionValidation(id, 'accepted') === true);
ok('validation status updated', getContribution(id)?.validationStatus === 'accepted');

// reuse
ok('increment reuse', incrementReuse(id) === true && getContribution(id)?.reuseCount === 1);

// feedback
ok('feedback recorded', recordUserFeedback(id, 'helpful') === true && getContribution(id)?.userFeedback === 'helpful');

// missing
ok('get missing undefined', getContribution('NOPE') === undefined);

clearContributionsForTests();

console.log('');
console.log(`RESULT: ${pass} PASS / ${fail} FAIL`);
process.exit(fail === 0 ? 0 : 1);

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadAnalysis } from './verify-analysis.mjs';
const snapshot = JSON.parse(await readFile('work/coverage-validation/aliyun-run.json','utf8'));
const run = snapshot.runs.find(item => item.company === '阿里云' && item.jobTitle === '产品经理' && item.analysis && item.retrieval?.posts);
const saved = JSON.parse(await readFile('work/full-normalization-alibaba-validation.json','utf8'));
if (!run || !saved.analysis) throw Error('missing cached Alibaba analysis');
const { validatePosts } = await loadAnalysis();
const presentation = await import(pathToFileURL(resolve('work/analysis-runtime/app/api/research/presentation.mjs')).href);
const { structuredCall } = await import(pathToFileURL(resolve('work/analysis-runtime/app/api/llm.mjs')).href);
const posts = validatePosts(run.retrieval.posts);
if (!posts) throw Error('invalid cached posts');
const analysis = JSON.parse(JSON.stringify(saved.analysis));
for (const item of analysis.post_analyses) {
  delete item.presentation_rule_version; delete item.presentation_status; delete item.presentation_error_code; delete item.source_experience;
}
let calls = 0;
const started = Date.now();
const result = await presentation.enrichOverview({ company: run.company, jobTitle: run.jobTitle }, posts, analysis, undefined, async (...args) => { calls++; return structuredCall(...args); });
const processed = analysis.post_analyses.filter(item => item.questions?.length).reduce((n,item)=>n+item.questions.length,0);
const failed = result.post_analyses.filter(item => item.questions?.length && item.presentation_status !== 'success').map(item => ({post_key:item.post_key,error:item.presentation_error_code}));
const allQuestions = result.post_analyses.flatMap(item => item.questions || []);
const ids = allQuestions.map(q=>q.id);
const duplicates = ids.filter((id,i)=>ids.indexOf(id)!==i);
const missingFields = allQuestions.filter(q => !q.id || !q.normalized_question || !q.relevance || !q.preparation_relevance || !q.preparation_family || !q.relevance_reason);
console.log(JSON.stringify({questions_processed:processed,maas_calls_before:8,maas_calls_after:calls,failed_or_missing_questions:failed,duplicated_questions:new Set(duplicates).size,presentation_wall_clock_ms:Date.now()-started,required_output_fields_missing:missingFields.length,presentation_status:result.presentation_status},null,2));



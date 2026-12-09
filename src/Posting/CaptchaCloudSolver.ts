import CrossOrigin from "../platform/CrossOrigin";
import Notice from "../classes/Notice";
import { parseAnswer, parseServerConfidence, parseSolverNotice, parseTaskConfidence, solverNoticeText } from "./CaptchaSolverLogic";
import type { SolveResult } from "./CaptchaBrowserSolver";
import CaptchaCloudReport from "./CaptchaCloudReport";

export const CLOUD_SOLVER_URL = 'https://solve.4chan-next.com/solve';
const TIMEOUT_MS = 20000;
const CLOUD_MODEL_URL = 'https://solve.4chan-next.com/model';

export async function cloudModelName(): Promise<string> {
  try {
    const req = await CrossOrigin.ajaxPromise(CLOUD_MODEL_URL, { responseType: 'text', timeout: 8000 });
    if (req.status !== 200) { return ''; }
    const name = JSON.parse(String(req.response ?? '')).name;
    return typeof name === 'string' ? name.trim().slice(0, 40) : '';
  } catch {
    return '';
  }
}

export async function cloudSolveTasks(challenge: {tasks?: any[]}): Promise<SolveResult> { // loose: vendor TCaptcha task objects
  const tasks = challenge?.tasks;
  if (!tasks?.length) { throw new Error('No captcha tasks to solve'); }
  const req = await CrossOrigin.ajaxPromise(CLOUD_SOLVER_URL, {
    method: 'POST',
    body: JSON.stringify({ challenge, page: CaptchaCloudReport.currentPage() }),
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    responseType: 'text',
    timeout: TIMEOUT_MS,
  });
  const notice = parseSolverNotice(req.getResponseHeader('X-Solver-Notice'), req.getResponseHeader('X-Solver-Notice-Kind'), req.getResponseHeader('X-Solver-Until'));
  if (notice && req.status !== 200) { throw new Error(solverNoticeText(notice)); }
  if (req.status === 429) { throw new Error('Cloud solver is busy for you right now, try again in a minute'); }
  if (req.status === 503) { throw new Error('Cloud solver is offline right now'); }
  if (req.status !== 200) { throw new Error(`Cloud solver unavailable (${req.status ? `HTTP ${req.status}` : 'no connection'})`); }
  const answer = String(req.response ?? '');
  if (!/^[0-9 ]{1,12}$/.test(answer)) { throw new Error('Unexpected cloud solver response'); }
  if (notice) { new Notice('warning', solverNoticeText(notice), 30); }
  return {
    answer,
    choices: parseAnswer(answer, tasks),
    confidence: parseServerConfidence(req.getResponseHeader('X-Solver-Confidence')),
    taskConfidence: parseTaskConfidence(req.getResponseHeader('X-Solver-Task-Confidence'), tasks.length),
  };
}

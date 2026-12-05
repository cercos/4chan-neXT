// After a post that used a Cloud solver answer, tell the solver whether 4chan accepted it and which answer was
// sent, so its accuracy can be measured. Only captchas the Cloud answered are ever reported.

export type CloudResult = 'accepted' | 'rejected';
export type CaptchaPage = 'post' | 'signin' | 'report';

export interface CloudReport {
  id: string;
  response: string;
  result: CloudResult;
  page: CaptchaPage;
  train?: true;        // the person shares captchas: keep this one for training instead of uploading it again
  contributor?: string;
}

const MAX_REMEMBERED = 50;

// sharing: true when the person has Send Captchas on. Their Cloud-solved captchas are not uploaded (the Cloud
// already has the images); the accepted report carries train instead.
export function createCloudReporter(send: (report: CloudReport) => void, sharing: () => boolean = () => false) {
  const answered = new Map<string, string>();
  const solved = new Set<string>();
  let submitted: { id: string; response: string } | null = null;
  let page: CaptchaPage = 'post';

  const finish = (result: CloudResult) => {
    const sub = submitted;
    submitted = null;
    if (!sub || !answered.has(sub.id)) { return; }
    answered.delete(sub.id);
    send({ id: sub.id, response: sub.response, result, page, ...(result === 'accepted' && sharing() ? { train: true as const } : {}) });
  };

  return {
    noteCloudAnswer(id: string, answer: string) {
      answered.set(id, answer);
      solved.add(id);
      while (answered.size > MAX_REMEMBERED) { answered.delete(answered.keys().next().value!); }
      while (solved.size > MAX_REMEMBERED) { solved.delete(solved.values().next().value!); }
    },
    cloudSolved(id: string) { return solved.has(id); },
    setPage(p: CaptchaPage) { page = p; },
    currentPage() { return page; },
    noteSubmitted(id: string, response: string) {
      submitted = id && response ? { id, response } : null;
    },
    postAccepted() { finish('accepted'); },
    captchaRejected() { finish('rejected'); },
  };
}

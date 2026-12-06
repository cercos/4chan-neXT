import CrossOrigin from "../platform/CrossOrigin";
import { createCloudReporter } from "./CaptchaCloudReportLogic";
import CaptchaTrainingLog from "./CaptchaTrainingLog";

export const CLOUD_REPORT_URL = 'https://solve.4chan-next.com/report';

// One small message per post that used a Cloud answer: the captcha id, the answer sent to 4chan, and whether
// 4chan accepted it. Fire and forget: a failed report never affects posting. With Send Captchas on, the accepted
// report also says "keep it for training" (plus the anonymous contributor id), replacing the upload of the images.
const CaptchaCloudReport = createCloudReporter((report) => {
  const go = async () => {
    const body = report.train ? { ...report, contributor: await CaptchaTrainingLog.contributor() } : report;
    await CrossOrigin.ajaxPromise(CLOUD_REPORT_URL, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      responseType: 'text',
      timeout: 15000,
    });
  };
  go().catch(() => {});
}, () => CaptchaTrainingLog.enabled());

export default CaptchaCloudReport;

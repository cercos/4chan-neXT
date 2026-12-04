import { describe, expect, it } from 'vitest';
import { createCloudReporter, type CloudReport } from './CaptchaCloudReportLogic';

const setup = () => {
  const sent: CloudReport[] = [];
  return { sent, r: createCloudReporter((rep) => { sent.push(rep); }) };
};

describe('createCloudReporter', () => {
  it('reports an accepted post with the answer that was sent', () => {
    const { sent, r } = setup();
    r.noteCloudAnswer('cap1', '122');
    r.noteSubmitted('cap1', '122');
    r.postAccepted();
    expect(sent).toEqual([{ id: 'cap1', response: '122', result: 'accepted' }]);
  });

  it('sends the changed answer when the person edited it', () => {
    const { sent, r } = setup();
    r.noteCloudAnswer('cap1', '122');
    r.noteSubmitted('cap1', '121');
    r.postAccepted();
    expect(sent).toEqual([{ id: 'cap1', response: '121', result: 'accepted' }]);
  });

  it('reports a captcha 4chan rejected', () => {
    const { sent, r } = setup();
    r.noteCloudAnswer('cap1', '122');
    r.noteSubmitted('cap1', '122');
    r.captchaRejected();
    expect(sent).toEqual([{ id: 'cap1', response: '122', result: 'rejected' }]);
  });

  it('stays quiet for captchas the Cloud did not answer', () => {
    const { sent, r } = setup();
    r.noteSubmitted('typed', '100');
    r.postAccepted();
    r.captchaRejected();
    expect(sent).toEqual([]);
  });

  it('reports each submission once', () => {
    const { sent, r } = setup();
    r.noteCloudAnswer('cap1', '122');
    r.noteSubmitted('cap1', '122');
    r.postAccepted();
    r.postAccepted();
    r.captchaRejected();
    expect(sent).toHaveLength(1);
  });

  it('forgets old answers so memory stays small', () => {
    const { sent, r } = setup();
    for (let i = 0; i < 60; i++) { r.noteCloudAnswer(`c${i}`, '1'); }
    r.noteSubmitted('c0', '1');
    r.postAccepted();
    expect(sent).toEqual([]);
  });

  it('marks accepted reports for training when the person shares captchas, never rejections', () => {
    const sent: CloudReport[] = [];
    const r = createCloudReporter((rep) => { sent.push(rep); }, () => true);
    r.noteCloudAnswer('a', '1'); r.noteSubmitted('a', '1'); r.postAccepted();
    r.noteCloudAnswer('b', '2'); r.noteSubmitted('b', '2'); r.captchaRejected();
    expect(sent).toEqual([{ id: 'a', response: '1', result: 'accepted', train: true },
      { id: 'b', response: '2', result: 'rejected' }]);
  });

  it('tells whether a captcha was Cloud-solved, so the upload can skip it', () => {
    const { r } = setup();
    r.noteCloudAnswer('a', '1');
    expect(r.cloudSolved('a')).toBe(true);
    expect(r.cloudSolved('typed')).toBe(false);
  });
});

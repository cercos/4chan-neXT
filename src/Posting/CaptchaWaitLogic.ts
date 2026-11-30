export function parseWaitSeconds(text: string): number {
  let seconds = 0;
  for (const match of (text || '').matchAll(/(\d+)\s*(minute|second)s?/gi)) {
    seconds += (/minute/i.test(match[2]) ? 60 : 1) * +match[1];
  }
  return seconds;
}

export function delayBlocksPost(
  cooldown: { type?: string, threadID?: number },
  type: string, threadID: number | undefined,
): boolean {
  if (cooldown.type === 'mute' || cooldown.type === 'captcha') { return true; }
  return cooldown.type === type && cooldown.threadID === threadID;
}

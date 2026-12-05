// 前台只报告工作状态；订阅者自行决定如何让路。
const activity = new EventTarget();
let pending = 0;

export function onForegroundChange(listener) {
  activity.addEventListener("change", listener);
}

export const hasForegroundTasks = () => pending > 0;

export async function trackForeground(task) {
  pending++;
  activity.dispatchEvent(new Event("change"));
  try {
    return await task();
  } finally {
    pending--;
    if (pending === 0) activity.dispatchEvent(new Event("change"));
  }
}

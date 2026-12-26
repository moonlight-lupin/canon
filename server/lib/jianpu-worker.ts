// A worker thread that checks — or draws — one melody (0.21.0; drawing 0.21.3): jpFun runs here, with a memory limit and
// a time limit set by its caller (server/lib/jianpu-check.ts, server/lib/jianpu-image.ts), so a melody that asks for
// too much ends this thread — never Canon itself. It also turns melodies written for an earlier jpFun into today's notation
// (0.21.6, 0.25.1: server/lib/jianpu-upgrade.ts, asked for by server/repo/melody-upgrade.ts).
import { parentPort, workerData } from 'node:worker_threads';
import * as jp from 'jpfun';
import { runJianpu, type JpFunLike } from '../../shared/jianpu-prep.ts';
import { upgradeMelodySource, type JpFunForUpgrade } from './jianpu-upgrade.ts';

// No browser here to measure the words with the fonts that draw them: jpFun's own estimate, a little wider for words
// (the Chinese fonts that draw them — Microsoft YaHei, Noto Sans CJK — have wide Latin letters), so they never touch.
const estimate = new jp.DefaultTextMeasurer();
const textMeasurer = {
  measureText(text: string, style: Parameters<typeof estimate.measureText>[1]) {
    const m = estimate.measureText(text, style);
    return style.fontFamily?.toLowerCase().includes('mono') ? m : { ...m, w: m.w * 1.15 };
  },
};

if (Array.isArray(workerData.upgrade)) {
  parentPort!.postMessage((workerData.upgrade as { source: string; from: number }[]).map((m) => upgradeMelodySource(jp as unknown as JpFunForUpgrade, m.source, m.from)));
  process.exit(0);
}

const draw = !!workerData.draw;
parentPort!.postMessage(runJianpu(jp as unknown as JpFunLike, String(workerData.source), { draw, ...(draw ? { compileOptions: { textMeasurer } } : {}) }));

import { createSim } from './sim.js';
import { ESTRIDE, PSTRIDE, USTRIDE } from '../shared/units.js';

// Message protocol, shared by the worker and the inline fallback.
export function createHost(reply) {
  let sim = null;
  return (m) => {
    if (m.m === 'init') sim = createSim(m.seed);
    else if (m.m === 'cmd') sim.cmd(m.c);
    else if (m.m === 'step') {
      const t0 = performance.now();
      for (let k = 0; k < m.n; k++) sim.step(1 / 30);
      const U = m.U && m.U.length >= sim.hi * USTRIDE ? m.U : new Float32Array((sim.hi + 512) * USTRIDE);
      const P = m.P && m.P.length >= sim.projectiles * PSTRIDE ? m.P : new Float32Array((sim.projectiles + 128) * PSTRIDE);
      sim.write(U, P);
      const E = sim.events.slice(0, sim.eventCount * ESTRIDE); sim.clearEvents();
      reply({ U, P, E, hi: sim.hi, pn: sim.projectiles, time: sim.time, n: m.n, seq: m.seq, fighting: sim.fighting, ffa: sim.ffa, count: sim.count.slice(), kills: sim.kills.slice(), byType: sim.byType.slice(), undead: sim.undead.slice(), killsByType: sim.killsByType.slice(), fireKills: sim.fireKills.slice(), blastKills: sim.blastKills.slice(), rallies: sim.rallies.slice(), ms: (performance.now() - t0) / Math.max(1, m.n) }, [U.buffer, P.buffer, E.buffer]);
    }
  };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const h = createHost((m, tr) => self.postMessage(m, tr));
  self.onmessage = (e) => h(e.data);
}

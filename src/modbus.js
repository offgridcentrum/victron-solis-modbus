
// Virtuele Solis S6-EH3P / S6-EH1P Modbus TCP-server (FC 1-6, 8, 15-17, 22, 23, 43).
// Leest uit flow "solis_regs" (gemaakt door "Build register map"). Schrijfacties gaan alleen naar het
// virtuele geheugen en nooit naar Victron. Live-registers 33000-35999 en 43019 zijn beschermd (ack + log).
const MAXLOG = 100, MAXW = 50, K_EXP = "solis_dispatch_expires";
const D = { 44101: 5, 44105: 1 };                       // startwaarden Remote Dispatch
const now = Date.now();

const chunk = Buffer.isBuffer(msg.payload) ? msg.payload : Buffer.from(msg.payload || []);
const peer = String(msg.ip || "?").replace(/^::ffff:/, "") + ":" + (msg.port || "?");

// onvolledige frames per client (max 16 clients, max 60 s)
const pend = context.get("pend") || {};
for (const k in pend) if (now - pend[k].t > 60000) delete pend[k];
let rx = pend[peer] ? Buffer.concat([pend[peer].b, chunk]) : chunk;
delete pend[peer];
if (rx.length > 16384) { context.set("pend", pend); return null; }

const allowed = String(env.get("BRIDGE_IP") || "").trim();
const trusted = allowed !== "" && String(msg.ip || "").replace(/^::ffff:/, "") === allowed;
const R = flow.get("solis_regs") || {};
let V = flow.get("solis_virtual_registers");
if (!V) { V = {}; flow.set("solis_virtual_registers", V); }
let C = flow.get("solis_virtual_coils");
if (!C) { C = {}; flow.set("solis_virtual_coils", C); }

if (V[44100] === 1 && !(flow.get(K_EXP) > now)) V[44100] = 0;
const model = Number(flow.get("solis_phase_type")) === 2030 ? "Solis S6-EH1P" : "Solis S6-EH3P";

// ---- logboek (reset om middernacht, lokale tijd van de Cerbo) ----
const day = Math.floor((now - new Date(now).getTimezoneOffset() * 60000) / 86400000);
let L = flow.get("solis_log");
if (!L || L.day !== day) {
    L = { day, since: now, reads: {}, nk: 0, rn: 0, drop: 0, writes: [], wn: 0 };
    flow.set("solis_log", L);
}
const logRead = (fc, s, q) => {
    const e = s + q - 1, k = fc + ":" + s + "-" + e;
    let r = L.reads[k];
    if (!r && L.nk < MAXLOG) { r = L.reads[k] = { fc, s, e, n: 0, t: 0 }; L.nk++; }
    L.rn++;
    if (r) { r.n++; r.t = now; } else L.drop++;
};
const logWrite = (fc, s, q, vals, prot) => {
    L.wn++;
    L.writes.unshift({ t: now, c: peer, fc, a: s, n: q, v: vals.slice(0, 12), p: prot });
    if (L.writes.length > MAXW) L.writes.length = MAXW;
};

// ---- registers lezen / schrijven ----
const prot = a => (a >= 33000 && a <= 35999) || a === 43019;
const rd = a => {
    if (prot(a)) {
        if (a === 34502) return 0xAA55;                  // Remote Dispatch capability
        if (a === 34503) return 1;                       // versie
        if (a === 34504) return V[44100] === 1 ? 2 : 0;  // status
        return R[a] || 0;
    }
    if (a === 44101 && V[44100] === 1) {                 // resterende failsafe-minuten
        const e = Number(flow.get(K_EXP)) || 0;
        if (e) return Math.max(0, Math.ceil((e - Date.now()) / 60000));
    }
    const v = V[a] ?? D[a] ?? R[a];
    return v === undefined ? 0 : v;
};
const wr = (a, val) => {
    if (prot(a)) return false;
    if (a >= 44100 && a <= 44108) {
        const times = flow.get("dispatchTimes") || {};
        times[a] = now;
        flow.set("dispatchTimes", times);
    }
    V[a] = val & 0xFFFF;
    if (a === 44100 || a === 44101) {                    // failsafe-timer starten/herstarten
        const en = V[44100] === 1, m = V[44101] ?? D[44101];
        const exp = Number(flow.get(K_EXP)) || 0;
        if (a === 44100) {
            if (!en) flow.set(K_EXP, 0);
            else if (exp <= now) flow.set(K_EXP, m > 0 ? now + m * 60000 : 0);
        } else flow.set(K_EXP, en && m > 0 ? now + m * 60000 : 0);
    }
    return true;
};
const regsPdu = (fc, s, q) => {
    logRead(fc, s, q);
    const o = Buffer.alloc(2 + q * 2);
    o[0] = fc; o[1] = q * 2;
    for (let i = 0; i < q; i++) o.writeUInt16BE(rd(s + i), 2 + i * 2);
    return o;
};

// ---- PDU afhandeling ----
const handle = (fc, p) => {
    const exc = c => Buffer.from([fc | 0x80, c]);
    if ([5,6,15,16,22,23].includes(fc) && !trusted) return exc(1);
    const w = o => p.readUInt16BE(o);
    switch (fc) {
        case 3: case 4: {
            if (p.length !== 5) return exc(3);
            const s = w(1), q = w(3);
            if (q < 1 || q > 125 || s + q > 65536) return exc(3);
            return regsPdu(fc, s, q);
        }
        case 1: case 2: {
            if (p.length !== 5) return exc(3);
            const s = w(1), q = w(3);
            if (q < 1 || q > 2000 || s + q > 65536) return exc(3);
            const o = Buffer.alloc(2 + Math.ceil(q / 8));
            o[0] = fc; o[1] = o.length - 2;
            for (let i = 0; i < q; i++) if (C[s + i]) o[2 + (i >> 3)] |= 1 << (i & 7);
            return o;
        }
        case 5: {
            if (p.length !== 5) return exc(3);
            const a = w(1), x = w(3);
            if (x !== 0 && x !== 0xFF00) return exc(3);
            C[a] = x ? 1 : 0;
            logWrite(5, a, 1, [C[a]], false);
            return Buffer.from(p);
        }
        case 6: {
            if (p.length !== 5) return exc(3);
            const a = w(1), x = w(3);
            logWrite(6, a, 1, [x], !wr(a, x));
            return Buffer.from(p);
        }
        case 15: {
            if (p.length < 6) return exc(3);
            const s = w(1), q = w(3), bc = p[5];
            if (q < 1 || q > 1968 || s + q > 65536 || bc !== Math.ceil(q / 8) || p.length !== 6 + bc) return exc(3);
            const vals = [];
            for (let i = 0; i < q; i++) { const b = (p[6 + (i >> 3)] >> (i & 7)) & 1; C[s + i] = b; vals.push(b); }
            logWrite(15, s, q, vals, false);
            return Buffer.from(p.subarray(0, 5));
        }
        case 16: {
            if (p.length < 6) return exc(3);
            const s = w(1), q = w(3), bc = p[5];
            if (q < 1 || q > 123 || s + q > 65536 || bc !== q * 2 || p.length !== 6 + bc) return exc(3);
            const vals = []; let pr = false;
            for (let i = 0; i < q; i++) {
                const x = p.readUInt16BE(6 + i * 2);
                vals.push(x);
                if (!wr(s + i, x)) pr = true;
            }
            logWrite(16, s, q, vals, pr);
            return Buffer.from(p.subarray(0, 5));
        }
        case 22: {
            if (p.length !== 7) return exc(3);
            const a = w(1), am = w(3), om = w(5);
            const x = ((rd(a) & am) | (om & ~am)) & 0xFFFF;
            logWrite(22, a, 1, [x], !wr(a, x));
            return Buffer.from(p);
        }
        case 23: {
            if (p.length < 10) return exc(3);
            const rs = w(1), rq = w(3), ws = w(5), wq = w(7), bc = p[9];
            if (rq < 1 || rq > 125 || rs + rq > 65536 || wq < 1 || wq > 121 || ws + wq > 65536 ||
                bc !== wq * 2 || p.length !== 10 + bc) return exc(3);
            const vals = []; let pr = false;
            for (let i = 0; i < wq; i++) {
                const x = p.readUInt16BE(10 + i * 2);
                vals.push(x);
                if (!wr(ws + i, x)) pr = true;
            }
            logWrite(23, ws, wq, vals, pr);
            return regsPdu(23, rs, rq);
        }
        case 8: return Buffer.from(p);
        case 17: {
            const id = Buffer.from(model, "ascii");
            return Buffer.concat([Buffer.from([17, id.length + 1]), id, Buffer.from([0xFF])]);
        }
        case 43: {
            if (p.length < 4 || p[1] !== 14) return exc(1);
            const objs = ["Ginlong", model, "1.0"];
            const parts = [Buffer.from([43, 14, 1, 1, 0, 0, objs.length])];
            objs.forEach((s, i) => parts.push(Buffer.from([i, s.length]), Buffer.from(s, "ascii")));
            return Buffer.concat(parts);
        }
        default: return exc(1);
    }
};

// ---- Modbus TCP frames ----
const out = [];
while (rx.length >= 7) {
    const len = rx.readUInt16BE(4);
    if (rx.readUInt16BE(2) !== 0 || len < 2 || len > 254) { rx = rx.subarray(1); continue; }   // hersynchroniseren
    if (rx.length < 6 + len) break;
    const f = rx.subarray(0, 6 + len);
    rx = rx.subarray(6 + len);
    const pdu = handle(f[7], f.subarray(7));
    const o = Buffer.alloc(7 + pdu.length);
    f.copy(o, 0, 0, 2);
    o.writeUInt16BE(1 + pdu.length, 4);
    o[6] = f[6];
    pdu.copy(o, 7);
    out.push({ payload: o, _session: msg._session });
}
if (rx.length > 0 && rx.length <= 259 && Object.keys(pend).length < 16) pend[peer] = { b: Buffer.from(rx), t: now };
context.set("pend", pend);

if (out.length && now - (context.get("st") || 0) > 10000) {
    context.set("st", now);
    node.status({ fill: "green", shape: "dot", text: model + " | requests " + L.rn + " | writes " + L.wn });
}
return [out];

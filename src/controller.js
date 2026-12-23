// Node-RED function. Output 1 DESS mode, 2 transient setpoint, 3 dashboard.
const now = Date.now();
const raw = flow.get('solis_raw') || {};
const fresh = key => {
    const a = raw[key];
    return a && now >= a[1] && now - a[1] < 15000 ? a[0] : null;
};
const mode = fresh('mode'), reported = fresh('active');
const rs = env.get('PROFILE') === 'RS';
// On Multi RS, Active can be null when DESS has released charge control.
const acquired = fresh('acquired');
const released = rs && mode === 0 && acquired === 0 && (reported === null || reported === 0);
const active = released ? 0 : reported;
const s = context.get('owner') || {stage:'off'};
const v = flow.get('solis_virtual_registers') || {};
const times = flow.get('dispatchTimes') || {};
const valid = [44100,44105,44106,44107,44108].every(a =>
    times[a] > 0 && now >= times[a] && now - times[a] < 300000);
const request = ((v[44106] << 16) | v[44107]) * 10;
const chargeMode = (v[44108] >> 4) & 3;
const dispatch = valid && v[44100] === 1 && v[44105] === 2 &&
    chargeMode !== 3 && flow.get('solis_dispatch_expires') > now;
const grid = fresh('gridTotal'), bat = fresh('batteryW'), soc = fresh('batterySoc');
const volt = fresh('batteryV'), min = fresh('MinSOC');
const maxW = Number(env.get('MAX_BATTERY_W'));
const importW = Number(env.get('MAX_IMPORT_W')), exportW = Number(env.get('MAX_EXPORT_W'));
const rated = fresh('RatedPower'), ccl = fresh('ccl'), dcl = fresh('dcl');
const withinLimits = request === 0 || (request > 0 ? soc < 100 && ccl > 0 : soc > min && dcl > 0);
const ready = withinLimits && Boolean(env.get('BRIDGE_IP')) && maxW > 0 && importW > 0 && exportW >= 0 &&
    [maxW,importW,exportW].every(Number.isFinite) && maxW <= rated &&
    [1,3].includes(fresh('phase')) && fresh('source') === 1 &&
    [grid,bat,soc,volt,min,ccl,dcl,mode,active].every(Number.isFinite) &&
    min >= 0 && min < 100 && soc >= 0 && soc <= 100 && volt > 0 &&
    ccl >= 0 && dcl >= 0 && (!rs || (fresh('rsMode') === 1 && [0,1].includes(acquired))) &&
    [0,1].includes(mode) && [0,1].includes(active);
let dess = null, sp = null;
const stop = reason => {
    if (s.stage === 'running' && (!rs || released))
        sp = {payload:rs ? 0 : null};
    if (s.restore && mode === 0) dess = {payload:1};
    // If the mode signal alone is stale, wait for a fresh read before restoring.
    if (s.restore && mode === null) s.pendingRestore = now + 60000;
    s.stage = 'off';
    s.restore = false;
    s.reason = reason;
};
if (s.pendingRestore && (mode !== null || now >= s.pendingRestore)) {
    if (mode === 0 && now < s.pendingRestore) dess = {payload:1};
    delete s.pendingRestore;
}
if (msg.topic === 'select' && msg.payload === false) stop('Uitgeschakeld');
else if (s.stage !== 'off' && (!ready || !dispatch)) stop('Opdracht of meting verlopen');
else if (s.stage === 'running' && (mode !== 0 || active !== 0 || (rs && !released))) stop('Dynamic ESS heeft voorrang');
else if (s.stage === 'off' && msg.topic === 'select' && msg.payload === true) {
    if (dess || !ready || !dispatch || mode !== active) s.reason = 'Controleer limieten, metingen en Bridge';
    else {
        s.stage = 'waiting';
        s.since = now;
        s.restore = mode === 1;
        s.reason = 'Wachten op bevestiging';
        if (s.restore) dess = {payload:0};
    }
}
if (s.stage === 'waiting') {
    if (now - s.since > 20000) stop('Geen bevestiging van Dynamic ESS');
    else if (mode === 0 && active === 0 && raw.mode[1] > s.since && (rs ? released && raw.acquired[1] > s.since : raw.active[1] > s.since)) {
        s.stage = 'running';
        s.reason = 'Tibber geselecteerd';
        s.last = rs ? 0 : grid;
    }
}
if (s.stage === 'running') {
    const limit = request > 0 ? ccl * volt : dcl * volt;
    const target = Math.sign(request) * Math.min(Math.abs(request),maxW,limit);
    const base = grid - bat;
    const ceiling = chargeMode === 1 ? importW : Math.min(importW,Math.max(0,base));
    // RS AcPowerSetpoint is the inverter AC input, not the site's grid target.
    const goal = rs ? target : base + target;
    const next = Math.max(s.last - 200,Math.min(s.last + 200,goal));
    const lower = rs ? Math.max(-exportW-base, Math.min(0,target))
        : Math.max(-exportW,base - (soc <= min ? 0 : Math.min(maxW,dcl*volt)));
    const upper = rs ? Math.min(ceiling-base, Math.max(0,target))
        : Math.min(ceiling,base + (soc >= 100 ? 0 : Math.min(maxW,ccl*volt)));
    if (lower > upper || (target < 0 && soc <= min) || (target > 0 && soc >= 100) ||
        (request !== 0 && limit === 0)) stop('Accu- of netlimiet');
    else {
        const bounded = Math.max(lower,Math.min(upper,next));
        s.last = rs ? Math.trunc(bounded) : Math.round(bounded);
        sp = {payload:s.last};
    }
}
context.set('owner',s);
return [dess,sp,{payload:{stage:s.stage,reason:s.reason || 'Alleen uitlezen',mode,active,
    volt,cap:fresh('batteryCap'),pv:flow.get('solis_view')?.pv,load:flow.get('solis_view')?.load,
    ready,request:dispatch ? request : null,grid,bat,soc,setpoint:s.stage==='running'?s.last:null}}];

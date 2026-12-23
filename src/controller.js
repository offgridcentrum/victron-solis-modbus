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
    if (s.choice==='hybrid' && s.restore && (mode === 0 || (s.stage==='waiting' && mode===1))) dess = {payload:1};
    // If the mode signal alone is stale, wait for a fresh read before restoring.
    if (s.choice==='hybrid' && s.restore && mode === null) s.pendingRestore = now + 60000;
    s.stage = 'off';
    s.restore = false;
    s.reason = reason;
};
if (s.pendingRestore && (mode !== null || now >= s.pendingRestore)) {
    if (s.choice!=='tibber' && mode === 0 && now < s.pendingRestore) dess = {payload:1};
    delete s.pendingRestore;
}
const choices = ['dess','hybrid','tibber'];
s.choice ||= 'dess';
const selected = msg.topic==='policy' && choices.includes(msg.payload) ? msg.payload :
    msg.topic==='select' && typeof msg.payload==='boolean' ? (msg.payload?'tibber':'dess') : null;
const configured = !!env.get('BRIDGE_IP') && maxW>0 && importW>0 && exportW>=0;
const busy = () => s.stage==='running' || s.stage==='waiting';
const local = env.get('LOW_POWER_TRIAL')==='1';
const safeStart = !local || (Math.abs(bat)<75 && grid>200 && grid<1850 && fresh('pvDC1')===0);
const before = s.choice;
const intent = selected && (!msg.consoleInput || (now-context.get('boot')>15000 && selected!==s.choice));
if (intent && selected==='dess') {
    if (busy()) stop('Dynamic ESS geselecteerd');
    if (configured && (mode===0 || s.disableAt)) dess={payload:1};
    delete s.disableAt;
    s.choice='dess';
    s.reason='Alleen Dynamic ESS';
} else if (intent && configured) {
    s.choice=selected;
    s.after=0;
    if(selected==='tibber') {
        delete s.pendingRestore;
        if(mode===1 && active===1 && ready && safeStart && msg.topic==='policy' && !dispatch) {
            dess={payload:0};s.disableAt=now;
        }
    } else if (before==='tibber') {
        delete s.disableAt;
        if (busy()) s.restore=true;
        else if(mode===0) dess={payload:1};
    }
}
if (s.choice==='tibber') {
    if(mode===0) {s.exclusiveOff=true;delete s.disableAt;}
    if(mode===1 && (s.exclusiveOff || (s.disableAt && now-s.disableAt>20000))) {
        stop('Dynamic ESS handmatig ingeschakeld');
        s.choice='dess';
        delete s.disableAt;
    }
} else s.exclusiveOff=false;
const wanted = dispatch && (s.choice==='tibber' || (s.choice==='hybrid' && request!==0));
if (s.stage==='running' && ((mode!==null && mode!==0) || active===1 || (rs && acquired===1))) {
    stop('Dynamic ESS heeft voorrang');
    s.choice='dess';
}
if (busy() && (!ready || !wanted)) {
    stop(!ready?'Meting of accugrens':'Terug naar Dynamic ESS');
    s.after=now;
    if (s.choice==='hybrid' && !ready) s.choice='dess';
}
if (s.stage==='running') {
    const sign=Math.sign(request);
    if(s.direction!==sign || Math.abs(request)<100 || sign*bat>=25) {
        s.direction=sign; s.directionAt=now;
    }
    if ((local && (Math.abs(bat)>300 || grid>2000 || fresh('pvDC1')!==0)) ||
        (now-s.directionAt>=300000 && Math.abs(request)>=100 && sign*bat<25)) {
        stop('Controleer accuvermogen');
        s.after=now;
        if(s.choice==='hybrid') s.choice='dess';
    }
}
if (!busy() && s.choice!=='dess') {
    s.reason=s.choice==='hybrid'?'Hybride · wacht op laad- of ontlaadopdracht':'Tibber · wacht op geldige opdracht';
    const newRequest = !s.after || [44100,44105,44106,44107,44108].every(a=>times[a]>s.after);
    if (wanted && ready && safeStart && !dess && !s.disableAt && newRequest && mode===active &&
        (!rs || (mode===1 ? acquired===1 : released))) {
        s.stage='waiting';
        s.since=now;
        s.restore=mode===1;
        s.reason='Wachten op vrijgave Dynamic ESS';
        if(s.restore) dess={payload:0};
    } else if (wanted && (!ready || !safeStart)) s.reason='Geen overname · controleer metingen en limieten';
}
if (s.stage === 'waiting') {
    if (now - s.since > 20000) {stop('Geen bevestiging van Dynamic ESS');s.choice='dess';}
    else if (mode === 0 && active === 0 && raw.mode[1] > s.since && (rs ? released && raw.acquired[1] > s.since : raw.active[1] > s.since)) {
        s.stage = 'running'; s.direction=Math.sign(request);s.directionAt=now;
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
        (request !== 0 && limit === 0)) {stop('Accu- of netlimiet');s.after=now;if(s.choice==='hybrid')s.choice='dess';}
    else {
        const bounded = Math.max(lower,Math.min(upper,next));
        s.last = rs ? Math.trunc(bounded) : Math.round(bounded);
        sp = {payload:s.last};
    }
}
if(s.choice!=='tibber'){s.exclusiveOff=false;delete s.disableAt;}
const sync = now-(s.synced||0)>10000 || before!==s.choice || msg.consoleInput || intent;
if(sync) s.synced=now;
const lights=choices.map(key=>sync?{payload:{'SwitchableOutput/output_1/State':Number(key===s.choice)}}:null);
context.set('owner',s);
return [dess,sp,{payload:{choice:s.choice,configured,stage:s.stage,reason:s.reason || 'Alleen uitlezen',mode,active,
    volt,cap:fresh('batteryCap'),pv:flow.get('solis_view')?.pv,load:flow.get('solis_view')?.load,
    ready,request:dispatch ? request : null,grid,bat,soc,setpoint:s.stage==='running'?s.last:null}},...lights];

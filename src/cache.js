const k = msg.topic;
const v = msg.payload?.value ?? msg.payload;
const raw = flow.get('solis_raw') || {};
if (typeof v === 'number' && Number.isFinite(v)) {
    raw[k] = [v,Date.now()];
    if (k === 'phase' && [1,3].includes(v)) flow.set('solis_phase_type', v===1?2030:2050);
    if (k === 'RatedPower') flow.set('solis_rated_power',v);
    if (k === 'MinSOC') flow.set('solis_min_soc',v);
    if (k === 'SOH') flow.set('solis_battery_soh',v);
} else delete raw[k];
flow.set('solis_raw',raw);
return null;

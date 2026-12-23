// Build register map: elke 5 s. Zet alle Solis-registers klaar in flow "solis_regs"
// en de meetwaarden in "solis_view". Eén bron van waarheid voor beide.

const now = Date.now();
const MAX_AGE = 30000;
const raw = flow.get("solis_raw") || {};

const get = k => {
    const e = raw[k];
    return e && now - e[1] <= MAX_AGE ? e[0] : null;
};

const sum = (keys, all) => {
    let s = 0, n = 0;
    for (const k of keys) {
        const v = get(k);
        if (v !== null) {
            s += v;
            n++;
        }
    }
    return n && (!all || n === keys.length) ? s : null;
};

const u16 = v => Math.max(0, Math.min(65535, Math.round(Number(v) || 0)));

const pv   = sum(["pvAC1", "pvAC2", "pvDC1", "pvDC2"], false);
const grid = get("gridTotal");
const bat  = get("batteryW");
const soc  = get("batterySoc");
const volt = get("batteryV");
const cap  = get("batteryCap");

let load = sum(["ConsumL1", "ConsumL2", "ConsumL3"], false);
if (load !== null) load = Math.max(0, load);

// Levensduurteller
let kwh = sum(["energyAC1", "energyAC2", "energyDC1", "energyDC2"], false);
if (kwh === null) {
    kwh = flow.get("solis_kwh_last") || 0;
} else {
    flow.set("solis_kwh_last", kwh);
}

const R = {};

// Automatische fasetelling
// 2030 = 1-fase, 2050 = 3-fase.
// Bij ontbrekende of ongeldige waarde standaard 3-fase.
const phaseType = Number(flow.get("solis_phase_type"));
const phases = phaseType === 2030 ? 1 : 3;
const solisPhaseType = phases === 1 ? 2030 : 2050;

// Identificatie en firmware
R[33000] = 0;    // Product model number
R[33001] = 15;   // DSP firmware major
R[33002] = 79;   // HMI firmware major
R[33003] = 0;    // Protocol version (voorlopige simulatie)
R[33021] = 162;  // DSP firmware subversion
R[33069] = 3;    // HMI firmware subversion
R[33070] = 0;    // Warning / fault: geen fout gesimuleerd

const u32 = (a, v) => {
    const n = Math.max(0, Math.min(4294967295, Math.round(Number(v) || 0)));
    R[a] = Math.floor(n / 65536);
    R[a + 1] = n % 65536;
};

const s32 = (a, v) => {
    let n = Math.max(-2147483648, Math.min(2147483647, Math.round(Number(v) || 0)));
    if (n < 0) n += 4294967296;
    R[a] = Math.floor(n / 65536);
    R[a + 1] = n % 65536;
};

// Synthetic identification only
const serial = String(env.get("SOLIS_SERIAL") || "S2WLSTFAKE001").slice(0, 32);

const ser = Buffer.alloc(32);
ser.write(serial, "ascii");

for (let i = 0; i < 16; i++) {
    R[33004 + i] = ser.readUInt16BE(i * 2);
}

// Rated apparent power rechtstreeks vanuit Victron.
// Geen begrenzing meer op basis van AC-import, AC-export of MultiGridLimit.
// Solis-register 33067 gebruikt eenheden van 10 W.

const ratedPower = Number(flow.get("solis_rated_power")) || 0;

R[33067] = u16(ratedPower / 10);

// Overige registers
R[33121] = bat !== null && soc !== null ? 1 : 0;
R[33135] = bat !== null && bat < 0 ? 1 : 0;
R[33139] = u16(soc || 0);
R[33140] = u16(flow.get("solis_battery_soh") ?? 100);
R[33141] = u16((volt || 0) * 100);

u32(33029, kwh);
u32(33057, pv || 0);
u32(33146, load || 0);
s32(33149, bat || 0);
s32(33263, -(grid || 0));

R[35000] = solisPhaseType;
R[43010] = 100;
R[43011] = u16(flow.get("solis_min_soc") ?? 10);
R[43019] = u16(cap || 0);

// Opslaan
flow.set("solis_regs", R);

flow.set("solis_view", {
    pv,
    grid,
    bat,
    soc,
    volt,
    cap,
    load,
    kwh,
    serial,
    phases,
    ratedPower
});

return null;
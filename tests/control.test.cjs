const test = require('node:test');
const assert = require('node:assert/strict');
for(const profile of ['RS','MultiPlus']) {
    const nodes=require('../solis-'+profile+'.json');
    const get=key=>nodes.find(n=>n.id==='solis_'+profile+'_'+key);
    function fixture() {
        let now=1000000;
        const flow=new Map(), context=new Map();
        const env=new Map(Object.entries({PROFILE:profile,MAX_BATTERY_W:'800',MAX_IMPORT_W:'2000',MAX_EXPORT_W:'0',BRIDGE_IP:'192.0.2.1'}));
        const run=(key,msg={})=>new Function('flow','context','env','msg','Date','node',get(key).func)(
            flow,context,env,msg,class extends Date {static now(){return now}}, {status(){}});
        const measure=(values)=>Object.entries(values).forEach(([topic,payload])=>run('cache',{topic,payload}));
        measure({gridTotal:500,batteryW:0,batterySoc:50,batteryV:51,MinSOC:15,ccl:50,dcl:50,mode:1,active:1,
            phase:1,RatedPower:4000,source:1,rsMode:1,acquired:1});
        const send=(hex,ip='192.0.2.1')=>{
            const payload=Buffer.from('00010000000001'+hex,'hex');
            payload.writeUInt16BE(payload.length-6,4);
            return run('server',{ip,port:1234,payload})[0][0].payload.subarray(7);
        };
        function dispatch(w=500) {
            const frame=Buffer.alloc(24);
            frame.set([16,44100>>8,44100&255,0,9,18]);
            frame.writeUInt16BE(1,6);frame.writeUInt16BE(2,8);frame.writeUInt16BE(2,16);
            frame.writeInt32BE(w/10,18);frame.writeUInt16BE(16,22);
            assert.equal(send(frame.toString('hex'))[0],16);
        }
        const tick=payload=>run('owner',payload===undefined?{}:{topic:'select',payload});
        const confirm=()=>{now+=2000;measure({mode:0,active:0,acquired:0});return tick()};
        return {flow,env,measure,send,dispatch,tick,confirm,run,advance:t=>now+=t};
    }
    const check=(name,fn)=>test(profile+' | '+name,()=>fn(fixture()));
    check('PV energy and power via FC4',({measure,run,send})=>{
        measure({energyDC1:128.3,pvDC1:1520});run('map');
        for(const [a,expected] of [[33029,128],[33057,1520]]) {
            assert.equal(send('04'+a.toString(16)+'0002').readUInt32BE(2),expected);
        }
    });
    check('wiring and telemetry',({run,send})=>{
        assert.equal(new Set(nodes.map(n=>n.id)).size,nodes.length);
        for(const n of nodes)for(const id of (n.wires||[]).flat())assert(nodes.some(m=>m.id===id));
        assert.equal(get('setpoint').path,profile==='RS'?'/Ess/AcPowerSetpoint':'/Overrides/Setpoint');
        run('map');assert.equal(send('0388b80001').readUInt16BE(2),2030);
        assert.equal(send('0481730001').readUInt16BE(2),50);
    });
    check('deny unknown client and no dispatch',({tick,send,flow})=>{
        assert.deepEqual([...send('06ac440001','192.0.2.2')],[134,1]);
        assert.equal(flow.get('solis_virtual_registers')[44100],undefined);
        assert.deepEqual(tick(true).slice(0,2),[null,null]);
    });
    for(const power of [-500,500])check('handover '+power,({dispatch,tick,confirm,measure})=>{
        dispatch(power);
        assert.deepEqual(tick().slice(0,2),[null,null]);
        assert.deepEqual(tick(true).slice(0,2),[{payload:0},null]);
        measure({mode:0});assert.equal(tick()[1],null);
        assert.equal(confirm()[1].payload,profile==='RS'?Math.sign(power)*200:(power>0?700:300));
        measure({mode:1,active:1});
        const [d,p,state]=tick();
        assert.equal(d,null);assert.equal(p?.payload??null,null);assert.equal(state.payload.stage,'off');
    });
    check('manual release restores Auto',({dispatch,tick,confirm})=>{
        dispatch();tick(true);confirm();
        assert.deepEqual(tick(false).slice(0,2),[{payload:1},{payload:profile==='RS'?0:null}]);
        assert.equal(tick()[1],null);
    });
    check('no takeover at zero limit',({dispatch,tick,env})=>{
        dispatch();env.set('MAX_BATTERY_W','0');assert.deepEqual(tick(true).slice(0,2),[null,null]);
    });
    check('stop on expiry',({dispatch,tick,confirm,flow})=>{
        dispatch();tick(true);confirm();flow.set('solis_dispatch_expires',1);
        assert.equal(tick()[2].payload.stage,'off');
    });
    check('stale measurements',({dispatch,tick,confirm,advance})=>{
        dispatch();tick(true);confirm();advance(16000);assert.equal(tick()[2].payload.stage,'off');
    });
    if(profile==='RS')check('RS needs positive release evidence even if Active is null',({dispatch,tick,advance,measure})=>{
        dispatch();tick(true);advance(2000);measure({mode:0,active:null,acquired:0});
        assert.equal(tick()[2].payload.stage,'running');
        measure({acquired:1});assert.equal(tick()[2].payload.stage,'off');
    });
    if(profile==='RS')check('RS waits while DESS owns control',({dispatch,tick,advance,measure})=>{
        dispatch();tick(true);advance(2000);measure({mode:0,active:0,acquired:1});
        assert.equal(tick()[2].payload.stage,'waiting');
    });
    if(profile==='RS')for(const request of [150,-150,0])check('AC command independent of household load '+request,({measure,dispatch,tick,confirm})=>{
        measure({gridTotal:1100});dispatch(request);tick(true);
        assert.equal(confirm()[1].payload,request);
        measure({gridTotal:1450});assert.equal(tick()[1].payload,request);
    });
    check('hybrid ignores zero, yields and accepts the next fresh request',({dispatch,run,tick,confirm,measure,advance})=>{
        dispatch(0);
        const first=run('owner',{topic:'policy',payload:'hybrid'});
        assert.deepEqual(first.slice(0,2),[null,null]);
        assert.deepEqual(first.slice(3).map(m=>Object.values(m.payload)[0]),[0,1,0]);
        dispatch(150);assert.equal(tick()[0].payload,0);confirm();
        dispatch(0);const back=tick();assert.equal(back[0].payload,1);
        assert.equal(back[2].payload.choice,'hybrid');
        measure({mode:1,active:1,acquired:1});advance(1000);dispatch(-150);assert.equal(tick()[0].payload,0);
    });
    check('Tibber accepts zero and DESS cancels it',({dispatch,run,confirm})=>{
        dispatch(0);
        assert.equal(run('owner',{topic:'policy',payload:'tibber'})[0].payload,0);
        assert.equal(confirm()[2].payload.stage,'running');
        const off=run('owner',{topic:'policy',payload:'dess'});
        assert.equal(off[0].payload,1);
        assert.deepEqual(off.slice(3).map(m=>Object.values(m.payload)[0]),[1,0,0]);
    });
    check('DESS ignores dispatch; startup switch echoes cannot take control',({dispatch,run,tick})=>{
        dispatch(150);
        assert.deepEqual(tick().slice(0,2),[null,null]);
        assert.equal(run('owner',{topic:'policy',payload:'tibber',consoleInput:true})[2].payload.choice,'dess');
        for(const key of ['dess','hybrid','tibber']) {
            assert.equal(run('choose_'+key,{payload:0}),null);
            assert.equal(run('choose_'+key,{payload:1}).payload,key);
        }
    });
    check('no-response timer is five minutes with renewed dispatch',({tick,dispatch,confirm,advance,measure,run})=>{
        dispatch(150);run('owner',{topic:'policy',payload:'hybrid'});confirm();
        for(let i=1;i<=30;i++) {
            advance(10000);dispatch(150);
            measure({gridTotal:500,batteryW:0,batterySoc:50,batteryV:51,MinSOC:15,ccl:50,dcl:50,mode:0,active:0,
              phase:1,RatedPower:4000,source:1,rsMode:1,acquired:0});
            const out=tick();
            if(i<30) assert.equal(out[2].payload.stage,'running');
            else {assert.equal(out[0].payload,1);assert.equal(out[2].payload.choice,'dess');}
        }
    });
    check('exclusive expiry holds DESS off and resumes only on fresh data',({run,dispatch,tick,confirm,flow,advance})=>{
        dispatch(0);run('owner',{topic:'policy',payload:'tibber'});confirm();
        flow.set('solis_dispatch_expires',1);
        const idle=tick();assert.equal(idle[0],null);assert.equal(idle[2].payload.choice,'tibber');
        assert.equal(tick()[1],null);
        advance(2000);dispatch(150);assert.equal(tick()[2].payload.stage,'waiting');
        assert.equal(confirm()[2].payload.stage,'running');
        assert.equal(run('owner',{topic:'policy',payload:'dess'})[0].payload,1);
    });
    check('exclusive without dispatch waits with DESS off',({run,confirm,tick})=>{
        assert.equal(run('owner',{topic:'policy',payload:'tibber'})[0].payload,0);
        assert.equal(confirm()[2].payload.choice,'tibber');
        assert.deepEqual(tick().slice(0,2),[null,null]);
        assert.equal(run('owner',{topic:'policy',payload:'hybrid'})[0].payload,1);
    });
    check('exclusive does not restore Auto on missing data',({dispatch,tick,confirm,advance,measure})=>{
        dispatch(150);tick(true);confirm();advance(16000);
        const idle=tick();assert.equal(idle[0],null);assert.equal(idle[2].payload.choice,'tibber');
        measure({mode:0,active:0,acquired:0});assert.equal(tick()[0],null);
    });
    check('exclusive no response stops without Auto',({tick,dispatch,confirm,advance,measure})=>{
        dispatch(150);tick(true);confirm();advance(300000);dispatch(150);
        measure({gridTotal:500,batteryW:0,batterySoc:50,batteryV:51,MinSOC:15,ccl:50,dcl:50,mode:0,active:0,
          phase:1,RatedPower:4000,source:1,rsMode:1,acquired:0});
        const idle=tick();assert.equal(idle[0],null);assert.equal(idle[2].payload.choice,'tibber');assert.equal(idle[2].payload.stage,'off');
    });
    check('minimum SOC',({dispatch,tick,confirm,measure})=>{
        dispatch(-500);measure({batterySoc:15});assert.deepEqual(tick(true).slice(0,2),[null,null]);
    });
}

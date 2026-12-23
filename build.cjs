const fs = require('node:fs');
const [tcp,reply,sw,dess,override,group,page,base,theme] = require('./src/templates.json');
const read = file => fs.readFileSync('src/'+file,'utf8').replace(/\r/g,'');
for (const profile of ['RS','MultiPlus']) {
    const rs = profile === 'RS';
    const id = key => 'solis_'+profile+'_'+key;
    const flow = [{id:id('tab'),type:'tab',label:'Solis | '+profile,
        env:Object.entries({PROFILE:profile,LOW_POWER_TRIAL:'0',SOLIS_SERIAL:'S2WLSTFAKE001',BRIDGE_IP:'',MAX_BATTERY_W:'0',MAX_IMPORT_W:'0',MAX_EXPORT_W:'0'})
            .map(([name,value])=>({name,value,type:'str'}))}];
    function add(key,n,x,y,...links) {
        flow.push({...n,id:id(key),z:id('tab'),x,y,wires:links.map(link=>link ? link.split(' ').map(id) : [])});
    }
    const fn = (name,file,outputs=1) => ({type:'function',name,func:read(file+'.js'),outputs,libs:[]});
    add('tcp',tcp,150,60,'server');
    add('server',{...fn('Solis Modbus','modbus'),initialize:
        "flow.set('solis_virtual_registers',{});flow.set('dispatchTimes',{});flow.set('solis_dispatch_expires',0);"},440,60,'reply');
    add('reply',reply,750,60);
    add('tick',{type:'inject',props:[{p:'payload'}],repeat:'2',once:true,onceDelay:1,payloadType:'date'},130,160,'map owner');
    add('map',fn('Solis registers','registers',0),420,120);
    add('owner',{...fn('Tibber / Dynamic ESS','controller',6),initialize:"context.set('boot',Date.now());context.set('owner',{stage:'off',choice:'dess'});"},430,200,'dess','setpoint','panel','sw_dess','sw_hybrid','sw_tibber');
    for(const [i,[key,label]] of Object.entries(Object.entries({dess:'Alleen Dynamic ESS',hybrid:'Hybride',tibber:'Alleen Tibber'}))){
        add('sw_'+key,{...sw,name:label,switch_1_customname:label,switch_1_group:'Accuregeling',
            switch_1_passthrough_mode:'always'},1130,160+90*i,'','choose_'+key);
        add('choose_'+key,{type:'function',name:'Kies '+label,outputs:1,libs:[],
            func:"if (![1,true,'1','on'].includes(msg.payload)) return null; return {topic:'policy',payload:'"+key+"',consoleInput:true};"},1440,160+90*i,'owner');
    }
    add('dess',{...dess,onlyChanges:false,debounce:0},780,140);
    function bus(service,path) {
        service = 'com.victronenergy.'+service;
        return {service,path,serviceObj:{service,name:service},pathObj:{path,name:path,type:'number'},onlyChanges:false,debounce:0};
    }
    add('setpoint',rs?{...override,...bus('acsystem/0','/Ess/AcPowerSetpoint'),name:'Multi RS | AC setpoint'}:{...override,debounce:0},780,200);
    add('panel',{type:'ui-template',name:'Tibber',group:id('group'),width:'12',height:'12',order:1,
        templateScope:'local',format:read('panel.vue'),storeOutMessages:false,passthru:false,resendOnRefresh:false},780,280,'owner');
    flow.push({...group,id:id('group'),page:id('page'),name:profile,height:'12'},
        {...page,id:id('page'),ui:id('base'),theme:id('theme'),path:'/tibber'},
        {...base,id:id('base'),path:'/solis',name:'Solis'}, {...theme,id:id('theme')});
    add('cache',fn('Victron cache','cache',0),810,650);
    const inverter = rs?'acsystem/0':'vebus/276';
    const inputs = {
        gridTotal:['grid/0','/Ac/Power'], batteryW:['system','/Dc/Battery/Power'],
        batterySoc:['system','/Dc/Battery/Soc'],batteryV:['system','/Dc/Battery/Voltage'],
        batteryCap:['system','/Dc/Battery/Capacity'], SOH:['battery/512','/Soh'],
        ccl:['battery/512','/Info/MaxChargeCurrent'],dcl:['battery/512','/Info/MaxDischargeCurrent'],
        phase:[inverter,'/Ac/NumberOfPhases'],RatedPower:[inverter,rs?'/Ac/Out/L1/NominalInverterPower':'/Ac/Out/NominalInverterPower'],
        source:['system','/Ac/ActiveIn/Source'],mode:['settings','/Settings/DynamicEss/Mode'],
        active:['system','/DynamicEss/Active'],MinSOC:['settings','/Settings/CGwacs/BatteryLife/MinimumSocLimit'],
        pvDC1:rs?['multi/0','/Yield/Power']:['system','/Dc/Pv/Power'],
        energyDC1:[rs?'multi/0':'solarcharger/277','/Yield/System']
    };
    if(rs) inputs.acquired=['system','/DynamicEss/ChargeControlAcquired'];
    if(rs) inputs.rsMode=[inverter,'/Settings/Ess/Mode'];
    for(let i=1;i<=3;i++)inputs['ConsumL'+i]=['system','/Ac/Consumption/L'+i+'/Power'];
    let y=360;
    for(const [name,[service,path]] of Object.entries(inputs)){
        add('in_'+name,{type:'victron-input-custom',name,outputs:1,...bus(service,path)},180,y,'tag_'+name);
        add('tag_'+name,{type:'change',name:'Tag '+name,rules:[{t:'set',p:'topic',pt:'msg',to:name,tot:'str'}]},470,y,'cache');
        y+=50;
    }
    fs.writeFileSync('solis-'+profile+'.json',JSON.stringify(flow,null,2)+'\n');
}

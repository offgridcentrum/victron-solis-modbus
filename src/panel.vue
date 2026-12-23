<template>
  <div v-if="msg?.payload" class="pa-4">
    <h2>Accuregeling</h2>
    <div class="d-flex flex-wrap ga-2 my-3" role="group" aria-label="Kies accuregeling">
      <v-btn v-for="opt in [['dess','Alleen Dynamic ESS'],['hybrid','Hybride'],['tibber','Alleen Tibber']]" :key="opt[0]"
        :color="msg.payload.choice===opt[0]?'primary':undefined"
        :variant="msg.payload.choice===opt[0]?'flat':'outlined'"
        :aria-pressed="msg.payload.choice===opt[0]" :disabled="opt[0]!=='dess' && !msg.payload.configured"
        @click="send({topic:'policy',payload:opt[0]})">{{ opt[1] }}</v-btn>
    </div>
    <p aria-live="polite"><b>Actief · {{ msg.payload.stage==='running'?'Tibber':msg.payload.active===1?'Dynamic ESS':msg.payload.stage==='waiting'?'Omschakelen':'Geen bevestiging' }}</b></p>
    <p>{{ msg.payload.reason }}</p>
    <p v-if="!msg.payload.configured">Alleen uitlezen. Stel de Bridge en vermogenslimieten in.</p>
    <p v-else-if="msg.payload.choice==='hybrid'">Bij 0 W of een verlopen opdracht regelt Dynamic ESS.</p>
    <p v-else-if="msg.payload.choice==='tibber'">Ook 0 W telt mee. Na 5 minuten zonder nieuwe opdracht stopt Tibber en blijft Dynamic ESS uit.</p>
    <table style="width:100%;text-align:left">
      <tr v-for="row in [['Accu','soc','%'],['Accuvermogen','bat','W'],['Spanning','volt','V'],['Capaciteit','cap','Ah'],['PV','pv','W'],['Huis','load','W'],['Net','grid','W'],['Tibber-verzoek','request','W'],['AC-instelling','setpoint','W']]" :key="row[1]">
        <th>{{ row[0] }}</th><td>{{ msg.payload[row[1]] ?? '—' }} {{ row[2] }}</td>
      </tr>
    </table>
  </div>
</template>

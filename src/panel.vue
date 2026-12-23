<template>
  <div v-if="msg?.payload" class="pa-4">
    <h2>{{ msg.payload.reason }}</h2>
    <p>Dynamic ESS {{ msg.payload.mode == null ? 'onbekend' : msg.payload.mode ? 'aan' : 'uit' }}</p>
    <v-switch label="Tibber laten laden en ontladen" color="primary"
      :model-value="msg.payload.stage !== 'off'"
      :disabled="msg.payload.stage === 'off' && (!msg.payload.ready || msg.payload.request == null)"
      @update:model-value="v => send({topic:'select',payload:v})" />
    <p v-if="!msg.payload.ready">Controleer de Bridge, vermogenslimieten en meetpunten.</p>
    <p v-else-if="msg.payload.request == null">Wachten op een geldige Bridge-opdracht.</p>
    <table style="width:100%;text-align:left">
      <tr v-for="row in [['Accu','soc','%'],['Accuvermogen','bat','W'],['Spanning','volt','V'],['Capaciteit','cap','Ah'],['PV','pv','W'],['Huis','load','W'],['Net','grid','W'],['Tibber-verzoek','request','W'],['AC-instelling','setpoint','W']]" :key="row[1]">
        <th>{{ row[0] }}</th><td>{{ msg.payload[row[1]] ?? '—' }} {{ row[2] }}</td>
      </tr>
    </table>
  </div>
</template>

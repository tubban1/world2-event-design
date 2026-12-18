// Explicitly refresh standard output when the fixed demo version is changed.
// Tests compare the actual MCP response to this committed snapshot.
import fs from 'node:fs/promises';
import {runOrderDemo} from '../api/order-demo.mjs';
const cases={};
for(const order of [26,27,28,29]){
  const data=runOrderDemo(order);
  if(data.output.zipBase64){
    await fs.writeFile('public/demo-assets/order-29-output.zip',Buffer.from(data.output.zipBase64,'base64'));
    delete data.output.zipBase64;
  }
  cases[order]=data;
}
await fs.writeFile('public/demo-assets/demo-expected.json',JSON.stringify(cases,null,2)+'\n');

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const { AMPLIFY_APP_ID: appId, BFF_URL: bffUrl } = process.env;

if (!appId || !/^https:\/\/[^/]+\/?$/.test(bffUrl ?? '')) {
  console.error('Define AMPLIFY_APP_ID y BFF_URL (https://..., sin ruta al final).');
  process.exit(1);
}

const plantilla = readFileSync(new URL('../amplify-rewrites.json', import.meta.url), 'utf8');
const reglas = JSON.parse(plantilla.replaceAll('{{BFF_URL}}', bffUrl.replace(/\/$/, '')));

console.log('Reglas del repo:');
console.log(JSON.stringify(reglas, null, 2));

if (!process.argv.includes('--aplicar')) {
  console.log('\nNo se cambió nada. Para aplicarlas: npm run amplify:rewrites -- --aplicar');
  process.exit(0);
}

const aws = (...args) => execFileSync('aws', ['amplify', ...args, '--app-id', appId, '--output', 'json'], { encoding: 'utf8' });

try {
  console.log('\nReglas que había antes (guárdalas por si hay que regresar):');
  console.log(aws('get-app', '--query', 'app.customRules'));
  aws('update-app', '--custom-rules', JSON.stringify(reglas), '--query', 'app.appId');
  console.log('Reglas aplicadas.');
} catch (err) {
  console.error('No se pudieron aplicar las reglas:', err.stderr || err.message);
  process.exit(1);
}

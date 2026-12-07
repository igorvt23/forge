import { initializeApp, applicationDefault, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const projectId = process.env.FIREBASE_PROJECT_ID;
const apiKey = process.env.FIREBASE_WEB_API_KEY;
if (!projectId || !apiKey) throw new Error('Configure FIREBASE_PROJECT_ID, FIREBASE_WEB_API_KEY e a credencial administrativa no ambiente antes de executar.');
initializeApp({ projectId, credential: process.env.FIREBASE_PRIVATE_KEY
  ? cert({ projectId, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') })
  : applicationDefault() });
const auth = getAuth();
const email = 'igorvianat@gmail.com';
let account;
try { account = await auth.getUserByEmail(email); }
catch (failure) {
  if (failure.code !== 'auth/user-not-found') throw failure;
  account = await auth.createUser({ email });
}
await auth.setCustomUserClaims(account.uid, { ...account.customClaims, admin: true });
const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(apiKey)}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestType: 'PASSWORD_RESET', email }),
});
if (!response.ok) throw new Error('Admin preparado, mas o Firebase não enviou o e-mail. Confira Email/Password, configuração de e-mail e restrições da API key. Execute novamente após corrigir.');
console.log('Conta admin preparada. Firebase aceitou o envio do e-mail de cadastro de senha para ' + email + '.');

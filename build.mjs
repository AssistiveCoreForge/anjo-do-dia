// Gera index.html criptografado a partir de site.html e da senha em senha.txt.
// Uso: node build.mjs            (atualiza o conteudo com a mesma senha)
//      node build.mjs --trocar   (depois de editar senha.txt, para mudar a senha)
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {webcrypto as c} from 'node:crypto';
const args = process.argv.slice(2), force = args.includes('--trocar'), out = args.find(a => !a.startsWith('--')) || 'index.html';
const pw = (process.env.SENHA || readFileSync('senha.txt', 'utf8')).trim();
if (pw.length < 12) throw Error('Use uma senha com pelo menos 12 caracteres: o arquivo é público e pode ser atacado offline.');
// Se a senha foi trocada pelo site, senha.txt fica velha: evita voltar a senha antiga sem querer.
if (!force && existsSync(out)) {
  const m = readFileSync(out, 'utf8').match(/D=\{s:'([^']+)',i:'([^']+)',n:(\d+),d:'([^']+)'\}/), u = s => Buffer.from(s, 'base64');
  if (m) try {
    const k0 = await c.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    const k = await c.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: u(m[1]), iterations: +m[3]}, k0, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
    await c.subtle.decrypt({name: 'AES-GCM', iv: u(m[2])}, k, u(m[4]));
  } catch { console.error('senha.txt nao abre o ' + out + ' atual. Atualize senha.txt ou, para mudar a senha, use --trocar.'); process.exit(1); }
}
// Banco das anotacoes: endereco e chave ficam em banco.json (fora do Git) e entram no conteudo criptografado.
// Nunca gere outra chave no lugar da atual: as anotacoes existentes deixariam de abrir.
const bd = JSON.parse(readFileSync('banco.json', 'utf8'));
if (!/^[\w-]{43}$/.test(bd.cofre) || Buffer.from(bd.chave, 'base64').length !== 32 || (bd.url && !/^https:\/\/[\w.-]+\.(firebaseio\.com|firebasedatabase\.app)\/?$/.test(bd.url) && !process.env.TESTE)) throw Error('banco.json invalido');
if (!bd.url) console.warn('Aviso: banco.json sem url; as anotacoes ficam so em cada aparelho.');
const src = readFileSync('site.html', 'utf8');
if (src.split('/*BANCO*/null').length !== 2) throw Error('marcador BANCO ausente em site.html');
const site = src.replace('/*BANCO*/null', () => JSON.stringify({url: bd.url, cofre: bd.cofre, chave: bd.chave}));
const ITER = 600000, salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
const base = await c.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
const key = await c.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt']);
const data = await c.subtle.encrypt({name: 'AES-GCM', iv}, key, Buffer.from(site));
const PWA = '<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png" type="image/png"><link rel="apple-touch-icon" href="icon-apple.png"><meta name="theme-color" content="#0d0b12"><meta name="apple-mobile-web-app-title" content="Anjo do dia">';
const b = x => Buffer.from(x).toString('base64');
writeFileSync(out, `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Acesso restrito</title>
${PWA}
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Alegreya+Sans:wght@400;500;700&family=Grenze+Gotisch:wght@500;600&display=swap">
<style>
:root{color-scheme:dark}*{box-sizing:border-box}html,body{height:100%}
body{margin:0;display:grid;place-items:center;padding:20px;background:#0d0b12;color:#ece8f2;font:17px/1.5 "Alegreya Sans",Candara,sans-serif}
form{width:min(100%,340px);display:grid;gap:14px}
h1{font:600 42px/1.05 "Grenze Gotisch",serif;margin:0 0 8px}
label{display:grid;gap:6px;color:#a9a0ba}.r{display:flex;align-items:center;gap:10px;min-height:44px}
input,button{font:500 17px "Alegreya Sans",Candara,sans-serif}
#pw{width:100%;min-height:48px;padding:0 12px;background:#08070b;color:#ece8f2;border:1px solid #6b6080;border-radius:4px}
#keep,#ver{width:20px;height:20px;accent-color:#e5594c}
button{min-height:48px;border:0;border-radius:4px;background:#e5594c;color:#14060a;font-weight:700;cursor:pointer}button:disabled{opacity:.6}.g{background:none;border:1px solid #6b6080;color:#ece8f2}#gm{margin:0;color:#a9a0ba}
:focus-visible{outline:3px solid #ece8f2;outline-offset:2px}#msg{margin:0;min-height:26px;color:#ff9489}
</style>
</head>
<body>
<form id="gate">
<h1>Acesso restrito</h1>
<label for="pw">Senha<input id="pw" autocapitalize="none" autocorrect="off" spellcheck="false" type="password" autocomplete="current-password" required autofocus></label>
<label class="r"><input id="ver" type="checkbox">Mostrar senha</label>
<label class="r"><input id="keep" type="checkbox">Lembrar neste aparelho</label>
<button id="go">Entrar</button>
<p id="msg" role="alert"></p>
<button type="button" id="gi" class="g" hidden>Instalar app</button>
<p id="gm" role="status" hidden></p>
</form>
<script>
(()=>{
const D={s:'${b(salt)}',i:'${b(iv)}',n:${ITER},d:'${b(data)}'},K='anjos-chave',H='${PWA}';
// o convite de instalacao pode chegar antes de a senha ser digitada
addEventListener('beforeinstallprompt',e=>{e.preventDefault();window.convite=e;const b=document.getElementById('gi');if(b)b.hidden=false});
const alone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
document.getElementById('gi').hidden=alone||!ios;
document.getElementById('gi').addEventListener('click',async()=>{const b=document.getElementById('gi'),t=document.getElementById('gm');
  if(window.convite){const c=window.convite;window.convite=null;b.hidden=true;try{await c.prompt()}catch{}}
  else{t.hidden=false;t.textContent='No iPhone ou iPad, toque em Compartilhar e depois em “Adicionar à Tela de Início”.'}});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
const $=i=>document.getElementById(i),un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),S=crypto.subtle;
const drop=()=>{try{sessionStorage.removeItem(K);localStorage.removeItem(K)}catch{}};
const open=async raw=>{
  const k=await S.importKey('raw',raw,'AES-GCM',false,['decrypt']);
  const h=new TextDecoder().decode(await S.decrypt({name:'AES-GCM',iv:un(D.i)},k,un(D.d)));
  return()=>{document.open();document.write(h.replace('<head>',()=>'<head>'+H));document.close()}};
$('ver').addEventListener('change',()=>{$('pw').type=$('ver').checked?'text':'password'});
$('gate').addEventListener('submit',async e=>{
  e.preventDefault();$('go').disabled=true;$('msg').textContent='';
  try{
    const p=await S.importKey('raw',new TextEncoder().encode($('pw').value.trim()),'PBKDF2',false,['deriveBits']);
    const raw=new Uint8Array(await S.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:un(D.s),iterations:D.n},p,256));
    const show=await open(raw);
    try{($('keep').checked?localStorage:sessionStorage).setItem(K,btoa(String.fromCharCode(...raw)))}catch{}
    show();
  }catch{$('msg').textContent='Senha incorreta. Tente de novo.';$('go').disabled=false;$('pw').select()}
});
let k;try{k=sessionStorage.getItem(K)||localStorage.getItem(K)}catch{}
// espera a pagina carregar: durante a leitura, document.open() nao substitui o documento
if(k)addEventListener('load',()=>setTimeout(()=>Promise.resolve().then(()=>open(un(k))).then(f=>f(),drop)));
})();
</script>
</body>
</html>
`);
console.log('gerado', out);

// Logged-in viewers: a private email-to-person file becomes per-viewer home charts and
// "Path to" breadcrumbs, chosen in the browser from the auth layer's identity endpoint.
import crypto from 'node:crypto'
import fs from 'node:fs'

// The browser computes the same hash, so emails never reach the built site.
const SALT = 'kinsite-viewer:'
const normal = email => email.trim().toLowerCase()
export const viewerHash = email => crypto.createHash('sha256').update(SALT + normal(email)).digest('hex')

export function readViewers(file, indi, warn) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.values(raw).some(v => typeof v !== 'string')) {
    throw new Error(`viewers must map each email to a person ID, like {"name@example.org": "I1"} (in ${file})`)
  }
  const byHash = {}, unknown = new Set(), hidden = new Set()
  for (const [email, ref] of Object.entries(raw)) {
    const id = ref.replace(/^@|@$/g, '')
    if (!indi.has(id)) unknown.add(id)
    else if (indi.get(id).private) hidden.add(id)
    else byHash[viewerHash(email)] = id
  }
  for (const id of unknown) warn(`viewers: no person @${id}@ in the GEDCOM; that login keeps the default focus`)
  // A chart centered on "Private" helps no one, and viewers are mostly living people.
  for (const id of hidden) warn(`viewers: @${id}@ is anonymized as living (anonymizeLiving); that login keeps the default focus`)
  return { byHash, ids: [...new Set(Object.values(byHash))] }
}

// Each .home block holds the default content plus <template data-viewer=ID> alternatives.
export const viewerScript = (byHash, identity) => `(function(){
var H=${JSON.stringify(byHash)},K='kinsite-viewer';
function apply(id){if(!id)return;[].forEach.call(document.querySelectorAll('.home'),function(h){
var t=h.querySelector('template[data-viewer="'+id+'"]');if(t)h.replaceChildren(t.content.cloneNode(true));});}
function keep(id){try{sessionStorage.setItem(K,id);}catch(e){}apply(id);}
var known=null;try{known=sessionStorage.getItem(K);}catch(e){}
if(known!==null)return apply(known);
fetch(${JSON.stringify(identity)},{credentials:'same-origin'}).then(function(r){if(!r.ok)throw r;return r.json();})
.then(function(who){if(!who||typeof who.email!=='string')return keep('');
return crypto.subtle.digest('SHA-256',new TextEncoder().encode(${JSON.stringify(SALT)}+who.email.trim().toLowerCase()))
.then(function(b){keep(H[[].map.call(new Uint8Array(b),function(x){return(x<16?'0':'')+x.toString(16);}).join('')]||'');});})
.catch(function(){});
})();
`

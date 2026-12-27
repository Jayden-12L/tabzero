import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAfn3fgRWN0Pu5pTcotr9cNxBvlRA-6QYw",
  authDomain: "tabzero-b2d9f.firebaseapp.com",
  projectId: "tabzero-b2d9f",
  storageBucket: "tabzero-b2d9f.firebasestorage.app",
  messagingSenderId: "672617552879",
  appId: "1:672617552879:web:ab5c5dd62180be1704f41a",
  measurementId: "G-HYMJWGRB18"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], KEY='tabzero.v1';
let data;try{data=JSON.parse(localStorage.getItem(KEY))||{links:[],collections:[]}}catch{data={links:[],collections:[]}}
data.links=Array.isArray(data.links)?data.links:[];
data.collections=Array.isArray(data.collections)?data.collections:[];
data.deletedLinks=Array.isArray(data.deletedLinks)?data.deletedLinks:[];
data.links.forEach(l=>{if(!Array.isArray(l.tags))l.tags=[];if(typeof l.archived!=='boolean')l.archived=false;});
let selectedIds=new Set(),selectionMode=false,sortMode='newest';
let user=null, cloudReady=false, view='all',collectionId='',layout='grid',newest=true,timer,authMode='signin',saving=false,editingCollectionId='',editingLinkId='',editingLinkField='';
function domain(url){try{let h=new URL(url).hostname;return h.startsWith('www.')?h.slice(4):h}catch{return 'website'}}
const metadataCache=new Map();
async function fetchMetadata(url){if(metadataCache.has(url))return metadataCache.get(url);const endpoint='https://api.microlink.io/?url='+encodeURIComponent(url);const response=await fetch(endpoint);if(!response.ok)throw new Error(response.status===429?'Metadata limit reached for today.':'Could not fetch this page’s details.');const result=await response.json();if(result.status!=='success'||!result.data)throw new Error(result.message||'This website did not provide preview details.');const m=result.data;const details={title:m.title||'',description:m.description||'',image:m.image?.url||'',favicon:m.logo?.url||('https://www.google.com/s2/favicons?domain='+encodeURIComponent(new URL(url).hostname)+'&sz=64')};metadataCache.set(url,details);return details;}
function titleFrom(url){try{let p=new URL(url).pathname.split('/').filter(Boolean).pop();if(!p)return domain(url);p=decodeURIComponent(p).replaceAll('-',' ').replaceAll('_',' ');let dot=p.lastIndexOf('.');if(dot>0)p=p.slice(0,dot);return p.replace(/\b[a-z]/g,c=>c.toUpperCase())}catch{return 'Saved link'}}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function toast(s){let t=$('#toast');t.textContent=s;t.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),2600)}
function modal(id,open){$('#'+id).hidden=!open;if(open&&id==='save-modal')setTimeout(()=>$('#url').focus(),40)}
function askConfirmation(message,heading='Are you sure?'){return new Promise(resolve=>{const box=$('#confirm-modal');$('#confirm-title').textContent=heading;$('#confirm-message').textContent=message;const finish=value=>{box.hidden=true;$('#confirm-cancel').onclick=null;$('#confirm-cancel-action').onclick=null;$('#confirm-accept').onclick=null;box.onclick=null;resolve(value)};$('#confirm-cancel').onclick=()=>finish(false);$('#confirm-cancel-action').onclick=()=>finish(false);$('#confirm-accept').onclick=()=>finish(true);box.onclick=e=>{if(e.target===box)finish(false)};box.hidden=false;});}
function localSave(){localStorage.setItem(KEY,JSON.stringify(data))}
async function persist(){localSave();render();if(user&&cloudReady){try{await setDoc(doc(db,'users',user.uid,'library','main'),{links:data.links,collections:data.collections,deletedLinks:data.deletedLinks,updatedAt:new Date().toISOString()});}catch(e){console.error(e);toast('Cloud sync failed. Check your connection.')}}}
async function loadLibrary(u){cloudReady=false;try{const ref=doc(db,'users',u.uid,'library','main');const snap=await getDoc(ref);if(snap.exists()){const cloud=snap.data();data={links:Array.isArray(cloud.links)?cloud.links:[],collections:Array.isArray(cloud.collections)?cloud.collections:[],deletedLinks:Array.isArray(cloud.deletedLinks)?cloud.deletedLinks:[]};data.links.forEach(l=>{if(!Array.isArray(l.tags))l.tags=[];if(typeof l.archived!=='boolean')l.archived=false;});}else{await setDoc(ref,{links:data.links,collections:data.collections,updatedAt:new Date().toISOString()});}cloudReady=true;localSave();render();toast('Your library is synced.');}catch(e){console.error(e);toast('Could not load cloud library. Check Firestore rules.');}}
function render(){let cn=$('#collections');cn.innerHTML=data.collections.length?data.collections.map(c=>'<div class="collection-item"><button class="nav '+(view==='collection'&&collectionId===c.id?'active':'')+'" data-collection="'+esc(c.id)+'">▧ <span>'+esc(c.name)+'</span><b>'+data.links.filter(l=>l.collectionId===c.id).length+'</b></button><div class="collection-tools"><button type="button" data-collection-action="edit" data-id="'+esc(c.id)+'" title="Rename collection">✎</button><button type="button" data-collection-action="delete" data-id="'+esc(c.id)+'" title="Delete collection">×</button></div></div>').join(''):'<small>Your collections will appear here.</small>';
let select=$('#collection-select'),old=select.value;select.innerHTML='<option value="">No collection</option>'+data.collections.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');select.value=old;
$('#count').textContent=data.links.filter(l=>!l.archived).length;let links=[...data.links];if(view==='archive')links=links.filter(l=>l.archived);else links=links.filter(l=>!l.archived);if(view==='trash')links=[...data.deletedLinks];else if(view==='favorites')links=links.filter(l=>l.favorite);else if(view==='collection')links=links.filter(l=>l.collectionId===collectionId);else if(view==='recent')links=links.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,8);let q=$('#search').value.trim().toLowerCase();if(q)links=links.filter(l=>(l.title+' '+l.description+' '+l.url+' '+l.note+' '+domain(l.url)+' '+(l.tags||[]).join(' ')).toLowerCase().includes(q));if(sortMode==='alpha')links.sort((a,b)=>(a.title||'').localeCompare(b.title||''));else links.sort((a,b)=>(b.createdAt.localeCompare(a.createdAt))*(sortMode==='newest'?1:-1));
$('#grid').classList.toggle('list',layout==='list');$('#grid').innerHTML=links.map(l=>{let d=domain(l.url),c=data.collections.find(x=>x.id===l.collectionId);return '<article class="card '+(selectedIds.has(l.id)?'selected':'')+'"><div class="preview">'+(l.image?'<img class="preview-image" src="'+esc(l.image)+'" alt="" loading="lazy" onerror="this.style.display=\'none\'">':'<div class="orb">'+esc(d[0].toUpperCase())+'</div>')+'<span class="domain">'+esc(d)+'</span></div><div class="card-body"><div class="card-top">'+(selectionMode?'<label class="select-card"><input type="checkbox" data-select="'+l.id+'" '+(selectedIds.has(l.id)?'checked':'')+' aria-label="Select link"></label>':'')+'<span class="site">'+(l.favicon?'<img class="favicon" src="'+esc(l.favicon)+'" alt="" onerror="this.style.display=\'none\'">':'')+esc(d)+'</span><div class="actions"><button class="'+(l.favorite?'fav':'')+'" data-action="fav" data-id="'+l.id+'" title="Favorite">'+(l.favorite?'♥':'♡')+'</button><div class="more-wrap"><button data-action="menu" data-id="'+l.id+'" title="More options" aria-expanded="false">···</button><div class="more-menu" data-menu="'+l.id+'" hidden>'+ (view==='trash'?'<button data-action="restore" data-id="'+l.id+'">Restore link</button><button data-action="permanent-delete" data-id="'+l.id+'">Delete permanently</button>':'<button data-action="rename" data-id="'+l.id+'">Rename link</button><button data-action="note" data-id="'+l.id+'">Edit note</button>'+'<button data-action="delete-note" data-id="'+l.id+'">Delete link</button>'+'<button data-action="tags" data-id="'+l.id+'">Edit tags</button>'+(l.archived?'<button data-action="unarchive" data-id="'+l.id+'">Unarchive</button>':'<button data-action="archive" data-id="'+l.id+'">Archive</button>')+'<button data-action="delete" data-id="'+l.id+'">Move to trash</button>')+'</div></div></div></div><h3>'+esc(l.title)+'</h3>'+(l.description?'<p class="description">'+esc(l.description)+'</p>':'')+(l.note?'<p class="note">'+esc(l.note)+'</p>':'')+((l.tags&&l.tags.length)?'<div class="tag-list">'+l.tags.map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+'</div>':'')+'<div class="card-foot"><span class="date">'+new Date(l.createdAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})+'</span><select class="card-collection" data-move="'+l.id+'" aria-label="Move to collection"><option value="">No collection</option>'+data.collections.map(x=>'<option value="'+esc(x.id)+'" '+(l.collectionId===x.id?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></div><a class="url" href="'+esc(l.url)+'" target="_blank" rel="noopener noreferrer">'+esc(l.url)+'</a></div></article>'}).join('');
$('#empty').hidden=links.length>0||view!=='all';$('#grid').hidden=links.length===0;$('#no-results').hidden=links.length>0||(view==='all'&&!data.links.length);$('#result-count').textContent=(view==='favorites'?'FAVORITES':view==='recent'?'RECENTLY SAVED':view==='collection'?'COLLECTION':'YOUR LIBRARY')+' · '+links.length+' LINKS';
let name=view==='collection'?(data.collections.find(c=>c.id===collectionId)?.name||'Collection'):view==='favorites'?'Favorites':view==='recent'?'Recently saved':view==='archive'?'Archived':view==='trash'?'Recently deleted':'All saved';$('#title').innerHTML=esc(name)+'<span>.</span>';$('#crumb').textContent=name;$('#subtitle').textContent=view==='favorites'?'The links you want to keep closest.':view==='recent'?'Freshly added to your corner of the internet.':view==='collection'?'A little corner, organized your way.':view==='archive'?'Out of the way, but still easy to find.':view==='trash'?'Restore something or permanently remove it.':'Good finds deserve to be found again.';$$('.nav[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));$$('.layout').forEach(b=>b.classList.toggle('active',b.dataset.layout===layout));$('#clear').style.display=q?'block':'none';
$('#bulk-toggle').textContent=selectionMode?'Cancel selection':'Select links';
$('#bulk-bar').hidden=!selectionMode;
$('#bulk-count').textContent=selectedIds.size+' selected';
$('#bulk-archive').textContent=view==='archive'?'Unarchive selected':'Archive selected';
$('#bulk-delete').textContent=view==='trash'?'Delete permanently':'Move to trash';
$('#bulk-restore').hidden=view!=='trash';
$('#bulk-archive').hidden=view==='trash';
$('#bulk-delete').hidden=view==='trash'&&selectedIds.size===0;
}
async function addLink(url,name,note,cid){url=url.trim();if(!(url.startsWith('https://')||url.startsWith('http://')))throw Error('Use a link starting with https:// or http://');if(data.links.some(l=>l.url.toLowerCase()===url.toLowerCase()))throw Error('You already saved this link.');let metadata={};$('#metadata-status').textContent='Fetching page details…';$('#metadata-status').hidden=false;try{metadata=await fetchMetadata(url)}catch(err){console.warn('Metadata unavailable:',err.message);$('#metadata-status').textContent=err.message+' Saving the link anyway.';}const chosenTitle=name.trim()||metadata.title||titleFrom(url);data.links.unshift({id:Date.now().toString()+Math.random().toString(16).slice(2),url,title:chosenTitle,description:metadata.description||'',image:metadata.image||'',favicon:metadata.favicon||('https://www.google.com/s2/favicons?domain='+encodeURIComponent(new URL(url).hostname)+'&sz=64'),note:note.trim(),collectionId:cid,favorite:false,createdAt:new Date().toISOString()});await persist();$('#metadata-status').hidden=true;toast(user?'Saved and synced.':'Saved on this device. Sign in to sync across devices.')}
function authOpen(){authMode='signin';updateAuthMode();modal('auth-modal',true)}
function updateAuthMode(){$('#auth-title').textContent=authMode==='signin'?'Welcome to TabZero.':'Create your account.';$('#auth-submit').textContent=authMode==='signin'?'Sign in →':'Create account →';$('#auth-switch').textContent=authMode==='signin'?'Create account':'I already have an account';$('#auth-error').hidden=true}
$('#account-button').onclick=()=>user?signOut(auth).then(()=>toast('Signed out.')):authOpen();
$('#auth-switch').onclick=()=>{authMode=authMode==='signin'?'signup':'signin';updateAuthMode()};
$('#auth-form').onsubmit=async e=>{e.preventDefault();$('#auth-error').hidden=true;const email=$('#auth-email').value.trim(),password=$('#auth-password').value;$('#auth-submit').disabled=true;try{await setPersistence(auth,browserLocalPersistence);if(authMode==='signup')await createUserWithEmailAndPassword(auth,email,password);else await signInWithEmailAndPassword(auth,email,password);modal('auth-modal',false);e.target.reset();}catch(err){$('#auth-error').textContent=err.code==='auth/email-already-in-use'?'That email already has an account. Try signing in.':err.code==='auth/invalid-credential'?'Email or password is incorrect.':err.code==='auth/weak-password'?'Use a password with at least 6 characters.':err.message;$('#auth-error').hidden=false;}finally{$('#auth-submit').disabled=false}};
$('#url').addEventListener('input',()=>{metadataCache.clear();$('#metadata-status').hidden=true});
['save-open','save-main','first-save'].forEach(id=>$('#'+id).onclick=()=>modal('save-modal',true));$('#collection-open').onclick=()=>{editingCollectionId='';$('#collection-modal-title').textContent='New collection.';$('#collection-submit').textContent='Create collection →';$('#collection-name').value='';modal('collection-modal',true)};
$$('[data-close]').forEach(b=>b.onclick=()=>modal(b.dataset.close,false));$$('.backdrop').forEach(b=>b.onclick=e=>{if(e.target===b)modal(b.id,false)});
$('#save-form').onsubmit=async e=>{e.preventDefault();const submit=e.target.querySelector('button[type=submit]');submit.disabled=true;submit.textContent='Fetching details…';try{await addLink($('#url').value,$('#name').value,$('#note').value,$('#collection-select').value);e.target.reset();modal('save-modal',false)}catch(err){toast(err.message)}finally{submit.disabled=false;submit.textContent='Save link →';$('#metadata-status').hidden=true}};
$('#edit-link-form').onsubmit=async e=>{e.preventDefault();const l=(view==='trash'?data.deletedLinks:data.links).find(x=>x.id===editingLinkId);if(!l)return;const value=$('#edit-link-value').value.trim();if(editingLinkField==='rename'){if(!value)return toast('A title cannot be empty.');l.title=value;}else if(editingLinkField==='note'){l.note=value;}else if(editingLinkField==='tags'){l.tags=[...new Set(value.split(',').map(t=>t.trim()).filter(Boolean))];}await persist();modal('edit-link-modal',false);toast(editingLinkField==='rename'?'Link renamed.':editingLinkField==='note'?'Note updated.':'Tags updated.');editingLinkId='';editingLinkField='';};
$('#collection-form').onsubmit=async e=>{e.preventDefault();let n=$('#collection-name').value.trim();if(!n)return;if(data.collections.some(c=>c.id!==editingCollectionId&&c.name.toLowerCase()===n.toLowerCase()))return toast('That collection already exists.');if(editingCollectionId){let c=data.collections.find(x=>x.id===editingCollectionId);if(c)c.name=n;toast('Collection renamed.');}else{data.collections.push({id:Date.now().toString()+Math.random().toString(16).slice(2),name:n});toast('Collection created.');}await persist();e.target.reset();modal('collection-modal',false);editingCollectionId=''};
$$('.nav[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;collectionId='';selectedIds.clear();selectionMode=false;render()});$('#collections').onclick=async e=>{let action=e.target.closest('[data-collection-action]');if(action){let c=data.collections.find(x=>x.id===action.dataset.id);if(!c)return;if(action.dataset.collectionAction==='edit'){editingCollectionId=c.id;$('#collection-modal-title').textContent='Rename collection.';$('#collection-submit').textContent='Save changes →';$('#collection-name').value=c.name;modal('collection-modal',true);}else if(await askConfirmation('Saved links will stay in your library, but they will no longer belong to this collection.','Delete collection?')){data.collections=data.collections.filter(x=>x.id!==c.id);data.links.forEach(l=>{if(l.collectionId===c.id)l.collectionId=''});if(collectionId===c.id){view='all';collectionId=''}persist().then(()=>toast('Collection deleted.'));}return;}let b=e.target.closest('[data-collection]');if(b){view='collection';collectionId=b.dataset.collection;render()}};
$('#grid').addEventListener('change',async e=>{let check=e.target.closest('[data-select]');if(check){if(check.checked)selectedIds.add(check.dataset.select);else selectedIds.delete(check.dataset.select);$('#bulk-count').textContent=selectedIds.size+' selected';$('#bulk-delete').hidden=view==='trash'&&selectedIds.size===0;return;}let s=e.target.closest('[data-move]');if(!s)return;let l=data.links.find(x=>x.id===s.dataset.move);if(!l)return;l.collectionId=s.value;await persist();toast(s.value?'Link moved to collection.':'Link removed from collection.')});
$('#bulk-toggle').onclick=()=>{selectionMode=!selectionMode;selectedIds.clear();render()};
$('#bulk-archive').onclick=async()=>{if(!selectedIds.size)return toast('Select at least one link.');const restore=view==='archive';data.links.forEach(l=>{if(selectedIds.has(l.id))l.archived=!restore;});selectedIds.clear();selectionMode=false;await persist();toast(restore?'Links unarchived.':'Links archived.')};
$('#bulk-delete').onclick=async()=>{if(!selectedIds.size)return toast('Select at least one link.');if(view==='trash'){if(!await askConfirmation('This permanently removes the selected links. This cannot be undone.','Delete permanently?'))return;data.deletedLinks=data.deletedLinks.filter(l=>!selectedIds.has(l.id));}else{if(!await askConfirmation('The selected links will disappear from All saved and move to Recently deleted. You can restore them later.','Move links to Recently deleted?'))return;const moved=data.links.filter(l=>selectedIds.has(l.id));data.links=data.links.filter(l=>!selectedIds.has(l.id));data.deletedLinks.unshift(...moved.map(l=>({...l,deletedAt:new Date().toISOString()})));}selectedIds.clear();selectionMode=false;await persist();toast('Bulk action complete.')};
$('#bulk-restore').onclick=async()=>{if(!selectedIds.size)return toast('Select at least one link.');const restored=data.deletedLinks.filter(l=>selectedIds.has(l.id)).map(l=>{delete l.deletedAt;l.archived=false;return l});data.deletedLinks=data.deletedLinks.filter(l=>!selectedIds.has(l.id));data.links.unshift(...restored);selectedIds.clear();selectionMode=false;await persist();toast('Links restored.')};
$('#grid').onclick=async e=>{
  const b=e.target.closest('[data-action]');
  if(!b){
    if(!e.target.closest('.more-wrap'))$$('.more-menu').forEach(m=>{m.hidden=true;m.closest('.more-wrap')?.querySelector('[data-action="menu"]')?.setAttribute('aria-expanded','false')});
    return;
  }
  if(b.dataset.action==='menu'){
    const wrap=b.closest('.more-wrap');
    const menu=wrap?.querySelector('.more-menu');
    if(!menu)return;
    const wasOpen=!menu.hidden;
    $$('.more-menu').forEach(m=>{m.hidden=true;m.closest('.more-wrap')?.querySelector('[data-action="menu"]')?.setAttribute('aria-expanded','false')});
    if(!wasOpen){menu.hidden=false;b.setAttribute('aria-expanded','true')}
    return;
  }
  const l=(view==='trash'?data.deletedLinks:data.links).find(x=>x.id===b.dataset.id);
  if(!l)return;
  if(b.dataset.action==='rename'||b.dataset.action==='note'||b.dataset.action==='tags'){
    editingLinkId=l.id;editingLinkField=b.dataset.action;
    const config={rename:['Rename link.','Give this link a name',l.title||''],note:['Edit note.','Your note',l.note||''],tags:['Edit tags.','Separate tags with commas', (l.tags||[]).join(', ')]}[editingLinkField];
    $('#edit-link-title').textContent=config[0];$('#edit-link-label').textContent=config[1];$('#edit-link-value').value=config[2];
    $('#edit-link-value').placeholder=editingLinkField==='tags'?'e.g. read later, useful, ideas':'';
    modal('edit-link-modal',true);
  }else if(b.dataset.action==='delete-note'){
    if(!await askConfirmation('This link will disappear from All saved and move to Recently deleted. You can restore it later.','Move link to Recently deleted?'))return;
    data.links=data.links.filter(x=>x.id!==l.id);
    data.deletedLinks.unshift({...l,deletedAt:new Date().toISOString()});
    await persist();toast('Moved to Recently deleted.');
  }else if(b.dataset.action==='archive'||b.dataset.action==='unarchive'){
    l.archived=b.dataset.action==='archive';await persist();toast(l.archived?'Link archived.':'Link restored to your library.');
  }else if(b.dataset.action==='fav'){
    l.favorite=!l.favorite;await persist();toast(l.favorite?'Added to favorites.':'Removed from favorites.');
  }else if(b.dataset.action==='delete'&&await askConfirmation('This link will disappear from All saved and move to Recently deleted. You can restore it later.','Move link to Recently deleted?')){
    data.links=data.links.filter(x=>x.id!==l.id);data.deletedLinks.unshift({...l,deletedAt:new Date().toISOString()});await persist();toast('Moved to Recently deleted.');
  }else if(b.dataset.action==='restore'){
    data.deletedLinks=data.deletedLinks.filter(x=>x.id!==l.id);delete l.deletedAt;l.archived=false;data.links.unshift(l);await persist();toast('Link restored.');
  }else if(b.dataset.action==='permanent-delete'&&await askConfirmation('This permanently removes the link. This cannot be undone.','Delete permanently?')){
    data.deletedLinks=data.deletedLinks.filter(x=>x.id!==l.id);await persist();toast('Permanently deleted.');
  }
}
$('#search').oninput=render;$('#clear').onclick=$('#reset').onclick=()=>{$('#search').value='';render()};$$('.layout').forEach(b=>b.onclick=()=>{layout=b.dataset.layout;render()});$('#sort').onclick=()=>{sortMode=sortMode==='newest'?'oldest':sortMode==='oldest'?'alpha':'newest';$('#sort').textContent=(sortMode==='newest'?'Newest first':sortMode==='oldest'?'Oldest first':'A–Z')+'⌄';render()};
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();modal('save-modal',true)}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='f'){e.preventDefault();$('#search').focus()}if(e.key==='Escape'){$$('.backdrop').forEach(b=>modal(b.id,false));if(selectionMode){selectionMode=false;selectedIds.clear();render()}}if(e.key==='/'&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)){e.preventDefault();$('#search').focus()}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='b'){e.preventDefault();$('#bulk-toggle').click()}});

function parseCsv(text){
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(ch==='"')quoted=false;else cell+=ch;}else if(ch==='"')quoted=true;else if(ch===','){row.push(cell);cell='';}else if(ch==='\\n'){row.push(cell);rows.push(row);row=[];cell='';}else if(ch!=='\\r')cell+=ch;}
  if(cell.length||row.length){row.push(cell);rows.push(row);}
  if(!rows.length)return [];
  const headers=rows.shift().map(x=>x.trim().toLowerCase());
  const col=(names)=>headers.findIndex(h=>names.some(n=>h===n||h.includes(n)));
  const ui=col(['url','link','website']);const ti=col(['title','name']);const di=col(['description','note']);const gi=col(['tags','tag']);
  if(ui<0)return [];
  return rows.map(r=>({url:(r[ui]||'').trim(),title:ti>=0?(r[ti]||'').trim():'',description:di>=0?(r[di]||'').trim():'',tags:gi>=0?(r[gi]||'').split(/[;,]/).map(t=>t.trim()).filter(Boolean):[]}));
}
function parseDiigoFile(text,fileName){
  if(fileName.toLowerCase().endsWith('.csv'))return parseCsv(text);
  const parsed=new DOMParser().parseFromString(text,'text/html');
  return [...parsed.querySelectorAll('a[href]')].map(a=>{
    const url=a.getAttribute('href')||'';
    const tags=(a.getAttribute('tags')||a.getAttribute('TAGS')||'').split(/[;,]/).map(t=>t.trim()).filter(Boolean);
    let description='';let next=a.parentElement?.nextElementSibling;
    if(next?.tagName==='DD')description=next.textContent.trim();
    return {url,title:a.textContent.trim(),description,tags};
  }).filter(x=>x.url);
}
$('#import-open').onclick=()=>{if(!user||!cloudReady){toast('Sign in to your TabZero account before importing.');authOpen();return;}$('#import-file').value='';$('#import-status').hidden=true;modal('import-modal',true)};
$('#import-form').onsubmit=async e=>{
  e.preventDefault();
  if(!user||!cloudReady){toast('Sign in before importing so your bookmarks sync.');return;}
  const file=$('#import-file').files[0];if(!file)return;
  const submit=$('#import-submit');submit.disabled=true;submit.textContent='Importing…';
  try{
    const records=parseDiigoFile(await file.text(),file.name);
    if(!records.length)throw new Error('No bookmarks found. Choose a Diigo HTML or CSV export.');
    const existing=new Set([...data.links,...data.deletedLinks].map(l=>(l.url||'').toLowerCase()));
    const added=[];
    for(const item of records){
      let url=(item.url||'').trim();
      if(!/^https?:\\/\\//i.test(url)||existing.has(url.toLowerCase()))continue;
      existing.add(url.toLowerCase());
      added.push({id:Date.now().toString()+Math.random().toString(16).slice(2),url,title:item.title||titleFrom(url),description:item.description||'',image:'',favicon:'https://www.google.com/s2/favicons?domain='+encodeURIComponent(new URL(url).hostname)+'&sz=64',note:'',tags:item.tags||[],collectionId:'',favorite:false,archived:false,createdAt:new Date().toISOString()});
    }
    if(!added.length)throw new Error('No new links to import. They may already be in your library, or the file format may not be recognized.');
    data.links.unshift(...added);await persist();modal('import-modal',false);toast('Imported '+added.length+' bookmarks and synced your library.');
  }catch(err){$('#import-status').textContent=err.message;$('#import-status').hidden=false;}
  finally{submit.disabled=false;submit.textContent='Import bookmarks →';}
};
\nonAuthStateChanged(auth,async u=>{user=u||null;cloudReady=false;const headerAvatar=$('#header-avatar');if(user){const initial=(user.displayName||user.email||'U').trim().charAt(0).toUpperCase();$('#profile-avatar').textContent=initial;$('#profile-name').textContent=user.displayName||user.email||'My library';$('#profile-status').textContent='Cloud library';$('#account-button').textContent='Sign out';if(headerAvatar){headerAvatar.textContent=initial;headerAvatar.style.display='grid';headerAvatar.title=user.email||'Signed in';}await loadLibrary(user);}else{$('#profile-avatar').textContent='';$('#profile-name').textContent='My library';$('#profile-status').textContent='Saved on this device';$('#account-button').textContent='Sign in';if(headerAvatar)headerAvatar.style.display='none';render();}});
render();

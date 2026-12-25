import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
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
let user=null, cloudReady=false, view='all',collectionId='',layout='grid',newest=true,timer,authMode='signin',saving=false,editingCollectionId='';
function domain(url){try{let h=new URL(url).hostname;return h.startsWith('www.')?h.slice(4):h}catch{return 'website'}}
const metadataCache=new Map();
async function fetchMetadata(url){if(metadataCache.has(url))return metadataCache.get(url);const endpoint='https://api.microlink.io/?url='+encodeURIComponent(url);const response=await fetch(endpoint);if(!response.ok)throw new Error(response.status===429?'Metadata limit reached for today.':'Could not fetch this page’s details.');const result=await response.json();if(result.status!=='success'||!result.data)throw new Error(result.message||'This website did not provide preview details.');const m=result.data;const details={title:m.title||'',description:m.description||'',image:m.image?.url||'',favicon:m.logo?.url||('https://www.google.com/s2/favicons?domain='+encodeURIComponent(new URL(url).hostname)+'&sz=64')};metadataCache.set(url,details);return details;}
function titleFrom(url){try{let p=new URL(url).pathname.split('/').filter(Boolean).pop();if(!p)return domain(url);p=decodeURIComponent(p).replaceAll('-',' ').replaceAll('_',' ');let dot=p.lastIndexOf('.');if(dot>0)p=p.slice(0,dot);return p.replace(/\b[a-z]/g,c=>c.toUpperCase())}catch{return 'Saved link'}}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function toast(s){let t=$('#toast');t.textContent=s;t.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),2600)}
function modal(id,open){$('#'+id).hidden=!open;if(open&&id==='save-modal')setTimeout(()=>$('#url').focus(),40)}
function localSave(){localStorage.setItem(KEY,JSON.stringify(data))}
async function persist(){localSave();render();if(user&&cloudReady){try{await setDoc(doc(db,'users',user.uid,'library','main'),{links:data.links,collections:data.collections,updatedAt:new Date().toISOString()});}catch(e){console.error(e);toast('Cloud sync failed. Check your connection.')}}}
async function loadLibrary(u){cloudReady=false;try{const ref=doc(db,'users',u.uid,'library','main');const snap=await getDoc(ref);if(snap.exists()){const cloud=snap.data();data={links:Array.isArray(cloud.links)?cloud.links:[],collections:Array.isArray(cloud.collections)?cloud.collections:[]};}else{await setDoc(ref,{links:data.links,collections:data.collections,updatedAt:new Date().toISOString()});}cloudReady=true;localSave();render();toast('Your library is synced.');}catch(e){console.error(e);toast('Could not load cloud library. Check Firestore rules.');}}
function render(){let cn=$('#collections');cn.innerHTML=data.collections.length?data.collections.map(c=>'<div class="collection-item"><button class="nav '+(view==='collection'&&collectionId===c.id?'active':'')+'" data-collection="'+esc(c.id)+'">▧ <span>'+esc(c.name)+'</span><b>'+data.links.filter(l=>l.collectionId===c.id).length+'</b></button><div class="collection-tools"><button type="button" data-collection-action="edit" data-id="'+esc(c.id)+'" title="Rename collection">✎</button><button type="button" data-collection-action="delete" data-id="'+esc(c.id)+'" title="Delete collection">×</button></div></div>').join(''):'<small>Your collections will appear here.</small>';
let select=$('#collection-select'),old=select.value;select.innerHTML='<option value="">No collection</option>'+data.collections.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('');select.value=old;
$('#count').textContent=data.links.length;let links=[...data.links];if(view==='favorites')links=links.filter(l=>l.favorite);if(view==='collection')links=links.filter(l=>l.collectionId===collectionId);if(view==='recent')links=links.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,8);let q=$('#search').value.trim().toLowerCase();if(q)links=links.filter(l=>(l.title+' '+l.description+' '+l.url+' '+l.note+' '+domain(l.url)).toLowerCase().includes(q));links.sort((a,b)=>(b.createdAt.localeCompare(a.createdAt))*(newest?1:-1));
$('#grid').classList.toggle('list',layout==='list');$('#grid').innerHTML=links.map(l=>{let d=domain(l.url),c=data.collections.find(x=>x.id===l.collectionId);return '<article class="card"><div class="preview">'+(l.image?'<img class="preview-image" src="'+esc(l.image)+'" alt="" loading="lazy" onerror="this.style.display=\'none\'">':'<div class="orb">'+esc(d[0].toUpperCase())+'</div>')+'<span class="domain">'+esc(d)+'</span></div><div class="card-body"><div class="card-top"><span class="site">'+(l.favicon?'<img class="favicon" src="'+esc(l.favicon)+'" alt="" onerror="this.style.display=\'none\'">':'')+esc(d)+'</span><div class="actions"><button class="'+(l.favorite?'fav':'')+'" data-action="fav" data-id="'+l.id+'" title="Favorite">'+(l.favorite?'♥':'♡')+'</button><div class="more-wrap"><button data-action="menu" data-id="'+l.id+'" title="More options" aria-expanded="false">···</button><div class="more-menu" data-menu="'+l.id+'" hidden><button data-action="rename" data-id="'+l.id+'">Rename link</button><button data-action="delete" data-id="'+l.id+'">Delete link</button></div></div></div></div><h3>'+esc(l.title)+'</h3>'+(l.description?'<p class="description">'+esc(l.description)+'</p>':'')+(l.note?'<p class="note">'+esc(l.note)+'</p>':'')+'<div class="card-foot"><span class="date">'+new Date(l.createdAt).toLocaleDateString(undefined,{month:'short',day:'numeric'})+'</span><select class="card-collection" data-move="'+l.id+'" aria-label="Move to collection"><option value="">No collection</option>'+data.collections.map(x=>'<option value="'+esc(x.id)+'" '+(l.collectionId===x.id?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></div><a class="url" href="'+esc(l.url)+'" target="_blank" rel="noopener noreferrer">'+esc(l.url)+'</a></div></article>'}).join('');
$('#empty').hidden=data.links.length>0;$('#grid').hidden=links.length===0;$('#no-results').hidden=!data.links.length||links.length>0;$('#result-count').textContent=(view==='favorites'?'FAVORITES':view==='recent'?'RECENTLY SAVED':view==='collection'?'COLLECTION':'YOUR LIBRARY')+' · '+links.length+' LINKS';
let name=view==='collection'?(data.collections.find(c=>c.id===collectionId)?.name||'Collection'):view==='favorites'?'Favorites':view==='recent'?'Recently saved':'All saved';$('#title').innerHTML=esc(name)+'<span>.</span>';$('#crumb').textContent=name;$('#subtitle').textContent=view==='favorites'?'The links you want to keep closest.':view==='recent'?'Freshly added to your corner of the internet.':view==='collection'?'A little corner, organized your way.':'Good finds deserve to be found again.';$$('.nav[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));$$('.layout').forEach(b=>b.classList.toggle('active',b.dataset.layout===layout));$('#clear').style.display=q?'block':'none'}
async function addLink(url,name,note,cid){url=url.trim();if(!(url.startsWith('https://')||url.startsWith('http://')))throw Error('Use a link starting with https:// or http://');if(data.links.some(l=>l.url.toLowerCase()===url.toLowerCase()))throw Error('You already saved this link.');let metadata={};$('#metadata-status').textContent='Fetching page details…';$('#metadata-status').hidden=false;try{metadata=await fetchMetadata(url)}catch(err){console.warn('Metadata unavailable:',err.message);$('#metadata-status').textContent=err.message+' Saving the link anyway.';}const chosenTitle=name.trim()||metadata.title||titleFrom(url);data.links.unshift({id:Date.now().toString()+Math.random().toString(16).slice(2),url,title:chosenTitle,description:metadata.description||'',image:metadata.image||'',favicon:metadata.favicon||('https://www.google.com/s2/favicons?domain='+encodeURIComponent(new URL(url).hostname)+'&sz=64'),note:note.trim(),collectionId:cid,favorite:false,createdAt:new Date().toISOString()});await persist();$('#metadata-status').hidden=true;toast(user?'Saved and synced.':'Saved on this device. Sign in to sync across devices.')}
function authOpen(){authMode='signin';updateAuthMode();modal('auth-modal',true)}
function updateAuthMode(){$('#auth-title').textContent=authMode==='signin'?'Welcome to TabZero.':'Create your account.';$('#auth-submit').textContent=authMode==='signin'?'Sign in →':'Create account →';$('#auth-switch').textContent=authMode==='signin'?'Create account':'I already have an account';$('#auth-error').hidden=true}
$('#account-button').onclick=()=>user?signOut(auth).then(()=>toast('Signed out.')):authOpen();
$('#auth-switch').onclick=()=>{authMode=authMode==='signin'?'signup':'signin';updateAuthMode()};
$('#auth-form').onsubmit=async e=>{e.preventDefault();$('#auth-error').hidden=true;const email=$('#auth-email').value.trim(),password=$('#auth-password').value;$('#auth-submit').disabled=true;try{if(authMode==='signup')await createUserWithEmailAndPassword(auth,email,password);else await signInWithEmailAndPassword(auth,email,password);modal('auth-modal',false);e.target.reset();}catch(err){$('#auth-error').textContent=err.code==='auth/email-already-in-use'?'That email already has an account. Try signing in.':err.code==='auth/invalid-credential'?'Email or password is incorrect.':err.code==='auth/weak-password'?'Use a password with at least 6 characters.':err.message;$('#auth-error').hidden=false;}finally{$('#auth-submit').disabled=false}};
$('#url').addEventListener('input',()=>{metadataCache.clear();$('#metadata-status').hidden=true});
['save-open','save-main','first-save'].forEach(id=>$('#'+id).onclick=()=>modal('save-modal',true));$('#collection-open').onclick=()=>{editingCollectionId='';$('#collection-modal-title').textContent='New collection.';$('#collection-submit').textContent='Create collection →';$('#collection-name').value='';modal('collection-modal',true)};
$$('[data-close]').forEach(b=>b.onclick=()=>modal(b.dataset.close,false));$$('.backdrop').forEach(b=>b.onclick=e=>{if(e.target===b)modal(b.id,false)});
$('#save-form').onsubmit=async e=>{e.preventDefault();const submit=e.target.querySelector('button[type=submit]');submit.disabled=true;submit.textContent='Fetching details…';try{await addLink($('#url').value,$('#name').value,$('#note').value,$('#collection-select').value);e.target.reset();modal('save-modal',false)}catch(err){toast(err.message)}finally{submit.disabled=false;submit.textContent='Save link →';$('#metadata-status').hidden=true}};
$('#collection-form').onsubmit=async e=>{e.preventDefault();let n=$('#collection-name').value.trim();if(!n)return;if(data.collections.some(c=>c.id!==editingCollectionId&&c.name.toLowerCase()===n.toLowerCase()))return toast('That collection already exists.');if(editingCollectionId){let c=data.collections.find(x=>x.id===editingCollectionId);if(c)c.name=n;toast('Collection renamed.');}else{data.collections.push({id:Date.now().toString()+Math.random().toString(16).slice(2),name:n});toast('Collection created.');}await persist();e.target.reset();modal('collection-modal',false);editingCollectionId=''};
$$('.nav[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;collectionId='';render()});$('#collections').onclick=e=>{let action=e.target.closest('[data-collection-action]');if(action){let c=data.collections.find(x=>x.id===action.dataset.id);if(!c)return;if(action.dataset.collectionAction==='edit'){editingCollectionId=c.id;$('#collection-modal-title').textContent='Rename collection.';$('#collection-submit').textContent='Save changes →';$('#collection-name').value=c.name;modal('collection-modal',true);}else if(confirm('Delete “'+c.name+'”? Saved links will stay in your library, but they will no longer belong to this collection.')){data.collections=data.collections.filter(x=>x.id!==c.id);data.links.forEach(l=>{if(l.collectionId===c.id)l.collectionId=''});if(collectionId===c.id){view='all';collectionId=''}persist().then(()=>toast('Collection deleted.'));}return;}let b=e.target.closest('[data-collection]');if(b){view='collection';collectionId=b.dataset.collection;render()}};
$('#grid').addEventListener('change',async e=>{let s=e.target.closest('[data-move]');if(!s)return;let l=data.links.find(x=>x.id===s.dataset.move);if(!l)return;l.collectionId=s.value;await persist();toast(s.value?'Link moved to collection.':'Link removed from collection.')});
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
  const l=data.links.find(x=>x.id===b.dataset.id);
  if(!l)return;
  if(b.dataset.action==='rename'){
    const nextTitle=prompt('Rename this saved link:',l.title||'');
    if(nextTitle===null)return;
    const cleaned=nextTitle.trim();
    if(!cleaned)return toast('A title cannot be empty.');
    l.title=cleaned;
    await persist();
    toast('Link renamed.');
  }else if(b.dataset.action==='fav'){
    l.favorite=!l.favorite;
    await persist();
    toast(l.favorite?'Added to favorites.':'Removed from favorites.');
  }else if(b.dataset.action==='delete'&&confirm('Delete this saved link?')){
    data.links=data.links.filter(x=>x.id!==l.id);
    await persist();
    toast('Link deleted.');
  }
}
$('#search').oninput=render;$('#clear').onclick=$('#reset').onclick=()=>{$('#search').value='';render()};$$('.layout').forEach(b=>b.onclick=()=>{layout=b.dataset.layout;render()});$('#sort').onclick=()=>{newest=!newest;$('#sort').textContent=(newest?'Newest':'Oldest')+' first⌄';render()};
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();modal('save-modal',true)}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='f'){e.preventDefault();$('#search').focus()}if(e.key==='Escape')$$('.backdrop').forEach(b=>modal(b.id,false))});
onAuthStateChanged(auth,async u=>{user=u||null;cloudReady=false;if(user){$('#profile-avatar').textContent=(user.email||'U')[0].toUpperCase();$('#profile-name').textContent=user.email||'My library';$('#profile-status').textContent='Cloud library';$('#account-button').textContent='Sign out';await loadLibrary(user);}else{$('#profile-avatar').textContent='J';$('#profile-name').textContent='My library';$('#profile-status').textContent='Saved on this device';$('#account-button').textContent='Sign in';render();}});
render();

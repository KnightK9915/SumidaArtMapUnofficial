'use strict';
window.GroupSharing=(()=>{
 const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let profile=null,groups=[],groupData=null,activeId='',memberId='',notify=()=>{},deviceFavorites=[],ownFavorites=[],busy=new Set(),polling=false;
 let remembered={};try{remembered=JSON.parse(localStorage.getItem('sumida-group-codes-v1')||'{}');}catch{}
 async function api(path,method='GET',payload){const r=await fetch('/api/'+path,{method,credentials:'same-origin',headers:{'X-Sumida-Request':'1',...(payload?{'Content-Type':'application/json'}:{})},body:payload?JSON.stringify(payload):undefined});let d;try{d=await r.json();}catch{throw Error('通信に失敗しました。もう一度お試しください。');}if(!r.ok){const e=Error(d.error||'通信に失敗しました。');e.status=r.status;throw e;}return d;}
 function say(message,error=false){const p=$('#groupMessage');p.textContent=message;p.classList.toggle('error',error);}
 function apply(d){profile=d.profile;ownFavorites=d.favorites;groups=d.groups;if(activeId&&!groups.some(g=>g.id===activeId)){activeId='';groupData=null;}if(!activeId&&groups.length)activeId=groups[0].id;paint();notify({favorites:ownFavorites});}
 function paint(){
  $('#groupIdentity').textContent=profile?profile.name+' として利用中':'プロフィール未設定';$('#profileSetup').hidden=!!profile;$('#profileConnected').hidden=!profile;$('#groupTools').hidden=!profile;
  $('#groupProfileName').textContent=profile?.name||'';$('#groupOpenButton').textContent=profile?'グループ・'+profile.name:'グループ設定';
  $('#groupSelector').innerHTML=groups.length?groups.map(g=>`<option value="${g.id}"${g.id===activeId?' selected':''}>${esc(g.name)}</option>`).join(''):'<option value="">参加中のグループはありません</option>';
  $('#groupSelector').disabled=!groups.length;$('#groupCurrent').hidden=!groupData;
  if(groupData){$('#groupCurrentName').textContent=groupData.name;$('#groupInviteCode').textContent=remembered[groupData.id]||'参加時の6桁コードをメンバーに確認';$('#groupMembers').innerHTML=groupData.members.map(m=>`<li><span>${esc(m.name)}${m.id===profile?.id?'（自分）':''}</span><b>${m.favorites.length}件</b></li>`).join('');}
  const select=$('#groupMemberFilter'),old=memberId;select.innerHTML='<option value="">全員の行きたい</option>'+(groupData?.members||[]).map(m=>`<option value="${m.id}">${esc(m.name)}${m.id===profile?.id?'（自分）':''}</option>`).join('');memberId=groupData?.members.some(m=>m.id===old)?old:'';select.value=memberId;
  $('#groupViewName').textContent=groupData?.name||'グループ未選択';$('#groupCount').textContent=groupData?new Set(groupData.members.flatMap(m=>m.favorites)).size:0;
 }
 async function refreshGroup(){if(!activeId){groupData=null;paint();notify({});return;}try{groupData=await api('groups/'+activeId);paint();notify({});}catch(e){if(e.status===403){groupData=null;activeId='';paint();notify({});}throw e;}}
 async function refresh(){if(!profile)return;apply(await api('me'));await refreshGroup();}
 async function action(fn){if($('#groupDialog').dataset.busy)return;$('#groupDialog').dataset.busy='1';const buttons=[...$('#groupDialog').querySelectorAll('button:not(.dialog-close)')];buttons.forEach(b=>b.disabled=true);say('通信中…');try{await fn();}catch(e){say(e.message,true);}finally{delete $('#groupDialog').dataset.busy;buttons.forEach(b=>b.disabled=false);}}
 async function enterProfile(create){const form=create?$('#profileCreateForm'):$('#profileOpenForm');if(!form.reportValidity())return;await action(async()=>{try{const current=JSON.parse(localStorage.getItem('sumida-art-saved-v1')||'[]');if(Array.isArray(current))deviceFavorites=current;}catch{}const d=await api('profile/'+(create?'create':'open'),'POST',{code:form.elements.code.value,...(create?{name:form.elements.name.value}:{})});apply(d);form.reset();await refreshGroup();say('プロフィールを開きました。個人コードは大切に控えてください。');});}
 async function enterGroup(create){const form=create?$('#groupCreateForm'):$('#groupJoinForm');if(!form.reportValidity())return;await action(async()=>{const value=form.elements.code.value;groupData=await api('groups/'+(create?'create':'join'),'POST',{code:value,...(create?{name:form.elements.name.value}:{})});activeId=groupData.id;remembered[activeId]=value;try{localStorage.setItem('sumida-group-codes-v1',JSON.stringify(remembered));}catch{}apply(await api('me'));paint();notify({});form.reset();say(create?'グループを作成しました。6桁コードを一緒に回る人へ伝えてください。':'グループに参加しました。');});}
 function open(){say('');paint();$('#groupDialog').showModal();if(profile)refresh().catch(e=>say(e.message,true));}
 function contains(id){return (groupData?.members||[]).some(m=>(!memberId||m.id===memberId)&&m.favorites.includes(id));}
 function people(id){return (groupData?.members||[]).filter(m=>m.favorites.includes(id)).map(m=>m.name);}
 async function saveWork(id,on){if(!profile)return true;if(busy.has(id))return false;busy.add(id);try{await api('favorites/'+encodeURIComponent(id),on?'PUT':'DELETE');ownFavorites=on?[...new Set([...ownFavorites,id])]:ownFavorites.filter(x=>x!==id);if(groupData){const me=groupData.members.find(m=>m.id===profile.id);if(me)me.favorites=[...ownFavorites];paint();}return true;}catch(e){say(e.message,true);if(typeof toast==='function')toast('保存できませんでした。通信状況をご確認ください。');return false;}finally{busy.delete(id);}}
 function init(local,onChange){deviceFavorites=[...local];notify=onChange;
  $('#groupOpenButton').onclick=open;$('#closeGroup').onclick=()=>$('#groupDialog').close();
  $('#profileCreateForm').onsubmit=e=>{e.preventDefault();enterProfile(true);};$('#profileOpenForm').onsubmit=e=>{e.preventDefault();enterProfile(false);};
  $('#groupCreateForm').onsubmit=e=>{e.preventDefault();enterGroup(true);};$('#groupJoinForm').onsubmit=e=>{e.preventDefault();enterGroup(false);};
  $('#groupSelector').onchange=()=>action(async()=>{activeId=$('#groupSelector').value;memberId='';await refreshGroup();say('表示するグループを切り替えました。');});
  $('#groupMemberFilter').onchange=()=>{memberId=$('#groupMemberFilter').value;notify({});};
  $('#groupImport').onclick=()=>action(async()=>{apply(await api('favorites/import','POST',{ids:deviceFavorites}));await refreshGroup();say('この端末の行きたいを追加しました。');});
  $('#profileClose').onclick=()=>action(async()=>{await api('profile/close','POST',{});profile=null;groups=[];groupData=null;activeId='';paint();notify({favorites:deviceFavorites});say('この端末でプロフィールを閉じました。個人コードで再び開けます。');});
  $('#groupLeave').onclick=()=>action(async()=>{await api('groups/'+activeId,'DELETE',{});groupData=null;activeId='';apply(await api('me'));await refreshGroup();say('グループから退出しました。個人の行きたいは残っています。');});
  $('#groupShow').onclick=()=>{if(groupData){$('#groupDialog').close();$('#groupTab').click();}};
  api('me').then(async d=>{apply(d);await refreshGroup();}).catch(e=>{if(e.status!==401)say(e.message,true);});paint();
  setInterval(async()=>{if(!profile||document.hidden||polling)return;polling=true;try{await refresh();$('#groupSync').textContent='共有情報を更新しました';}catch{$('#groupSync').textContent='更新できませんでした。通信状況をご確認ください。';}finally{polling=false;}},15000);
 }
 return {init,open,contains,people,saveWork,get connected(){return !!profile;},get hasGroup(){return !!groupData;}};
})();

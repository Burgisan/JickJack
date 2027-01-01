'use strict';
const $=id=>document.getElementById(id);
let socket,token=localStorage.getItem('chickjack_token')||'',profile=null,authMode='login',room=null,leaderTimer=null,lastEmoteId=null,emoteOpen=false,spectating=false,lastPot=null,leaveRequestActive=false,pendingLeaveRequest=false,leaveAckTimer=null;
const money=n=>Math.floor(Number(n)||0).toLocaleString('en-US');
function connect(){
 const scheme=location.protocol==='https:'?'wss:':'ws:';socket=new WebSocket(scheme+'//'+location.host+'/duel/ws');
 socket.onopen=()=>{if(token)send('auth',{token});else send('leaderboard')};
 socket.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}handle(m)};
 socket.onclose=()=>{setTimeout(connect,2200)};
}
function send(type,data={}){if(socket&&socket.readyState===1)socket.send(JSON.stringify({type,...data}));}
function clearLeaveAck(){if(leaveAckTimer){clearTimeout(leaveAckTimer);leaveAckTimer=null}}
function leaveButtonLabel(){return spectating?'Leave spectator view':(room?.phase==='waiting'||(room?.players?.length||0)<2?'Leave room':'Leave table')}
function armLeaveAck(){
 clearLeaveAck();
 leaveAckTimer=setTimeout(()=>{
  if(!leaveRequestActive)return;
  leaveRequestActive=false;pendingLeaveRequest=false;
  const b=$('leaveBtn');if(b){b.disabled=false;b.textContent=leaveButtonLabel()}
  notice('The leave request did not complete. Please try again.');
 },9000);
}
function sendLeaveNow(){
 if(!socket||socket.readyState!==WebSocket.OPEN){pendingLeaveRequest=true;return}
 pendingLeaveRequest=false;
 send('leave');armLeaveAck();
}
function requestLeaveRoom(){
 if(leaveRequestActive)return;
 leaveRequestActive=true;
 const b=$('leaveBtn');if(b){b.disabled=true;b.textContent='Leaving…'}
 const status=$('roomNotice');if(status)status.textContent='Leaving table…';
 if(socket&&socket.readyState===WebSocket.OPEN)sendLeaveNow();
 else{pendingLeaveRequest=true;notice('Reconnecting to leave the table…');armLeaveAck()}
}
function handle(m){
 if(m.type==='authenticated'){
  const samePlayerInRoom=!!(room&&room.players?.some(p=>String(p.userId)===String(m.profile?.id)));
  if(room&&!samePlayerInRoom){room=null;location.reload();return}
  profile=m.profile;token=m.token||token;if(token)localStorage.setItem('chickjack_token',token);
  $('authOverlay').classList.add('hidden');updateTop();refreshAdControl();send('leaderboard');send('ads');
  if(pendingLeaveRequest)sendLeaveNow();
  return
 }
 if(m.type==='profile'){profile=m.profile;updateTop();send('ads');return}
 if(m.type==='ads'){adMetaText=m.left+' of '+m.daily+' daily demo rewards available · 300 chips';refreshAdControl();return}
 if(m.type==='demo_ad_started'){rewardRequestPending=true;if(rewardAckTimer){clearTimeout(rewardAckTimer);rewardAckTimer=null}refreshAdControl();return}
 if(m.type==='demo_ad_complete'){rewardRequestPending=false;if(rewardAckTimer){clearTimeout(rewardAckTimer);rewardAckTimer=null}closeDemoAd();refreshAdControl();notice('Demo reward: +300 chips');return}
 
 if(m.type==='leaderboard'){paintLeaderboard(m.rows||[]);return}
 if(m.type==='room'){room=m.room;spectating=!!m.spectating;gameEntryPending=false;if(rewardRequestPending)cancelLocalRewardForGame();refreshAdControl();renderRoom();return}
 if(m.type==='emote'){if(m.emote&&m.emote.id!==lastEmoteId){lastEmoteId=m.emote.id;showEmote(m.emote)}return}
 if(m.type==='leaving'){leaveRequestActive=true;const status=$('roomNotice');if(status)status.textContent=m.message||'Leaving table…';const button=$('leaveBtn');if(button){button.disabled=true;button.textContent='Leaving…'}armLeaveAck();return}
 if(m.type==='left'){clearLeaveAck();leaveRequestActive=false;pendingLeaveRequest=false;room=null;spectating=false;gameEntryPending=false;refreshAdControl();location.reload();return}
 if(m.type==='tables'){return}
 if(m.type==='reward_error'){rewardRequestPending=false;if(rewardAckTimer){clearTimeout(rewardAckTimer);rewardAckTimer=null}closeDemoAd();adMetaText=m.message||'Reward could not be completed. Please try again.';refreshAdControl();notice(m.message||'Reward could not be completed. Please try again.');return}
 if(m.type==='error'){if(gameEntryPending&&!String(m.message||'').startsWith('Searching for an opponent'))gameEntryPending=false;if(leaveRequestActive){clearLeaveAck();leaveRequestActive=false;pendingLeaveRequest=false;const b=$('leaveBtn');if(b){b.disabled=false;b.textContent=leaveButtonLabel()}}refreshAdControl();notice(m.message);$('authNotice').textContent=m.message;if($('roomNotice'))$('roomNotice').textContent=m.message;return}
 
}
function notice(t){const el=$('homeNotice');if(el)el.textContent=t;const roomEl=$('roomNotice');if(roomEl)roomEl.textContent=t}
let demoAdTimer=null,rewardRequestPending=false,rewardAckTimer=null;
let gameEntryPending=false,adMetaText='5-second demo placeholder · no real ad is currently served.';
function refreshAdControl(){
 const b=$('watchAdBtn'),meta=$('adRewardMeta');if(!b)return;
 const blocked=!!(room||spectating||gameEntryPending);
 b.disabled=blocked||rewardRequestPending;
 b.textContent=blocked?'Available in lobby':rewardRequestPending?'Demo running…':'▶ Watch ad · +300';
 if(meta)meta.textContent=blocked?'Rewards are available in the lobby only.':rewardRequestPending?'Demo reward in progress…':adMetaText;
}
function cancelLocalRewardForGame(){
 if(!rewardRequestPending&&!demoAdTimer&&!$('demoAdOverlay'))return;
 rewardRequestPending=false;
 if(rewardAckTimer){clearTimeout(rewardAckTimer);rewardAckTimer=null}
 closeDemoAd();
 refreshAdControl();
}
function closeDemoAd(){if(demoAdTimer){clearInterval(demoAdTimer);demoAdTimer=null}const el=$('demoAdOverlay');if(el)el.remove();document.documentElement.style.overflow='';document.body.style.overflow='';}
function showDemoAd(seconds){
 closeDemoAd();
 const overlay=document.createElement('div');overlay.id='demoAdOverlay';overlay.className='demo-ad-overlay';
 overlay.innerHTML='<div class="demo-ad-card"><div class="eyebrow">CHICKJACK · DEMO AD</div><div class="demo-ad-screen"><div class="demo-ad-mark">21</div><div class="demo-ad-caption">A short placeholder while rewarded ads are being set up.</div></div><div class="demo-ad-count" id="demoAdCount">Your 300 chips arrive in '+seconds+' seconds</div><div class="tiny">This is not a real advertisement.</div></div>';
 document.body.appendChild(overlay);
 document.documentElement.style.overflow='hidden';document.body.style.overflow='hidden';
 let left=seconds;const count=$('demoAdCount');
 demoAdTimer=setInterval(()=>{left--;if(left<=0){clearInterval(demoAdTimer);demoAdTimer=null;if(count)count.textContent='Reward processing…'}else if(count)count.textContent='Your 300 chips arrive in '+left+' seconds'},1000);
}
function updateTop(){const b=profile?money(profile.bankroll):'—';$('balance').textContent=profile?b:'—';$('topBalance').textContent=profile?b:'—';$('balanceMeta').textContent=profile?profile.username+' · '+profile.wins+' wins':'Sign in to view your balance';$('accountBtn').textContent=profile?profile.username:'Sign in';const box=$('profileStats');if(box&&profile)box.innerHTML='<div class="stat"><b>'+profile.currentStreak+'</b><span>Current streak</span></div><div class="stat"><b>'+profile.bestStreak+(profile.bestStreak>=5?'<i class="badge-five">5+ STREAK</i>':'')+'</b><span>Personal best</span></div><div class="stat"><b>'+money(profile.biggestPot)+'</b><span>Biggest pot won</span></div><div class="stat"><b>'+profile.comebackWins+'</b><span>Comeback wins</span></div><div class="stat"><b>'+profile.mostCardsWin+'</b><span>Most draws in a win</span></div>'}

function paintLeaderboard(rows){$('leaderRows').innerHTML=rows.length?rows.slice(0,8).map((r,i)=>'<tr><td class="rank">'+String(i+1).padStart(2,'0')+'</td><td class="leadername">'+escapeHtml(r.username)+'</td><td class="positive">'+money(r.bankroll)+'</td></tr>').join(''):'<tr><td colspan="3" style="text-align:center;color:#758196">No players yet</td></tr>'}
function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function cardHTML(c){if(c.hidden)return '<div class="playingcard back">✦</div>';const red=c.s==='♥'||c.s==='♦';return '<div class="playingcard '+(red?'red':'')+'"><span>'+c.r+'</span><span class="suit">'+c.s+'</span><span class="bottom">'+c.r+'</span></div>'}
const EMOTES=['😂','😬','😎','😭','🔥','👏','🤯','🫣','💀','🧠'];
const QUICK=['Bluff','Nervous','Confident','Nice try','Your move','Feeling lucky?','I wouldn’t.'];
function cryptoId(){return Math.random().toString(36).slice(2)+Date.now().toString(36)}
function showEmote(e){
 const stage=$('emoteStage');if(!stage)return;
 const node=document.createElement('div');node.className='emote-float '+(e.userId===profile?.id?'mine':'theirs');
 node.textContent=e.message||e.emoji||'💬';
 node.style.setProperty('--drift',(Math.random()*90-45)+'px');
 node.style.setProperty('--lane',(Math.random()*70+15)+'%');
 stage.appendChild(node);setTimeout(()=>{if(node.isConnected)node.remove()},2600);
}
function emoteMarkup(){return '<div class="emote-launch"><button class="emote-toggle" id="emoteToggle">☺ REACT</button></div><div class="emote-tray '+(emoteOpen?'':'hidden')+'" id="emoteTray">'+EMOTES.map(e=>'<button class="emote" data-emoji="'+e+'" aria-label="Send '+e+'">'+e+'</button>').join('')+QUICK.map(t=>'<button class="quick-reaction" data-message="'+t+'">'+t+'</button>').join('')+'</div>'}
function renderRoom(){
 const r=room;let me=r.players.find(p=>p.userId===profile?.id);let opp=r.players.find(p=>p.userId!==profile?.id);if(spectating&&!me){me=r.players[0];opp=r.players[1]}
 $('tableStatus').innerHTML='<span class="dot"></span>'+escapeHtml(r.phase.toUpperCase());
 if(!me&& !spectating)return;
 const player=(p,right)=>'<div class="player '+(right?'right':'')+'"><div class="playername">'+escapeHtml(p.name)+(p.userId===profile?.id?' · YOU':'')+'</div><div class="playerstatus">'+(p.isBot?'AI · BASIC STRATEGY':(p.online?'CONNECTED':'RECONNECTING'))+(p.userId===r.currentUserId?' · YOUR MOVE':'')+'</div><div class="scoreline"><span class="score '+(p.total>21?'over':'')+'">'+p.total+'</span><span class="target">/ 21</span></div><div class="cardrow">'+p.cards.map(cardHTML).join('')+'</div></div>';
 const waiting=(r.players.length<2||r.phase==='waiting')&&r.phase!=='awaiting_human';
 let body='<div class="versus">'+player(me,false)+'<div class="vs">VS</div>'+(opp?player(opp,true):'<div class="player right"><div class="playername">Waiting for opponent</div><div class="playerstatus">ROOM '+r.code+'</div><div class="scoreline"><span class="score">—</span></div><div class="cardrow"></div></div>')+'</div>';
 let title='',sub='',controls='';
 if(spectating){title='Spectating live duel';sub='You are watching — no cards or chips can be played.';controls='<button class="btn table-exit" id="leaveBtn">Leave spectator view</button>'}
 if(waiting){title='Your table is ready';sub='Invite code: '+r.code+' · Share it to bring in an opponent.';controls='<button type="button" class="btn table-utility" id="copyCode">Copy invite code · '+r.code+'</button><button type="button" class="btn table-exit" id="leaveBtn">Leave room</button>'}
 else if(r.phase==='play'){const mine=r.currentUserId===profile.id;title=mine?'Your move':'Opponent is thinking';sub=mine?'Draw another card (+100 chips to the pot) or hold.':(opp?.isBot?'Dealer AI is playing by the book.':'Waiting for '+escapeHtml(opp?.name||'opponent')+'.');controls=(mine?'<button class="btn primary draw table-primary" id="drawBtn">＋ Draw · 100 chips</button><button class="btn subtle hold table-secondary" id="holdBtn">Hold</button>':'<button class="btn table-wait" disabled>Waiting for opponent…</button>')+'<button class="btn table-exit" id="leaveBtn">Leave table</button>'}
 else if(r.phase==='awaiting_human'){title='AI has left the table';sub='Your next Find Match round will be against another player. You’ll be seated automatically when one is available.';controls='<button type="button" class="btn table-exit" id="leaveBtn">Leave matchmaking</button>'}
 else if(r.phase==='settled'){title=r.result?.winnerId===profile.id?'You win the duel':r.result?.winnerId?'You lost this duel':'It’s a draw';sub=(r.result?.reason||'Match settled')+' · '+((r.result?.deltaByUid?.[profile.id]||0)>0?'+':'')+money(r.result?.deltaByUid?.[profile.id]||0)+' chips';controls=r.aiFallback?'<button type="button" class="btn table-exit" id="leaveBtn">Leave matchmaking</button>':'<button type="button" class="btn primary" id="rematchBtn">Play again</button><button type="button" class="btn table-exit" id="leaveBtn">Leave table</button>'}
 else {title='Match lobby';sub='Waiting for the duel to begin.';controls=''}
 $('arena').innerHTML='<div class="emote-stage" id="emoteStage" aria-live="polite"></div>'+body+'<div class="potline" data-pot="'+(r.pot||0)+'">POT · '+money(r.pot||0)+' CHIPS</div><div class="centerstatus"><div class="turntitle">'+title+'</div><div class="turnsub">'+sub+'</div>'+(r.lastAction?'<div class="last-action">LAST ACTION · '+escapeHtml(r.lastAction.text)+'</div>':'')+'</div><div class="controls">'+controls+'</div>'+(spectating?'':'<div class="notice" id="roomNotice"></div>')+(spectating?'':emoteMarkup());
 const potEl=document.querySelector('.potline');if(potEl&&lastPot!==null&&(r.pot||0)>lastPot){potEl.classList.add('bump');setTimeout(()=>potEl.classList.remove('bump'),420)}lastPot=r.pot||0;
 if($('drawBtn'))$('drawBtn').onclick=()=>send('action',{action:'draw'});
 if($('holdBtn'))$('holdBtn').onclick=()=>send('action',{action:'hold'});
 if($('copyCode'))$('copyCode').onclick=async()=>{try{await navigator.clipboard.writeText(r.code);notice('Invite code copied.')}catch{notice('Room code: '+r.code)}};
 if($('leaveBtn')){$('leaveBtn').onclick=requestLeaveRoom;if(leaveRequestActive){$('leaveBtn').disabled=true;$('leaveBtn').textContent='Leaving…'}}
 if($('rematchBtn'))$('rematchBtn').onclick=()=>send('rematch');
 if($('emoteToggle'))$('emoteToggle').onclick=()=>{emoteOpen=!emoteOpen;const tray=$('emoteTray');tray.classList.toggle('hidden',!emoteOpen)};
 document.querySelectorAll('.emote[data-emoji]').forEach(btn=>btn.onclick=()=>{const id=cryptoId();lastEmoteId=id;showEmote({id,userId:profile.id,emoji:btn.dataset.emoji});send('action',{action:'emote',emoji:btn.dataset.emoji,clientId:id});emoteOpen=false;$('emoteTray').classList.add('hidden')});
 document.querySelectorAll('.quick-reaction[data-message]').forEach(btn=>btn.onclick=()=>{const id=cryptoId();lastEmoteId=id;showEmote({id,userId:profile.id,message:btn.dataset.message});send('action',{action:'emote',message:btn.dataset.message,clientId:id});emoteOpen=false;$('emoteTray').classList.add('hidden')});
}
function showAuth(mode){authMode=mode;$('authOverlay').classList.remove('hidden');$('authTitle').textContent=mode==='login'?'Welcome back':'Create your player';$('authHint').textContent=mode==='login'?'Sign in to enter the arena.':'Choose a handle and secure password.';$('authSubmit').textContent=mode==='login'?'Sign in':'Create account';$('switchText').textContent=mode==='login'?'New here?':'Already have an account?';$('switchAuth').textContent=mode==='login'?'Create account':'Sign in';$('adultRow').style.display=mode==='register'?'block':'none';$('termsRow').style.display=mode==='register'?'block':'none';$('termsCheck').checked=false;$('authNotice').textContent='';$('password').autocomplete=mode==='login'?'current-password':'new-password'}
$('accountBtn').onclick=()=>profile?(()=>{if(confirm('Sign out of ChickJack?')){token='';profile=null;localStorage.removeItem('chickjack_token');updateTop();}})():showAuth('login');
$('authCancel').onclick=()=>$('authOverlay').classList.add('hidden');
$('switchAuth').onclick=()=>showAuth(authMode==='login'?'register':'login');
$('authForm').onsubmit=e=>{e.preventDefault();send(authMode,{username:$('username').value,password:$('password').value,adult:$('adultCheck').checked,termsAccepted:$('termsCheck').checked})};
$('quickBtn').onclick=()=>{if(!profile)return showAuth('login');gameEntryPending=true;refreshAdControl();send('quickmatch')};
$('createBtn').onclick=()=>{if(!profile)return showAuth('login');gameEntryPending=true;refreshAdControl();send('create')};
$('joinBtn').onclick=()=>{if(!profile)return showAuth('login');gameEntryPending=true;refreshAdControl();send('join',{code:$('joinCode').value.trim().toUpperCase()})};
$('refreshBtn').onclick=()=>{send('profile');send('leaderboard')};
function requestDemoReward(){
 if(!profile){showAuth('login');return}
 if(room||spectating||gameEntryPending){refreshAdControl();notice('Rewards are only available in the lobby, outside a game.');return}
 if(rewardRequestPending)return;
 rewardRequestPending=true;
 const b=$('watchAdBtn'),meta=$('adRewardMeta');
 refreshAdControl();
 if(meta)meta.textContent='5-second demo placeholder · +300 chips';
 showDemoAd(5);
 const started=Date.now();
 const attempt=()=>{
  if(!rewardRequestPending)return;
  if(socket&&socket.readyState===WebSocket.OPEN){
   send('reward');
   if(rewardAckTimer)clearTimeout(rewardAckTimer);
   rewardAckTimer=setTimeout(()=>{
    if(!rewardRequestPending)return;
    rewardRequestPending=false;closeDemoAd();adMetaText='Reward service did not respond. Please try again.';refreshAdControl();
    if(meta)meta.textContent=adMetaText;
    notice('Reward could not be confirmed. Please try again.');
   },12000);
   return;
  }
  if(Date.now()-started>9000){
   rewardRequestPending=false;closeDemoAd();adMetaText='Connection unavailable. Tap to try again.';refreshAdControl();
   if(meta)meta.textContent=adMetaText;
   return;
  }
  setTimeout(attempt,250);
 };
 attempt();
}
$('watchAdBtn').onclick=requestDemoReward;
$('spectateBtn').onclick=()=>{if(!profile)return showAuth('login');const code=prompt('Enter the live table code to spectate:');if(code){gameEntryPending=true;refreshAdControl();send('spectate',{code:code.trim().toUpperCase()})}};

connect();setInterval(()=>{if(socket?.readyState===1){send('leaderboard')}},30000);

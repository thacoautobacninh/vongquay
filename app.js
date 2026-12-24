(function(){
"use strict";
var COLORS=["#c8102e","#f5a300","#0a7d3b","#1b5fc1","#8e2bb5","#e8590c","#0b8a8a","#d6336c"],TP=2*Math.PI;
var $=function(i){return document.getElementById(i)};
var names=[],wins=[],live={},rot=0,spinning=false,rev=0,room=0,token="",local=false,first=true,tt=0,pending=null,liveWait=0,tally=0;
function get(k){try{return localStorage.getItem(k)||""}catch(e){return ""}}
function set(k,v){try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch(e){}}

/* ---------- MÁY CHỦ ---------- */
function post(path,b){return fetch(VQ.url+path,{method:"POST",headers:{"Content-Type":"application/json",apikey:VQ.key},body:JSON.stringify(b)})}
function rpc(fn,b){return post("/rest/v1/rpc/"+fn,b||{}).then(function(r){return r.text().then(function(t){
  if(!r.ok){if(t.indexOf("AUTH")>=0){gate();throw new Error("Phiên đăng nhập đã hết, vui lòng đăng nhập lại")}throw new Error("Máy chủ báo lỗi "+r.status)}
  return t?JSON.parse(t):null})})}
function R(fn,b){return rpc(fn,Object.assign({p_token:token,p_room:room},b))}
function fn(b){return post("/functions/v1/vq-live",Object.assign({token:token},b)).then(function(r){return r.json()}).then(function(j){if(j.err==="AUTH"){gate();throw new Error("Phiên đăng nhập đã hết")}return j})}
function fail(e){alert(e instanceof TypeError?"Không kết nối được máy chủ. Vui lòng kiểm tra mạng.":e.message)}
function act(b,p){b.disabled=true;return p.catch(fail).then(function(v){b.disabled=false;return v})}

/* ---------- ĐĂNG NHẬP ---------- */
var isSetup=true;
function gate(){token="";set("vq_tk","");$("app").hidden=$("mode").hidden=true;document.body.classList.remove("show");$("gate").hidden=false;$("title").textContent="Vòng Quay May Mắn";
  return rpc("vq_status").then(function(s){isSetup=s.setup;$("pw2l").hidden=isSetup;$("gt").textContent=isSetup?"Đăng nhập":"Tạo mật khẩu lần đầu";$("gbtn").textContent=isSetup?"Đăng nhập":"Tạo mật khẩu";
    $("gn").textContent=isSetup?"":"Mật khẩu này dùng chung cho những người điều khiển vòng quay, từ 8 ký tự."}).catch(function(){$("gerr").textContent="Chưa kết nối được máy chủ. Có thể bấm Dùng nhanh để quay ngay."})}
$("gform").onsubmit=function(e){e.preventDefault();var p=$("pw").value;$("gerr").textContent="";
  if(!isSetup&&p!==$("pw2").value){$("gerr").textContent="Hai lần nhập chưa giống nhau";return}
  $("gbtn").disabled=true;rpc(isSetup?"vq_login":"vq_setup",{p_pw:p}).then(function(r){if(r.err){$("gerr").textContent=r.err;return}token=r.token;set("vq_tk",token);$("pw").value=$("pw2").value="";return enter()})
  .catch(function(){$("gerr").textContent="Không kết nối được máy chủ"}).then(function(){$("gbtn").disabled=false})};
$("golocal").onclick=function(){local=true;enterLocal()};
$("tologin").onclick=function(){local=false;gate()};
$("out").onclick=function(){if(spinning)return;rpc("vq_logout",{p_token:token}).catch(function(){});gate()};
function open(){$("gate").hidden=true;$("app").hidden=$("mode").hidden=false;$("proom").hidden=$("plive").hidden=local;$("plocal").hidden=!local}
function enterLocal(){open();try{var d=JSON.parse(get("vq_local")||"{}")}catch(e){d={}}first=true;live={};apply({names:d.n||[],wins:d.w||[],cfg:{prize:d.p||"",remove:d.r!==false},live:{},name:""})}
function saveLocal(){set("vq_local",JSON.stringify({n:names,w:wins,p:$("prize").value,r:$("remove").checked}))}
function enter(){local=false;return rpc("vq_rooms",{p_token:token}).then(function(l){
  if(!l.length)return rpc("vq_room_new",{p_token:token,p_name:"Vòng Quay May Mắn"}).then(function(){return enter()});
  var s=$("room");s.innerHTML="";l.forEach(function(r){var o=document.createElement("option");o.value=r.id;o.textContent=r.name;s.appendChild(o)});
  var w=+get("vq_room");room=l.some(function(r){return r.id===w})?w:l[0].id;s.value=room;set("vq_room",String(room));open();rev=0;first=true;return poll()})}
$("room").onchange=function(){if(spinning){this.value=room;return}room=+this.value;set("vq_room",String(room));rev=0;first=true;tally=0;liveWait=0;poll()};
$("rnew").onclick=function(){if(spinning)return;var n=prompt("Tên chương trình mới, ví dụ: Livestream KIA tháng 1");if(n&&n.trim())act(this,rpc("vq_room_new",{p_token:token,p_name:n}).then(function(i){set("vq_room",String(i));tally=0;return enter()}))};
$("rdel").onclick=function(){if(spinning)return;var s=$("room");if(confirm('Xóa hẳn chương trình "'+s.options[s.selectedIndex].text+'" cùng danh sách khách và kết quả?'))act(this,R("vq_room_del").then(enter))};

/* ---------- ĐỒNG BỘ ---------- */
var polling=false,again=false;
function poll(){if(local||!token)return Promise.resolve();if(polling){again=true;return Promise.resolve()}polling=true;var rm=room;
  return R("vq_state",{p_rev:rev}).then(function(s){if(rm!==room||local){again=true;return}if(s.gone)return enter();if(!s.same){if(spinning)pending=s;else apply(s)}}).catch(function(){}).then(function(){polling=false;if(again){again=false;return poll()}})}
setInterval(poll,2500);
function apply(s){
  rev=s.rev||0;var had={};names.forEach(function(x){had[x.id]=1});
  var nw=first?[]:s.names.filter(function(x){return !had[x.id]});
  names=s.names;wins=s.wins;live=s.live||{};
  if(!local)$("title").textContent=s.name;else $("title").textContent="Vòng Quay May Mắn";
  var c=s.cfg||{},f=document.activeElement;
  if(f!==$("prize"))$("prize").value=c.prize||"";$("remove").checked=c.remove!==false;
  if(f!==$("kw"))$("kw").value=c.kw||"";$("phone").checked=!!c.phone;$("once").checked=c.once!==false;
  first=false;render(nw.length);if(nw.length)addFx(nw);liveUI()}
function saveCfg(){if(local)return saveLocal();R("vq_cfg",{p_cfg:{prize:$("prize").value.trim(),remove:$("remove").checked,kw:$("kw").value.trim(),phone:$("phone").checked,once:$("once").checked}}).then(poll).catch(fail)}
["prize","remove","kw","phone","once"].forEach(function(i){$(i).onchange=saveCfg});

/* ---------- LIVESTREAM ---------- */
function fill(s,l,ph){s.innerHTML="";[{id:"",name:ph}].concat(l).forEach(function(x){var o=document.createElement("option");o.value=x.id;o.textContent=x.name;s.appendChild(o)})}
function ltxt(t,b){$("ltxt").textContent=t;$("ltxt").classList.toggle("bad",!!b)}
function liveUI(){var on=!!live.on;$("plive").classList.toggle("on",on);$("lset").hidden=on;$("lgo").textContent=on?"Dừng nhận, chốt danh sách":"Bắt đầu nhận";$("lgo").className=on?"stop":"go";
  if(on&&!$("ltxt").dataset.on){$("ltxt").dataset.on=1;ltxt("Đang kết nối: "+(live.title||"livestream"))}
  if(!on&&$("ltxt").dataset.on){delete $("ltxt").dataset.on;ltxt("Đã dừng nhận bình luận")}}
$("lload").onclick=function(){act(this,fn({action:"pages"}).then(function(r){if(r.err)return ltxt(r.err,1);fill($("page"),r.pages,"Chọn Fanpage");ltxt("Chọn Fanpage rồi chọn livestream");
  var w=get("vq_page");if(r.pages.length===1)w=r.pages[0].id;if(r.pages.some(function(p){return p.id===w})){$("page").value=w;return lives()}}))};
function lives(){var p=$("page").value;set("vq_page",p);if(!p)return fill($("live"),[],"Chọn Fanpage trước");
  return fn({action:"lives",page:p}).then(function(r){if(r.err)return ltxt(r.err,1);if($("page").value!==p)return;
    fill($("live"),r.lives.map(function(v){return {id:v.id,name:(v.status==="LIVE"?"● ĐANG PHÁT: ":"")+(v.title||"Livestream")+" ("+new Date(v.t).toLocaleString("vi-VN",{hour:"2-digit",minute:"2-digit",day:"2-digit",month:"2-digit"})+")"}}),r.lives.length?"Chọn livestream":"Chưa có livestream nào");
    var a=r.lives.filter(function(v){return v.status==="LIVE"})[0];if(a)$("live").value=a.id;ltxt(a?"Đã tìm thấy livestream đang phát":"Chưa thấy livestream đang phát; hãy bấm Tải danh sách lại khi đã lên sóng")})}
$("page").onchange=function(){Promise.resolve(lives()).catch(fail)};
$("lgo").onclick=function(){
  if(live.on)return act(this,R("vq_live",{p_live:null}).then(poll));
  var s=$("live");if(!s.value)return ltxt("Hãy bấm Tải danh sách và chọn livestream trước",1);
  tally=0;liveWait=0;act(this,R("vq_live",{p_live:{page:$("page").value,id:s.value,title:s.options[s.selectedIndex].text,old:$("old").checked}}).then(poll).then(readLive))};
var reading=false;
function readLive(){if(local||!token||!live.on||reading||Date.now()<liveWait)return;reading=true;var rm=room;
  fn({action:"poll",room:rm}).then(function(r){if(rm!==room||r.skip)return;if(r.off)return poll();
    if(r.err){liveWait=Date.now()+(r.wait||10)*1000;return ltxt(r.err,1)}
    tally+=r.added;var t="Đang nhận · cập nhật "+new Date().toLocaleTimeString("vi-VN")+" · thêm "+tally+" khách";
    if(r.noname)t+=". Có "+r.noname+" bình luận Facebook không cho biết tên, cần thêm tay";if(r.more)t+=". Có quá nhiều bình luận, một số bình luận cũ chưa được đọc";
    ltxt(t,r.noname||r.more);if(r.added)return poll()})
  .catch(function(){if(live.on)ltxt("Mất kết nối, đang thử lại",1)}).then(function(){reading=false})}
setInterval(readLive,4500);

/* ---------- DANH SÁCH ---------- */
function li(t,sub){var l=document.createElement("li"),s=document.createElement("span");s.textContent=t;if(sub){var m=document.createElement("small");m.textContent=" "+sub;s.appendChild(m)}l.appendChild(s);return l}
function render(fresh){
  $("cnt").textContent=names.length;$("wcnt").textContent=wins.length;
  var L=$("list"),n=names.length,k=Math.min(n,300);L.innerHTML="";
  for(var i=n-1;i>=n-k;i--){(function(x,i){var l=li((i+1)+". "+x.n,x.s==="live"?"livestream":""),b=document.createElement("button");b.textContent="×";b.setAttribute("aria-label","Xóa "+x.n);b.onclick=function(){rm(x.id)};l.appendChild(b);if(i>=n-fresh)l.className="new";L.appendChild(l)})(names[i],i)}
  $("lmore").textContent=n>k?"Hiện "+k+" khách mới nhất, vòng quay vẫn có đủ "+n+" khách":"";
  $("wins").innerHTML="";wins.forEach(function(w){$("wins").appendChild(li("🏆 "+w.n,w.p))});
  $("spin").disabled=spinning||!n;build();draw()}
function rm(id){if(spinning)return;if(local){names=names.filter(function(x){return x.id!==id});saveLocal();return render(0)}R("vq_rm",{p_id:id}).then(poll).catch(fail)}
$("add").onclick=function(){var v=$("names").value.split(/[\n,;]+/).map(function(s){return s.trim().slice(0,80)}).filter(Boolean);if(!v.length||spinning)return;
  if(local){var t=Date.now();var a=v.map(function(n,i){return {id:t+i/1e4,n:n}});names=names.concat(a);$("names").value="";saveLocal();render(a.length);return addFx(a)}
  act(this,R("vq_add",{p_names:v}).then(function(){$("names").value="";return poll()}))};
$("clear").onclick=function(){if(spinning||!confirm("Xóa toàn bộ danh sách khách hàng?"))return;if(local){names=[];saveLocal();return render(0)}act(this,R("vq_clear").then(poll))};
$("clrw").onclick=function(){if(spinning||!confirm("Xóa toàn bộ kết quả trúng thưởng?"))return;if(local){wins=[];saveLocal();return render(0)}act(this,R("vq_wins_clear").then(poll))};
$("csv").onclick=function(){if(!wins.length)return alert("Chưa có kết quả trúng thưởng");
  var q=function(s){s=String(s||"");if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  var t="\ufeffSTT,Khách hàng,Giải thưởng,Bình luận,Thời gian\r\n"+wins.slice().reverse().map(function(w,i){return [i+1,q(w.n),q(w.p),q(w.m),q(new Date(w.t).toLocaleString("vi-VN"))].join(",")}).join("\r\n");
  var a=document.createElement("a");a.href=URL.createObjectURL(new Blob([t],{type:"text/csv"}));a.download="Ket qua vong quay.csv";a.click();setTimeout(function(){URL.revokeObjectURL(a.href)},5000)};

/* ---------- VÒNG QUAY (vẽ sẵn một lần rồi xoay, chạy mượt cả khi có hàng nghìn khách) ---------- */
var cv=$("wheel"),ctx=cv.getContext("2d"),buf=document.createElement("canvas");buf.width=buf.height=cv.width;
function build(){var W=buf.width,c=W/2,Rr=c-10,x=buf.getContext("2d"),n=names.length;x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,W);x.translate(c,c);
  if(!n){x.beginPath();x.arc(0,0,Rr,0,TP);x.fillStyle="#e9d9bd";x.fill();return}
  var a=TP/n,i;
  for(i=0;i<n;i++){x.beginPath();x.moveTo(0,0);x.arc(0,0,Rr,i*a,(i+1)*a);x.closePath();x.fillStyle=n>1&&i===n-1&&n%COLORS.length===1?"#555":COLORS[i%COLORS.length];x.fill();
    if(n<=300){x.strokeStyle="#fff";x.lineWidth=n>80?1.5:4;x.stroke()}}
  if(n<=120){var fs=Math.max(15,Math.min(54,Rr*a*.42));x.font="bold "+fs+"px system-ui,sans-serif";x.textAlign="right";x.textBaseline="middle";x.shadowColor="rgba(0,0,0,.5)";x.shadowBlur=4;x.fillStyle="#fff";
    for(i=0;i<n;i++){x.save();x.rotate((i+.5)*a);var t=names[i].n,m=Rr-150;if(x.measureText(t).width>m){while(t.length>1&&x.measureText(t+"…").width>m)t=t.slice(0,-1);t+="…"}x.fillText(t,Rr-34,0);x.restore()}}}
function draw(){var W=cv.width,c=W/2;ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,W);ctx.translate(c,c);ctx.save();ctx.rotate(rot);ctx.drawImage(buf,-c,-c);ctx.restore();
  ctx.beginPath();ctx.arc(0,0,c-10,0,TP);ctx.lineWidth=16;ctx.strokeStyle="#f5a300";ctx.stroke();
  ctx.textAlign="center";ctx.textBaseline="middle";
  if(!names.length){ctx.fillStyle="#5f4c40";ctx.font="bold 48px system-ui,sans-serif";ctx.fillText("Hãy thêm tên khách hàng",0,150)}
  ctx.beginPath();ctx.arc(0,0,72,0,TP);ctx.fillStyle="#fff";ctx.fill();ctx.lineWidth=10;ctx.strokeStyle="#c8102e";ctx.stroke();ctx.fillStyle="#c8102e";ctx.font="bold 44px sans-serif";ctx.fillText("★",0,3)}
function at(){var n=names.length;return Math.min(n-1,Math.floor(((((-Math.PI/2-rot)%TP)+TP)%TP)/(TP/n)))}
function pick(n){var b=new Uint32Array(1),m=Math.floor(4294967296/n)*n;do crypto.getRandomValues(b);while(b[0]>=m);return b[0]%n}
function spin(){if(spinning||!names.length||$("overlay").classList.contains("show")||$("app").hidden)return;
  spinning=true;$("spin").disabled=true;ac();var n=names.length,a=TP/n,w=pick(n),des=-Math.PI/2-(w+.5)*a+(Math.random()-.5)*a*.7;
  var d=(((des-rot)%TP)+TP)%TP+TP*(7+pick(3)),st=rot,t0=performance.now(),lastI=-1,lt=0;
  (function step(now){var p=Math.max(0,Math.min(1,(now-t0)/7000));rot=st+d*(1-Math.pow(1-p,4));draw();var i=at();if(i!==lastI){lastI=i;$("now").textContent=names[i].n;if(now-lt>60){lt=now;beep(900,.03,.05)}}
    if(p<1)requestAnimationFrame(step);else done(names[w])})(t0)}
function mask(m){return String(m||"").replace(/\+?\d(?:[\s.\-]?\d){7,}/g,function(s){return "*** *** "+s.replace(/\D/g,"").slice(-3)})}
function done(e){var pr=$("prize").value.trim(),rmv=$("remove").checked;
  $("wname").textContent=e.n;$("now").textContent=e.n;$("wprize").textContent=pr?"🎁 "+pr:"";$("wmsg").textContent=$("wsave").textContent="";$("overlay").classList.add("show");$("again").focus();fanfare();confetti();
  if(local){wins.unshift({n:e.n,p:pr,t:new Date().toISOString()});if(rmv)names=names.filter(function(x){return x.id!==e.id});saveLocal();spinning=false;return render(0)}
  $("again").disabled=true;
  (function save(k){R("vq_won",{p_id:e.id,p_prize:pr,p_remove:rmv}).then(function(r){if(r.err)$("wsave").textContent=r.err+". Vui lòng quay lại.";else if(r.m)$("wmsg").textContent="Bình luận: "+mask(r.m);end()})
    .catch(function(){if(k<4){$("wsave").textContent="Mạng chậm, đang lưu lại kết quả…";setTimeout(function(){save(k+1)},1500)}else{$("wsave").textContent="Chưa lưu được kết quả. Vui lòng ghi lại tên người trúng.";end()}})})(0);
  function end(){if($("wsave").textContent.indexOf("đang lưu")>0)$("wsave").textContent="";$("again").disabled=false;spinning=false;if(pending){var s=pending;pending=null;apply(s)}$("spin").disabled=!names.length;poll()}}
$("spin").onclick=spin;
$("again").onclick=function(){$("overlay").classList.remove("show");$("now").textContent="";cancelAnimationFrame(cf);draw();$("spin").focus()};
$("mode").onclick=function(){var s=document.body.classList.toggle("show");this.textContent=s?"Hiện bảng điều khiển":"Trình chiếu"};
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&$("overlay").classList.contains("show")&&!$("again").disabled)$("again").click()});

/* ---------- HIỆU ỨNG ---------- */
function addFx(a){$("tname").textContent=a.length>3?"+"+a.length+" khách":a.map(function(x){return x.n}).join(", ");$("toast").classList.add("show");clearTimeout(tt);tt=setTimeout(function(){$("toast").classList.remove("show")},2600);beep(660,.12,.12);beep(990,.2,.12,.1)}
var AC=null;function ac(){try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==="suspended")AC.resume()}catch(e){}}
document.addEventListener("pointerdown",ac,{once:true});
function beep(f,d,v,w){if(!AC||AC.state!=="running")return;var o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime+(w||0);o.type="triangle";o.frequency.value=f;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+d)}
function fanfare(){[523,659,784,1047,784,1047].forEach(function(f,i){beep(f,i===5?.9:.22,.22,i*.15)})}
var cf=0;function confetti(){cancelAnimationFrame(cf);var c=$("confetti"),x=c.getContext("2d"),W=c.width=innerWidth,H=c.height=innerHeight,P=[],t0=performance.now();x.clearRect(0,0,W,H);
  if(matchMedia("(prefers-reduced-motion:reduce)").matches)return;
  for(var i=0;i<180;i++)P.push({x:Math.random()*W,y:-Math.random()*H,v:2+Math.random()*4,s:6+Math.random()*8,r:Math.random()*6,c:COLORS[i%8]});
  (function f(n){x.clearRect(0,0,W,H);if(n-t0>9000)return;P.forEach(function(p){p.y+=p.v;p.r+=.08;p.x+=Math.sin(p.r);if(p.y>H)p.y=-20;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.fillStyle=p.c;x.fillRect(-p.s/2,-p.s/3,p.s,p.s*.6);x.restore()});cf=requestAnimationFrame(f)})(t0)}

/* ---------- KHỞI ĐỘNG ---------- */
render(0);token=get("vq_tk");
if(token)rpc("vq_status",{p_token:token}).then(function(s){return s.ok?enter():gate()}).catch(function(){gate()});else gate();
})();

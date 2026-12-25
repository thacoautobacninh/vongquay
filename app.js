(function(){
"use strict";
var COLORS=["#c8102e","#f5a300","#0a7d3b","#1b5fc1","#8e2bb5","#e8590c","#0b8a8a","#d6336c"],TP=2*Math.PI;
var $=function(i){return document.getElementById(i)};
var names=[],wins=[],live={},rot=0,spinning=false,rev=0,room=0,token="",local=false,first=true,tt=0,pending=null,liveWait=0,tally=0,seen={},tk={on:false,ws:null,buf:[],busy:false,t:0};
var Q=new URLSearchParams(location.search),DISP=Q.has("chieu"),hi=0,cur=null,lastK="",inited=false,ch=null;
if(DISP)document.body.classList.add("disp");
try{ch=new BroadcastChannel("vongquay")}catch(e){}
function say(m){if(ch)ch.postMessage(m)}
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
function gate(){tkStop();if(spinning&&DISP)$("overlay").classList.remove("show");token="";set("vq_tk","");$("app").hidden=true;$("gate").hidden=false;$("title").textContent="Vòng Quay May Mắn";
  return rpc("vq_status").then(function(s){isSetup=s.setup;$("pw2l").hidden=isSetup;$("gt").textContent=isSetup?"Đăng nhập":"Tạo mật khẩu lần đầu";$("gbtn").textContent=isSetup?"Đăng nhập":"Tạo mật khẩu";
    $("gn").textContent=isSetup?"":"Mật khẩu này dùng chung cho những người điều khiển vòng quay, từ 8 ký tự."}).catch(function(){$("gerr").textContent="Chưa kết nối được máy chủ. Có thể bấm Dùng nhanh để quay ngay."})}
$("gform").onsubmit=function(e){e.preventDefault();var p=$("pw").value;$("gerr").textContent="";
  if(!isSetup&&p!==$("pw2").value){$("gerr").textContent="Hai lần nhập chưa giống nhau";return}
  $("gbtn").disabled=true;rpc(isSetup?"vq_login":"vq_setup",{p_pw:p}).then(function(r){if(r.err){$("gerr").textContent=r.err;return}token=r.token;set("vq_tk",token);$("pw").value=$("pw2").value="";return enter()})
  .catch(function(){$("gerr").textContent="Không kết nối được máy chủ"}).then(function(){$("gbtn").disabled=false})};
$("golocal").onclick=function(){local=true;enterLocal()};
$("tologin").onclick=function(){if(spinning)return;tkStop();local=false;gate()};
$("out").onclick=function(){if(spinning)return;rpc("vq_logout",{p_token:token}).catch(function(){});gate()};
function open(){$("gate").hidden=true;$("app").hidden=false;$("proom").hidden=local;$("plocal").hidden=!local}
function enterLocal(){open();first=true;live={};readLocal();say({t:"go",local:true})}
function readLocal(){try{var d=JSON.parse(get("vq_local")||"{}")}catch(e){d={}}seen=d.s||{};var s={names:d.n||[],wins:d.w||[],cfg:Object.assign({prize:d.p||"",remove:d.r!==false},d.c),live:{},name:""};if(spinning)pending=s;else apply(s)}
function saveLocal(){set("vq_local",JSON.stringify({n:names,w:wins,p:$("prize").value,r:$("remove").checked,s:seen,c:{kw:$("kw").value.trim(),phone:$("phone").checked,once:$("once").checked}}))}
function enter(){local=false;return rpc("vq_rooms",{p_token:token}).then(function(l){
  if(!l.length&&DISP){setTimeout(enter,3000);return}
  if(!l.length)return rpc("vq_room_new",{p_token:token,p_name:"Vòng Quay May Mắn"}).then(function(){return enter()});
  var s=$("room");s.innerHTML="";l.forEach(function(r){var o=document.createElement("option");o.value=r.id;o.textContent=r.name;s.appendChild(o)});
  var w=+(DISP&&Q.get("p"))||+get("vq_room");room=l.some(function(r){return r.id===w})?w:l[0].id;s.value=room;if(!DISP){set("vq_room",String(room));say({t:"go",room:room})}open();rev=0;first=true;return poll()})}
$("room").onchange=function(){if(spinning){this.value=room;return}tkStop();room=+this.value;set("vq_room",String(room));say({t:"go",room:room});rev=0;first=true;tally=0;liveWait=0;poll()};
$("rnew").onclick=function(){if(spinning)return;var n=prompt("Tên chương trình mới, ví dụ: Livestream KIA tháng 1");if(n&&n.trim()){tkStop();act(this,rpc("vq_room_new",{p_token:token,p_name:n}).then(function(i){set("vq_room",String(i));tally=0;return enter()}))}};
$("rdel").onclick=function(){if(spinning)return;var s=$("room");if(confirm('Xóa hẳn chương trình "'+s.options[s.selectedIndex].text+'" cùng danh sách khách và kết quả?')){tkStop();act(this,R("vq_room_del").then(enter))}};

/* ---------- ĐỒNG BỘ ---------- */
var polling=false,again=false;
function poll(){if(local||!token)return Promise.resolve();if(polling){again=true;return Promise.resolve()}polling=true;var rm=room;
  return R("vq_state",{p_rev:rev}).then(function(s){if(rm!==room||local){again=true;return}if(s.gone){if(DISP){Q.delete("p");setTimeout(enter,2000);return}return enter()}if(!s.same){if(DISP)cmd((s.cfg||{}).spin,first);if(spinning)pending=s;else apply(s)}}).catch(function(){}).then(function(){polling=false;if(again){again=false;return poll()}})}
setInterval(poll,DISP?1000:2500);
function apply(s){
  rev=s.rev||0;var had={};names.forEach(function(x){had[x.id]=1});
  var nw=first?[]:s.names.filter(function(x){return !had[x.id]});
  names=s.names;wins=s.wins;live=s.live||{};
  if(!local)$("title").textContent=s.name;else $("title").textContent="Vòng Quay May Mắn";
  var c=s.cfg||{},f=document.activeElement;
  if(f!==$("prize"))$("prize").value=c.prize||"";$("remove").checked=c.remove!==false;
  if(f!==$("kw"))$("kw").value=c.kw||"";$("phone").checked=!!c.phone;$("once").checked=c.once!==false;
  $("info").textContent="";if(DISP){var add=function(t,b){if($("info").childNodes.length)$("info").append("  ·  ");$("info").append(t);if(b){var e=document.createElement("b");e.textContent=b;$("info").append(e)}};
    if(c.prize)add("Giải: ",c.prize);if(c.kw)add("Bình luận để tham gia: ",c.kw);add("Số khách: ",String(names.length))}
  first=false;render(nw.length);if(nw.length)addFx(nw);liveUI()}
function saveCfg(){if(DISP)return;if(local)return saveLocal();R("vq_cfg",{p_cfg:{prize:$("prize").value.trim(),remove:$("remove").checked,kw:$("kw").value.trim(),phone:$("phone").checked,once:$("once").checked}}).then(poll).catch(fail)}
["prize","remove","kw","phone","once"].forEach(function(i){$(i).onchange=saveCfg});

/* ---------- LIVESTREAM ---------- */
function fill(s,l,ph){s.innerHTML="";[{id:"",name:ph}].concat(l).forEach(function(x){var o=document.createElement("option");o.value=x.id;o.textContent=x.name;s.appendChild(o)})}
function ltxt(t,b){$("ltxt").textContent=t;$("ltxt").classList.toggle("bad",!!b)}
function liveUI(){var on=!!live.on||tk.on,pl=local?"tt":$("plat").value;$("plat").options[1].disabled=local;$("plat").value=pl;$("fbs").hidden=$("oldl").hidden=pl!=="fb";$("ttn").hidden=pl!=="tt";$("plive").classList.toggle("on",on);$("lset").hidden=on;$("lgo").textContent=on?"Dừng nhận, chốt danh sách":"Bắt đầu nhận";$("lgo").className=on?"stop":"go";
  if(on&&!$("ltxt").dataset.on){$("ltxt").dataset.on=1;if(!tk.on)ltxt("Đang kết nối: "+(live.title||"livestream"))}
  if(!on&&$("ltxt").dataset.on){delete $("ltxt").dataset.on;ltxt("Đã dừng nhận bình luận")}}
$("lload").onclick=function(){act(this,fn({action:"pages"}).then(function(r){if(r.err)return ltxt(r.err,1);fill($("page"),r.pages,"Chọn Fanpage");ltxt("Chọn Fanpage rồi chọn livestream");
  var w=get("vq_page");if(r.pages.length===1)w=r.pages[0].id;if(r.pages.some(function(p){return p.id===w})){$("page").value=w;return lives()}}))};
function lives(){var p=$("page").value;set("vq_page",p);if(!p)return fill($("live"),[],"Chọn Fanpage trước");
  return fn({action:"lives",page:p}).then(function(r){if(r.err)return ltxt(r.err,1);if($("page").value!==p)return;
    fill($("live"),r.lives.map(function(v){return {id:v.id,name:(v.status==="LIVE"?"● ĐANG PHÁT: ":"")+(v.title||"Livestream")+" ("+new Date(v.t).toLocaleString("vi-VN",{hour:"2-digit",minute:"2-digit",day:"2-digit",month:"2-digit"})+")"}}),r.lives.length?"Chọn livestream":"Chưa có livestream nào");
    var a=r.lives.filter(function(v){return v.status==="LIVE"})[0];if(a)$("live").value=a.id;ltxt(a?"Đã tìm thấy livestream đang phát":"Chưa thấy livestream đang phát; hãy bấm Tải danh sách lại khi đã lên sóng")})}
$("page").onchange=function(){Promise.resolve(lives()).catch(fail)};
$("plat").value=get("vq_plat")==="fb"?"fb":"tt";$("plat").onchange=function(){set("vq_plat",this.value);liveUI()};
$("lgo").onclick=function(){
  if(tk.on)return act(this,tkFlush(true).then(function(){tkStop();liveUI()}));
  if(!live.on&&$("plat").value==="tt"){saveCfg();return tkStart()}
  if(live.on)return act(this,R("vq_live",{p_live:null}).then(poll));
  var s=$("live");if(!s.value)return ltxt("Hãy bấm Tải danh sách và chọn livestream trước",1);
  tally=0;liveWait=0;act(this,R("vq_live",{p_live:{page:$("page").value,id:s.value,title:s.options[s.selectedIndex].text,old:$("old").checked}}).then(poll).then(readLive))};
var reading=false;
function readLive(){if(DISP||local||!token||!live.on||reading||Date.now()<liveWait)return;reading=true;var rm=room;
  fn({action:"poll",room:rm}).then(function(r){if(rm!==room||r.skip)return;if(r.off)return poll();
    if(r.err){liveWait=Date.now()+(r.wait||10)*1000;return ltxt(r.err,1)}
    tally+=r.added;var t="Đang nhận · cập nhật "+new Date().toLocaleTimeString("vi-VN")+" · thêm "+tally+" khách";
    if(r.noname)t+=". Có "+r.noname+" bình luận Facebook không cho biết tên, cần thêm tay";if(r.more)t+=". Có quá nhiều bình luận, một số bình luận cũ chưa được đọc";
    ltxt(t,r.noname||r.more);if(r.added)return poll()})
  .catch(function(){if(live.on)ltxt("Mất kết nối, đang thử lại",1)}).then(function(){reading=false})}
setInterval(readLive,4500);

/* TikTok: ứng dụng TikFinity trên cùng máy phát sự kiện của phiên live qua ws://localhost:21213 */
function norm(x){return String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[đĐ]/g,"d").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"")}
function hasPhone(x){return /(?:\+?84|0)[35789]\d{8}(?!\d)/.test(String(x||"").replace(/[.\-\s()]/g,""))}
function tkStart(){tk.on=true;tk.buf=[];tally=0;tk.read=0;tk.f={kw:norm($("kw").value),phone:$("phone").checked,once:$("once").checked};liveUI();ltxt("Đang kết nối TikFinity…");tkOpen()}
function tkStop(){tk.on=false;clearTimeout(tk.t);var w=tk.ws;tk.ws=null;tk.buf=[];if(w)w.close()}
function tkOpen(){if(!tk.on)return;var w;try{w=new WebSocket("ws://localhost:21213/")}catch(e){return ltxt("Trình duyệt này không cho kết nối TikFinity. Vui lòng dùng Chrome hoặc Edge.",1)}tk.ws=w;
  w.onopen=function(){if(tk.ws===w){tk.up=Date.now();tkSay()}};
  w.onclose=function(){if(tk.ws!==w)return;tk.up=0;tk.t=setTimeout(tkOpen,3000);lna().then(function(p){if(!tk.on||tk.ws!==w)return;
    ltxt(/Claude\//.test(navigator.userAgent)?"Chưa kết nối được: cửa sổ trong ứng dụng Claude chặn TikFinity. Hãy mở trang này bằng Chrome hoặc Edge.":
      p==="denied"?"Chưa kết nối được: trình duyệt đang chặn. Bấm biểu tượng bên trái địa chỉ trang, cho phép truy cập ứng dụng trên thiết bị (mạng cục bộ), rồi tải lại trang.":
      p==="prompt"?"Đang chờ quyền: hãy bấm Cho phép trong hộp thoại của trình duyệt. Nếu không thấy hộp thoại, kiểm tra TikFinity Desktop đã mở chưa.":
      "Chưa kết nối được: không thấy TikFinity Desktop đang chạy trên máy này. Bản TikFinity mở trên web không dùng được, cần cài bản Desktop. Đang thử lại…",1)})};
  w.onmessage=function(m){if(tk.ws!==w)return;var j;try{j=JSON.parse(m.data)}catch(e){return}if(!j||j.event!=="chat"||!j.data)return;
    var d=j.data,u=d.user||{},c=String(d.comment||d.content||""),n=String(d.nickname||u.nickname||d.uniqueId||u.uniqueId||"").trim().slice(0,80),id=d.userId||u.userId||d.uniqueId||u.uniqueId;
    tk.read++;if(!n||!id||(tk.f.kw&&norm(c).indexOf(tk.f.kw)<0)||(tk.f.phone&&!hasPhone(c)))return;
    tk.buf.push({n:n,uid:tk.f.once?"t"+id:"m"+(d.msgId||id+"-"+Date.now()+"-"+tk.read),msg:c.slice(0,500)});if(Date.now()-(tk.last||0)>1000){tk.last=Date.now();tkFlush().catch(function(){})}}}
function lna(){var P=navigator.permissions;if(!P)return Promise.resolve("");return P.query({name:"loopback-network"}).catch(function(){return P.query({name:"local-network-access"})}).then(function(x){return x.state}).catch(function(){return ""})}
function tkSay(){if(!tk.read)return ltxt(Date.now()-tk.up>20000?"Đã kết nối TikFinity nhưng chưa có bình luận nào. Kiểm tra trong TikFinity đã nhập đúng tài khoản TikTok và đang báo Connected, và phiên live đã bắt đầu.":"Đã kết nối TikFinity, đang chờ bình luận đầu tiên",Date.now()-tk.up>20000);
  ltxt("Đang nhận từ TikTok · đã đọc "+(tk.read||0)+" bình luận · thêm "+tally+" khách")}
function tkFlush(last){if(!tk.on||(tk.busy&&!last)||(spinning&&local))return Promise.resolve();
  if(tk.busy)return new Promise(function(r){setTimeout(r,300)}).then(function(){return tkFlush(true)});
  var b=tk.buf.splice(0,300),up=tk.ws&&tk.ws.readyState===1;if(!b.length){if(up)tkSay();return Promise.resolve()}
  if(local){var a=[];b.forEach(function(x){if(!seen[x.uid]){seen[x.uid]=1;a.push({id:x.uid,n:x.n,m:x.msg,s:"live"})}});tally+=a.length;if(a.length){names=names.concat(a);saveLocal();render(a.length);addFx(a)}if(up)tkSay();return Promise.resolve()}
  tk.busy=true;var rm=room,ws=tk.ws;return R("vq_push",{p_rows:b}).then(function(c){if(rm!==room||!tk.on)return;tally+=c;if(up)tkSay();if(c)return poll()})
    .catch(function(){if(rm===room&&tk.on){tk.buf=b.concat(tk.buf);ltxt("Mạng chậm, đang gửi lại danh sách",1);if(last)throw new Error("Chưa lưu hết khách mới do mạng chậm. Vui lòng bấm dừng lại lần nữa.")}}).then(function(){tk.busy=false},function(e){tk.busy=false;throw e})
    .then(function(){if(last&&tk.on&&tk.buf.length)return tkFlush(true)})}
setInterval(function(){tkFlush().catch(function(){})},1000);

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
  if(local){var t=Date.now();var a=v.map(function(n,i){return {id:t+"-"+i,n:n}});names=names.concat(a);$("names").value="";saveLocal();render(a.length);return addFx(a)}
  $("names").value="";var rm=room;addQ=addQ.then(function(){return rpc("vq_add",{p_token:token,p_room:rm,p_names:v})}).then(poll,function(e){$("names").value=v.concat($("names").value||[]).join("\n");fail(e)})};
/* Enter: ghi ngay vào danh sách; Shift + Enter: xuống dòng để nhập nhiều tên */
var addQ=Promise.resolve();
$("names").onkeydown=function(e){if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!e.repeat)$("add").onclick()}};
$("clear").onclick=function(){if(spinning||!confirm("Xóa toàn bộ danh sách khách hàng?"))return;if(local){names=[];var k={};wins.forEach(function(w){if(w.u)k[w.u]=1});seen=k;saveLocal();return render(0)}act(this,R("vq_clear").then(poll))};
$("clrw").onclick=function(){if(spinning||!confirm("Xóa toàn bộ kết quả trúng thưởng?"))return;if(local){wins=[];saveLocal();return render(0)}act(this,R("vq_wins_clear").then(poll))};
$("csv").onclick=function(){if(!wins.length)return alert("Chưa có kết quả trúng thưởng");
  var q=function(s){s=String(s||"");if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  var t="\ufeffSTT,Khách hàng,Giải thưởng,Bình luận,Thời gian\r\n"+wins.slice().reverse().map(function(w,i){return [i+1,q(w.n),q(w.p),q(w.m),q(new Date(w.t).toLocaleString("vi-VN"))].join(",")}).join("\r\n");
  var a=document.createElement("a");a.href=URL.createObjectURL(new Blob([t],{type:"text/csv"}));a.download="Ket qua vong quay.csv";a.click();setTimeout(function(){URL.revokeObjectURL(a.href)},5000)};

/* ---------- VÒNG QUAY (vẽ sẵn một lần rồi xoay, chạy mượt cả khi có hàng nghìn khách) ---------- */
var cv=$("wheel"),ctx=cv.getContext("2d"),buf=document.createElement("canvas");buf.width=buf.height=cv.width;
var nver=0;function build(){nver++;var W=buf.width,c=W/2,Rr=c-10,x=buf.getContext("2d"),n=names.length;x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,W);x.translate(c,c);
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
function send(c){cur=c;say({t:"cmd",room:local?0:room,c:c});if(!local){var rm=room,go=function(k){rpc("vq_cfg",{p_token:token,p_room:rm,p_cfg:{spin:c}}).catch(function(){if(k&&cur===c)setTimeout(function(){go(k-1)},700)})};go(3)}}
function spin(){if(DISP||spinning||!names.length||$("overlay").classList.contains("show")||$("app").hidden)return;
  var w=pick(names.length);send({k:Date.now()+"-"+pick(1e6),st:"spin",id:names[w].id,n:names[w].n,p:$("prize").value.trim()});turn(w,done)}
/* Lệnh từ màn hình quản trị, nhận qua cùng trình duyệt (tức thì) hoặc qua máy chủ (khoảng 1 giây) */
function cmd(c,skip){if(!c||!c.k)return;if(skip&&!inited){inited=true;lastK=c.k;cur=c;return}inited=true;
  var nw=c.k!==lastK;if(!nw&&cur&&RANK[c.st]<RANK[cur.st])return;
  if(nw&&parseInt(c.k,10)<parseInt(lastK||"0",10))return;
  lastK=c.k;cur=c;if(nw){if(!spinning)play();return}
  if($("overlay").classList.contains("show")){if(c.m)$("wmsg").textContent="Bình luận: "+c.m;if(c.st==="close")hide()}}
var RANK={spin:0,won:1,close:2},shownAt=0;
function hide(){clearTimeout(hide.t);var w=3500-(Date.now()-shownAt);if(w>0){var k=cur.k;hide.t=setTimeout(function(){if(cur.k===k)hide()},w);return}$("overlay").classList.remove("show");$("now").textContent="";cancelAnimationFrame(cf);draw()}
function play(){var c=cur;if(c.st==="close")return;$("overlay").classList.remove("show");var i=names.findIndex(function(x){return x.id===c.id});if(i<0){names=names.concat([{id:c.id,n:c.n}]);i=names.length-1;build()}
  turn(i,function(e){spinning=false;reveal(e.n,c.p);shownAt=Date.now();if(pending){var s=pending;pending=null;apply(s)}
    if(cur.k!==c.k)return play();if(cur.m)$("wmsg").textContent="Bình luận: "+cur.m;if(cur.st==="close")hide()})}
function turn(w,cb){
  spinning=true;$("spin").disabled=true;ac();var n=names.length,a=TP/n,win=names[w],ended=false,des=-Math.PI/2-(w+.5)*a+(Math.random()-.5)*a*.7;
  var d=(((des-rot)%TP)+TP)%TP+TP*(7+pick(3)),st=rot,t0=performance.now(),lastI=-1,lt=0;
  (function step(now){var p=Math.max(0,Math.min(1,(now-t0)/7000));rot=st+d*(1-Math.pow(1-p,4));draw();var i=at();if(i!==lastI){lastI=i;$("now").textContent=names[i].n;if(now-lt>60){lt=now;beep(900,.03,.05)}}
    if(ended)return;if(p<1)requestAnimationFrame(step);else fin()})(t0);
  function fin(){if(ended)return;ended=true;rot=st+d;draw();cb(win)}
  setTimeout(fin,7400)}
function reveal(n,p){$("wname").textContent=n;$("now").textContent=DISP?"":n;$("wprize").textContent=p?"🎁 "+p:"";$("wmsg").textContent=$("wsave").textContent="";$("overlay").classList.add("show");fanfare();if(DISP||!shown())confetti()}
function shown(){return Date.now()-hi<6000}
function mask(m){return String(m||"").replace(/\+?\d(?:[\s.\-]?\d){7,}/g,function(s){return "*** *** "+s.replace(/\D/g,"").slice(-3)})}
function done(e){var c0=cur,pr=c0.p,rmv=$("remove").checked;reveal(e.n,pr);$("again").focus();var won=function(m){if(m){$("wmsg").textContent="Bình luận: "+mask(m);send(Object.assign({},c0,{st:"won",m:mask(m)}))}};
  if(local){wins.unshift({n:e.n,p:pr,m:e.m,u:e.m!==undefined?e.id:0,t:new Date().toISOString()});won(e.m);if(rmv)names=names.filter(function(x){return x.id!==e.id});saveLocal();spinning=false;return render(0)}
  $("again").disabled=true;
  (function save(k){R("vq_won",{p_id:e.id,p_prize:pr,p_remove:rmv}).then(function(r){if(r.err)$("wsave").textContent=r.err+". Vui lòng quay lại.";else won(r.m);end()})
    .catch(function(){if(k<4){$("wsave").textContent="Mạng chậm, đang lưu lại kết quả…";setTimeout(function(){save(k+1)},1500)}else{$("wsave").textContent="Chưa lưu được kết quả. Vui lòng ghi lại tên người trúng.";end()}})})(0);
  function end(){if($("wsave").textContent.indexOf("đang lưu")>0)$("wsave").textContent="";$("again").disabled=false;spinning=false;if(pending){var s=pending;pending=null;apply(s)}$("spin").disabled=!names.length;poll()}}
$("spin").onclick=spin;
$("again").onclick=function(){if(cur)send(Object.assign({},cur,{st:"close"}));$("overlay").classList.remove("show");$("now").textContent="";cancelAnimationFrame(cf);draw();$("spin").focus()};
function durl(){return location.origin+location.pathname+"?chieu=1"}
$("dopen").onclick=function(){if(!window.open(durl()+(local?"&local=1":""),"vqchieu","popup,width=1280,height=720"))alert("Trình duyệt đang chặn cửa sổ mới. Vui lòng cho phép cửa sổ bật lên rồi bấm lại.")};
$("dcopy").onclick=function(){if(local)return alert("Chế độ dùng nhanh chỉ chiếu được trên cùng máy này. Hãy đăng nhập để chiếu ở máy khác.");var u=durl()+"&p="+room,b=this;
  Promise.resolve().then(function(){return navigator.clipboard.writeText(u)}).then(function(){b.textContent="Đã sao chép link";setTimeout(function(){b.textContent="Sao chép link cho máy khác"},2500)}).catch(function(){prompt("Sao chép link này:",u)})};
$("fs").onclick=function(){ac();var e=document.documentElement;if(e.requestFullscreen)e.requestFullscreen().catch(function(){});this.style.display="none"};
document.addEventListener("fullscreenchange",function(){if(DISP&&!document.fullscreenElement)$("fs").style.display=""});
if(ch)ch.onmessage=function(m){m=m.data||{};
  if(!DISP){if(m.t==="hi"){hi=Date.now();dst()}return}
  if($("app").hidden&&!m.local&&m.t!=="go")return;
  if(m.t==="cmd"&&m.room===(local?0:room))cmd(m.c);
  if(m.t==="go"&&!Q.get("p")){if(m.local){if(!local){local=true;enterLocal()}}else if(token&&(local||m.room!==room)){inited=false;lastK="";$("overlay").classList.remove("show");set("vq_room",String(m.room));enter().catch(function(){})}}};
function dst(){$("dstat").textContent=shown()?"Đang mở trên máy này. Kéo cửa sổ sang màn hình hoặc máy chiếu.":"Chưa mở trên máy này"}
if(DISP){setInterval(function(){say({t:"hi"})},1500);say({t:"hi"});
  window.addEventListener("storage",function(e){if(e.key==="vq_local"&&local)readLocal();if(e.key==="vq_tk"&&e.newValue&&!token)location.reload()})}
else setInterval(dst,2000);
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&$("overlay").classList.contains("show")&&!$("again").disabled)$("again").click()});

/* ---------- TÊN CHẠY DỌC HAI BÊN (màn hình chiếu): chỉ vẽ các dòng đang thấy ---------- */
if(DISP)(function(){var S=[$("rollL"),$("rollR")].map(function(e,k){return {e:e,b:e.firstChild,k:k,off:0,key:""}}),t0=0,calm=matchMedia("(prefers-reduced-motion:reduce)").matches;
  function row(i){var p=document.createElement("p");p.textContent=names[i].n;return p}
  (function tick(t){var dt=Math.min(.1,(t-t0)/1000||0);t0=t;S.forEach(function(s){
    var n=Math.floor((names.length+1-s.k)/2),H=s.e.clientHeight;if(!H)return;if(!n){if(s.key){s.b.innerHTML="";s.key=""}return}
    var h=s.b.firstChild?s.b.firstChild.getBoundingClientRect().height:0;if(!h){s.b.replaceChildren(row(s.k));return}
    var fit=n*h<=H,cnt=fit?n:Math.ceil(H/h)+1;
    if(fit)s.off=0;else s.off=(s.off+Math.max(.8,Math.min(2.5,n/60))*dt)%n;
    var o=calm?Math.floor(s.off/4)*4:s.off,f=Math.floor(o),key=nver+"|"+f+"|"+cnt;
    if(key!==s.key){s.key=key;var a=[];for(var j=0;j<cnt;j++)a.push(row(((f+j)%n)*2+s.k));s.b.replaceChildren.apply(s.b,a)}
    s.b.style.transform="translateY("+(fit?(H-n*h)/2:-(o-f)*h)+"px)"});requestAnimationFrame(tick)})(0)})();

/* ---------- HIỆU ỨNG ---------- */
function addFx(a){$("tname").textContent=a.length>3?"+"+a.length+" khách":a.map(function(x){return x.n}).join(", ");$("toast").classList.add("show");clearTimeout(tt);tt=setTimeout(function(){$("toast").classList.remove("show")},2600);beep(660,.12,.12);beep(990,.2,.12,.1)}
var AC=null;function ac(){try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==="suspended")AC.resume()}catch(e){}}
document.addEventListener("pointerdown",ac,{once:true});
function beep(f,d,v,w){if(!DISP&&shown())return;if(!AC||AC.state!=="running")return;var o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime+(w||0);o.type="triangle";o.frequency.value=f;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+d)}
function fanfare(){[523,659,784,1047,784,1047].forEach(function(f,i){beep(f,i===5?.9:.22,.22,i*.15)})}
var cf=0;function confetti(){cancelAnimationFrame(cf);var c=$("confetti"),x=c.getContext("2d"),W=c.width=innerWidth,H=c.height=innerHeight,P=[],t0=performance.now();x.clearRect(0,0,W,H);
  if(matchMedia("(prefers-reduced-motion:reduce)").matches)return;
  for(var i=0;i<180;i++)P.push({x:Math.random()*W,y:-Math.random()*H,v:2+Math.random()*4,s:6+Math.random()*8,r:Math.random()*6,c:COLORS[i%8]});
  (function f(n){x.clearRect(0,0,W,H);if(n-t0>9000)return;P.forEach(function(p){p.y+=p.v;p.r+=.08;p.x+=Math.sin(p.r);if(p.y>H)p.y=-20;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.fillStyle=p.c;x.fillRect(-p.s/2,-p.s/3,p.s,p.s*.6);x.restore()});cf=requestAnimationFrame(f)})(t0)}

/* ---------- KHỞI ĐỘNG ---------- */
render(0);
(function boot(){token=get("vq_tk");if(DISP&&Q.has("local")){local=true;return enterLocal()}
  if(!token)return gate();
  rpc("vq_status",{p_token:token}).then(function(s){return s.ok?enter():gate()}).catch(function(){if(local||!$("app").hidden)return;$("gate").hidden=false;$("gerr").textContent="Chưa kết nối được máy chủ, đang thử lại…";setTimeout(boot,3000)})})();
})();

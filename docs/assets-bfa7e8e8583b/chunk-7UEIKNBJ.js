import{a as Ft}from"./chunk-TJRQ43V4.js";import{a as R,c as Bt}from"./chunk-M6RJ64QE.js";import{d as Q,e as Ot,f as jt,h as ot}from"./chunk-PM3CSLBF.js";import{a as Pt}from"./chunk-RKWLCYLA.js";import{a as Ut}from"./chunk-5DFIP3GP.js";import{a as Lt,b as It,c as Rt,d as Et,e as V}from"./chunk-ZKZ7KSG5.js";import{d as mt}from"./chunk-IWKWAOC7.js";import{b as ut}from"./chunk-A4PG5QO3.js";import{a as pt,s as Dt}from"./chunk-KPF5EXZO.js";import{A as ct,Aa as m,Ba as u,Da as Tt,Ga as Mt,J as I,O as et,Q as O,R as _,S as kt,T as dt,W as at,X as St,Y as E,Z as st,_ as xt,e as yt,ka as G,la as At,m as wt,ma as qt,ra as Ct,z as U}from"./chunk-BP2IWITM.js";var Y=12,ee=Object.entries({"":"\u0412\u0441\u0435 \u0441\u0442\u0430\u0442\u0443\u0441\u044B",returned:"\u0417\u0430\u0432\u0435\u0440\u0448\u0451\u043D\u043D\u044B\u0435",cancelled:"\u041E\u0442\u043C\u0435\u043D\u0451\u043D\u043D\u044B\u0435",expired:"\u0418\u0441\u0442\u0451\u043A\u0448\u0438\u0435"}),ae={returned:"\u0417\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0430",expired:"\u0421\u0440\u043E\u043A \u0438\u0441\u0442\u0451\u043A",cancelled:"\u041E\u0442\u043C\u0435\u043D\u0435\u043D\u0430"},Ht=t=>String(t??"").trim().toLocaleLowerCase("ru").replaceAll("\u0451","\u0435");function se(t){let e=["\u041D\u043E\u043C\u0435\u0440 \u0431\u0440\u043E\u043D\u0438","\u0421\u0442\u0430\u0442\u0443\u0441","\u0421\u0442\u0430\u043D\u0446\u0438\u044F","\u0412\u0435\u043B\u043E\u0441\u0438\u043F\u0435\u0434","\u0422\u0438\u043F \u0432\u0435\u043B\u043E\u0441\u0438\u043F\u0435\u0434\u0430","\u041D\u0430\u0447\u0430\u043B\u043E \u043F\u043E \u0431\u0440\u043E\u043D\u0438 (\u0410\u0441\u0442\u0430\u043D\u0430)","\u0412\u044B\u0434\u0430\u0447\u0430 (\u0410\u0441\u0442\u0430\u043D\u0430)","\u0412\u043E\u0437\u0432\u0440\u0430\u0442 (\u0410\u0441\u0442\u0430\u043D\u0430)","\u0412 \u043F\u0440\u043E\u043A\u0430\u0442\u0435, \u0441\u0435\u043A.","\u041F\u0440\u043E\u0431\u0435\u0433, \u043A\u043C","\u0421\u0443\u043C\u043C\u0430 \u043F\u043E \u0442\u0430\u0440\u0438\u0444\u0443, \u20B8"],a=o=>Number.isFinite(o)?E(o)+" "+St(o):"",r=t.map(o=>{let{timed:n,elapsed:s,measured:i,meters:p}=R([o]);return[o.id,ae[G(o)]??"",I(o.stationId)?.name??o.stationId,o.bikeId.toUpperCase(),U[o.type]?.name??o.type,a(o.startsAt),a(o.pickedUpAt),a(o.returnedAt),n?Math.floor(s/1e3):"",i?String(p/1e3).replace(".",","):"",Number.isSafeInteger(o.total)&&o.total>=0?o.total:""]});return Ft([e,...r])}function Kt(t,e,a,r){return t.has(e)||e==="all"?e:a||r?"all":t.keys().next().value}function Zt(t,{month:e,status:a,query:r,opened:o,count:n,hasCurrent:s}){if(!n)return"";let i=Kt(t,e,r,a),p=t.values().next().value;return`<details class="card booking-archive"${o??(!s||e||a||r)?" open":""}>
    <summary>${m("history")}<span class="archive-title">\u0418\u0441\u0442\u043E\u0440\u0438\u044F \u0431\u0440\u043E\u043D\u0435\u0439</span><span class="archive-total">${n}</span><i class="history-chevron" aria-hidden="true"></i></summary>
    <div class="archive-period">
      <label class="archive-search">\u041F\u043E\u0438\u0441\u043A
        <input type="search" data-archive-query value="${u(r)}" placeholder="\u0421\u0442\u0430\u043D\u0446\u0438\u044F, \u0432\u0435\u043B\u043E\u0441\u0438\u043F\u0435\u0434 \u0438\u043B\u0438 \u043D\u043E\u043C\u0435\u0440 \u0431\u0440\u043E\u043D\u0438" maxlength="120">
      </label>
      ${t.size>1?`<label>\u041C\u0435\u0441\u044F\u0446<select data-booking-month>${V([["all","\u0412\u0441\u0435 \u043C\u0435\u0441\u044F\u0446\u044B"],...Array.from(t,([h,w])=>[h,w.label])],i)}</select></label>`:`<strong>${p.label}</strong>`}
      <label>\u0421\u0442\u0430\u0442\u0443\u0441<select data-archive-status>${V(ee,a)}</select></label>
      <div class="archive-count"><span role="status" data-month-count></span>
        <div class="archive-actions"><button type="button" class="button button-outline" data-archive-reset hidden>\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0444\u0438\u043B\u044C\u0442\u0440\u044B</button>
          <button type="button" class="button button-outline" data-archive-export aria-describedby="archive-export-hint" disabled>${m("download")} \u0421\u043A\u0430\u0447\u0430\u0442\u044C CSV</button></div>
      </div>
      <small id="archive-export-hint" class="archive-export-hint">\u0412 \u0444\u0430\u0439\u043B \u043F\u043E\u043F\u0430\u0434\u0443\u0442 \u0432\u0441\u0435 \u0437\u0430\u043F\u0438\u0441\u0438 \u043F\u043E \u0442\u0435\u043A\u0443\u0449\u0435\u043C\u0443 \u0444\u0438\u043B\u044C\u0442\u0440\u0443.</small>
      <p class="archive-export-feedback" data-archive-export-feedback role="status"></p>
    </div>
    <div data-month-bookings></div>
    <button type="button" class="button button-outline archive-more" data-archive-more hidden>\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0435\u0449\u0451</button>
  </details>`}function Me(t,e,a,r,o){let n=t.querySelector(".booking-archive");if(!n)return;let s=n.querySelector("[data-archive-query]"),i=n.querySelector("[data-booking-month]"),p=n.querySelector("[data-archive-status]"),c=n.querySelector("[data-month-count]"),h=n.querySelector("[data-archive-reset]"),w=n.querySelector("[data-archive-export]"),$=n.querySelector("[data-archive-export-feedback]"),y=n.querySelector("[data-archive-more]"),S=n.querySelector("[data-month-bookings]"),x=r.month,d=Y,f,v=[];function k(b){let l=Ht(s.value).replaceAll("\u2116"," ").trim(),g=l?l.split(/\s+/):[],A=Kt(e,x,l,p.value);i&&(i.value=A);let C=(A==="all"?[...e.values()]:[e.get(A)]).flatMap(M=>M.bookings).filter(M=>{if(p.value&&G(M)!==p.value)return!1;if(!g.length)return!0;let it=I(M.stationId)?.name??M.stationId,K=Ht([it,M.bikeId,M.id,U[M.type]?.name].join(" "));return g.every(X=>K.includes(X))});f=A,v=C,w.disabled=!C.length,$.textContent="";let F=b?C.findIndex(M=>M.id===b):-1;F>=d&&(d=Math.ceil((F+1)/Y)*Y);let D=C.slice(0,d);S.innerHTML=D.length?ot(D,Q,a):'<p class="archive-empty">\u041F\u043E \u044D\u0442\u0438\u043C \u0443\u0441\u043B\u043E\u0432\u0438\u044F\u043C \u043F\u043E\u0435\u0437\u0434\u043E\u043A \u0438 \u0431\u0440\u043E\u043D\u0435\u0439 \u043D\u0435\u0442.</p>';let P=l||p.value||A==="all"?"\u041D\u0430\u0439\u0434\u0435\u043D\u043E: ":"\u0411\u0440\u043E\u043D\u0435\u0439 \u0437\u0430 \u043C\u0435\u0441\u044F\u0446: ";c.textContent=P+C.length+(C.length>D.length?" \xB7 \u043F\u043E\u043A\u0430\u0437\u0430\u043D\u043E "+D.length:""),h.hidden=!l&&!p.value&&!x,y.hidden=C.length<=D.length,F>=0&&S.querySelector(`[data-booking-row="${CSS.escape(b)}"] h3 a`)?.focus()}function T(){!n.isConnected||t.inert||o({month:x,status:p.value,query:s.value,opened:n.open})}function q(){d=Y,k(),T()}s.addEventListener("input",q),p.addEventListener("change",q),i?.addEventListener("change",()=>{x=i.value,q()}),n.addEventListener("toggle",T),h.addEventListener("click",()=>{x="",s.value=p.value="",q(),s.focus({preventScroll:!0})}),y.addEventListener("click",()=>{let b=d;d+=Y,k(),S.querySelectorAll("h3 a")[b]?.focus()}),w.addEventListener("click",()=>{if(!v.length)return;let b;try{b=URL.createObjectURL(new Blob([se(v)],{type:"text/csv;charset=utf-8"}));let l=document.createElement("a");l.href=b,l.download="velostation-bookings-"+f+".csv",n.append(l),l.click(),l.remove(),$.textContent="\u0424\u0430\u0439\u043B \u0441 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u043C\u0438 \u0437\u0430\u043F\u0438\u0441\u044F\u043C\u0438 \u043F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u043B\u0435\u043D."}catch{$.textContent="\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u0438\u0442\u044C CSV. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0435\u0449\u0451 \u0440\u0430\u0437."}finally{b&&setTimeout(()=>URL.revokeObjectURL(b),3e4)}}),k(r.returnId)}var B=864e5,zt=7*B,j=3,bt={week:8,month:6},Wt=new Intl.DateTimeFormat("ru-KZ",{timeZone:"UTC",day:"numeric",month:"short"}),oe=new Intl.DateTimeFormat("ru-KZ",{timeZone:"UTC",month:"long",year:"numeric"}),ne=new Intl.DateTimeFormat("ru-KZ",{timeZone:"UTC",day:"2-digit",month:"2-digit"}),re=new Intl.DateTimeFormat("ru-KZ",{timeZone:"UTC",month:"short"}),ie=new Intl.DateTimeFormat("ru-KZ",{timeZone:"UTC",day:"numeric",month:"short",year:"numeric"}),W={distance:{title:"\u041F\u0440\u043E\u0431\u0435\u0433",field:"meters",recorded:"measured",format:O,empty:"\u041F\u0440\u043E\u0431\u0435\u0433 \u043D\u0435 \u0437\u0430\u043F\u0438\u0441\u0430\u043D",coverage:"\u041F\u0440\u043E\u0431\u0435\u0433 \u0437\u0430\u043F\u0438\u0441\u0430\u043D"},time:{title:"\u0412\u0440\u0435\u043C\u044F",field:"elapsed",recorded:"timed",format:_,empty:"\u0412\u0440\u0435\u043C\u044F \u043D\u0435 \u0437\u0430\u043F\u0438\u0441\u0430\u043D\u043E",coverage:"\u0412\u0440\u0435\u043C\u044F \u0437\u0430\u043F\u0438\u0441\u0430\u043D\u043E"},rides:{title:"\u041F\u043E\u0435\u0437\u0434\u043A\u0438",field:"completed",recorded:"completed",format:t=>t.toLocaleString("ru-KZ")},cost:{title:"\u0421\u0442\u043E\u0438\u043C\u043E\u0441\u0442\u044C",label:"\u041F\u043E \u0442\u0430\u0440\u0438\u0444\u0430\u043C",field:"tariffTotal",recorded:"priced",format:et,empty:"\u0421\u0442\u043E\u0438\u043C\u043E\u0441\u0442\u044C \u043D\u0435 \u0437\u0430\u043F\u0438\u0441\u0430\u043D\u0430",coverage:"\u0421\u0442\u043E\u0438\u043C\u043E\u0441\u0442\u044C \u0437\u0430\u043F\u0438\u0441\u0430\u043D\u0430"}},ht=t=>new Date(E(t)),nt=t=>t.getTime()-(t.getUTCDay()+6)%7*B,$t=(t,e=0)=>Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+e,1),Vt=t=>t.getUTCFullYear()*12+t.getUTCMonth(),ft=(t,e)=>e==="week"?nt(t):$t(t),J=t=>new Date(t).toISOString().slice(0,10),le=(t,e)=>$t(new Date(t),e),N=(t,e,a)=>a==="week"?t+e*zt:le(t,e),vt=(t,e)=>N(t,1,e)-B,Nt=(t,e,a)=>a==="week"?(nt(e)-nt(t))/zt:Vt(e)-Vt(t);function ce(t,e,a){let r=a==="week",o=bt[a],n=new Map;for(let i=1-o;i<=0;i++){let p=N(e,i,a),c=r?Wt.formatRange(p,p+6*B):oe.format(p),h=(r?ne:re).format(p).replace(/\.$/,"");n.set(p,{start:p,key:J(p),label:c,tick:h,trips:[]})}let s=r?nt:$t;for(let{date:i,booking:p}of t)n.get(s(i))?.trips.push(p);return[...n.values()].map(i=>({...i,totals:R(i.trips)}))}function gt(t,e){let{period:a,today:r,trips:o}=t,n=ft(r,a),s=/^\d{4}-\d{2}-\d{2}$/.test(e)?new Date(e):r,i=Number.isFinite(s.getTime())&&(s===r||J(s)===e),p=o.at(-1)?.date??r,c=bt[a],h=Math.floor(Nt(p,r,a)/c),w=i?Math.floor(Nt(s,r,a)/c):0,$=Math.max(0,Math.min(h,w)),y=N(n,-$*c,a),S=ce(o,y,a),x=S.find(d=>i&&d.start===ft(s,a))??S.at(-1);return{current:n,series:S,selected:x,label:ie.formatRange(S[0].start,vt(y,a)),previous:$<h?J(N(y,-c,a)):"",next:$>0?J(N(y,c,a)):""}}function Ue(t,e,a=Date.now()){let r=e.get("period")==="month"?"month":"week",o=e.get("metric"),n=Object.hasOwn(W,o)?o:"distance",s=[],i=!1;for(let c of t){if(c.status!=="returned")continue;let h=c.returnedAt;if(!Number.isFinite(h)||Math.abs(h)>864e13){i=!0;continue}h<=a&&s.push({date:ht(h),booking:c})}s.sort((c,h)=>h.booking.returnedAt-c.booking.returnedAt||c.booking.id.localeCompare(h.booking.id));let p={period:r,metric:n,trips:s,today:ht(a),undated:i};return{...p,window:gt(p,e.get("bucket"))}}function z(t,e){let a=W[e],r=t[a.recorded],o=t[a.field],n=!!(t.completed&&!r),s=r&&r<t.completed?`${a.coverage} \u0443 ${r} \u0438\u0437 ${t.completed} \u043F\u043E\u0435\u0437\u0434\u043E\u043A`:"";return{value:o,missing:n,text:n?a.empty:a.format(o),note:s}}function de(t,e,a,r){if(!t.some(n=>n.totals.completed))return'<p class="mileage-empty">\u0417\u0430 \u044D\u0442\u043E\u0442 \u043F\u0435\u0440\u0438\u043E\u0434 \u043D\u0435\u0442 \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D\u043D\u044B\u0445 \u043F\u043E\u0435\u0437\u0434\u043E\u043A.</p>';let o=Math.max(1,...t.map(n=>n.totals[W[e].field]));return`<div class="mileage-bars" role="group" aria-label="\u0412\u044B\u0431\u0440\u0430\u0442\u044C ${r==="week"?"\u043D\u0435\u0434\u0435\u043B\u044E":"\u043C\u0435\u0441\u044F\u0446"}">
    ${t.map(n=>{let s=z(n.totals,e),i=s.value?Math.max(1,s.value/o*100):0;return`<button type="button" class="mileage-bucket" aria-pressed="${n===a}" data-bucket-start="${n.key}"${n===a?"":' tabindex="-1"'}
        aria-label="${u([n.tick,n.label,s.text,s.note].filter(Boolean).join(", "))}">
        <span class="mileage-column" aria-hidden="true"${s.missing?" data-unrecorded":""}><span${s.missing?"":` style="height: ${i}%"`}></span></span>
        <span class="mileage-tick">${u(n.tick)}</span></button>`}).join("")}</div>`}function ue(t,e){let{metric:a,period:r,trips:o,today:n}=t,s=N(e.start,-1,r),i=vt(s,r),p=e.start===t.window.current,c=p?Math.min((n.getTime()-e.start)/B,(i-s)/B+1):void 0;if(!o.length||c===0)return"";let h=p?e.start+(c-1)*B:vt(e.start,r),w=p?s+(c-1)*B:i,$=(q,b)=>R(o.filter(({date:l})=>l>=q&&l<=b).map(({booking:l})=>l)),y=p?$(e.start,h):e.totals,S=$(s,w);if(!y.completed&&!S.completed)return"";let x=z(y,a),d=z(S,a),f=x.value-d.value,k=![x,d].some(q=>q.missing||q.note)?`${f>0?"+":f<0?"\u2212":""}${W[a].format(Math.abs(f))}`:"",T=(q,b,l,g)=>`<div><dt>${q}<small>${u(Wt.formatRange(b,l))}</small></dt>
    <dd>${u(g.text)}${g.note?`<small>${u(g.note)}</small>`:""}</dd></div>`;return`<section class="mileage-comparison" aria-label="\u0421\u0440\u0430\u0432\u043D\u0435\u043D\u0438\u0435 \u0441 \u043F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0438\u043C \u043F\u0435\u0440\u0438\u043E\u0434\u043E\u043C" data-mileage-comparison>
    <header><strong>\u0421\u0440\u0430\u0432\u043D\u0435\u043D\u0438\u0435 \u043F\u0435\u0440\u0438\u043E\u0434\u043E\u0432</strong>${k?`<span data-mileage-difference>\u0420\u0430\u0437\u043D\u0438\u0446\u0430 ${u(k)}</span>`:""}</header>
    ${p?`<p>\u041F\u043E\u043B\u043D\u044B\u0445 \u0434\u043D\u0435\u0439 \u0434\u043B\u044F \u0441\u0440\u0430\u0432\u043D\u0435\u043D\u0438\u044F \xB7 ${c}</p>`:""}
    <dl>${T("\u0412\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u0439 \u043F\u0435\u0440\u0438\u043E\u0434",e.start,h,x)}${T("\u041F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0438\u0439 \u043F\u0435\u0440\u0438\u043E\u0434",s,w,d)}</dl>
  </section>`}function _t(t,e){let{metric:a}=t,{text:r,note:o}=z(e.totals,a),n=Object.entries(W).filter(([i])=>i!==a).map(([i,p])=>{let c=z(e.totals,i);return`<div><dt>${p.label||p.title}</dt><dd${c.missing?' class="mileage-missing"':""}>${u(c.text)}
      ${c.note?`<small>\u0423 ${e.totals[p.recorded]} \u0438\u0437 ${e.totals.completed} \u043F\u043E\u0435\u0437\u0434\u043E\u043A</small>`:""}</dd></div>`}).join(""),s=[o,a==="cost"?"\u0421\u0442\u043E\u0438\u043C\u043E\u0441\u0442\u044C \u043F\u043E \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u043C \u0442\u0430\u0440\u0438\u0444\u0430\u043C.":""].filter(Boolean).join(" \xB7 ");return`<p class="mileage-reading"><span data-mileage-label>${u(e.label)}</span>
    <strong data-mileage-value>${u(r)}</strong><small data-mileage-note>${u(s)}</small></p>
    <dl class="mileage-breakdown" aria-label="\u0414\u0440\u0443\u0433\u0438\u0435 \u043F\u043E\u043A\u0430\u0437\u0430\u0442\u0435\u043B\u0438 \u043F\u0435\u0440\u0438\u043E\u0434\u0430">${n}</dl>${ue(t,e)}`}function Gt(t,e,a,r){if(!t.trips.length)return'<p class="mileage-trips-empty">\u0412 \u044D\u0442\u043E\u043C \u0438\u043D\u0442\u0435\u0440\u0432\u0430\u043B\u0435 \u043D\u0435\u0442 \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D\u043D\u044B\u0445 \u043F\u043E\u0435\u0437\u0434\u043E\u043A.</p>';let o=t.trips.slice(0,r),n=e==="rides"?"distance":e;return`<ul class="mileage-trip-rows">${o.map(i=>{let p=I(i.stationId)?.name??i.stationId,c=z(R([i]),n),h=kt(i.returnedAt)+" \xB7 "+at(i.returnedAt);return`<li><a href="${u(a("/booking/"+encodeURIComponent(i.id)))}" class="mileage-trip" data-chart-trip="${u(i.id)}">
      <span><strong>${u(p)}</strong><time datetime="${new Date(i.returnedAt).toISOString()}">${h}</time></span>
      <span class="${c.missing?"mileage-trip-missing":""}">${u(c.missing?"\u0411\u0435\u0437 \u0434\u0430\u043D\u043D\u044B\u0445":c.text)}</span>${m("arrow")}</a></li>`}).join("")}</ul>${o.length<t.trips.length?`
    <button type="button" class="button button-outline" data-mileage-more>\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u0435\u0449\u0451 \u043F\u043E\u0435\u0437\u0434\u043A\u0438</button>
    <small>\u041F\u043E\u043A\u0430\u0437\u0430\u043D\u043E ${o.length} \u0438\u0437 ${t.trips.length}</small>`:""}`}function Qt(t,e,a){let{period:r,window:{series:o,selected:n,label:s,previous:i,next:p}}=t,c=o.some(h=>h.totals.completed);return`<div class="mileage-period-range">
    <p class="mileage-caption" data-mileage-caption tabindex="-1">${u(s)}</p>
    ${i||p?`<div role="group" aria-label="\u0410\u0440\u0445\u0438\u0432 \u0433\u0440\u0430\u0444\u0438\u043A\u0430">
      <button type="button" data-mileage-range="previous" aria-label="\u0411\u043E\u043B\u0435\u0435 \u0440\u0430\u043D\u043D\u0438\u0439 \u043F\u0435\u0440\u0438\u043E\u0434"${i?"":" disabled"}>${m("arrow")}</button>
      <button type="button" data-mileage-range="next" aria-label="\u0411\u043E\u043B\u0435\u0435 \u043F\u043E\u0437\u0434\u043D\u0438\u0439 \u043F\u0435\u0440\u0438\u043E\u0434"${p?"":" disabled"}>${m("arrow")}</button>
    </div>`:""}</div>
    ${de(o,t.metric,n,r)}
    ${c?`<div data-mileage-summary aria-live="polite">${_t(t,n)}</div>
      <section class="mileage-trips" aria-labelledby="mileage-trips-${r}">
        <h4 id="mileage-trips-${r}">\u041F\u043E\u0435\u0437\u0434\u043A\u0438 \u0437\u0430 \u043F\u0435\u0440\u0438\u043E\u0434</h4>
        <div data-mileage-trips>${Gt(n,t.metric,e,a)}</div>
      </section>`:""}`}function Yt(t){return`<section class="card mileage-chart" data-mileage-chart aria-labelledby="mileage-chart-title">
    <div class="mileage-heading">
      <h3 id="mileage-chart-title">\u0414\u0438\u043D\u0430\u043C\u0438\u043A\u0430 \u043F\u043E\u0435\u0437\u0434\u043E\u043A</h3>
      <div class="mileage-switch" role="group" aria-label="\u041F\u0435\u0440\u0438\u043E\u0434 \u0433\u0440\u0430\u0444\u0438\u043A\u0430">
        ${[["week","\u041D\u0435\u0434\u0435\u043B\u0438"],["month","\u041C\u0435\u0441\u044F\u0446\u044B"]].map(([e,a])=>`<button type="button" data-mileage-period="${e}" aria-controls="mileage-${e}" aria-pressed="${t.period===e}">${a}</button>`).join("")}
      </div>
    </div>
    <div class="mileage-metrics" role="group" aria-label="\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u0435\u043B\u044C \u0433\u0440\u0430\u0444\u0438\u043A\u0430">
      ${Object.entries(W).map(([e,{title:a}])=>`<button type="button" data-mileage-metric="${e}" aria-pressed="${t.metric===e}">${a}</button>`).join("")}
    </div>
    ${Object.keys(bt).map(e=>`<div id="mileage-${e}" data-mileage-panel="${e}"${t.period===e?"":" hidden"}>
      ${t.period===e?Qt(t,a=>a,j):""}</div>`).join("")}
    <p class="sr-only" role="status" data-mileage-range-status></p>
    ${t.undated?'<p class="mileage-undated">\u041F\u043E\u0435\u0437\u0434\u043A\u0438 \u0431\u0435\u0437 \u0434\u0430\u0442\u044B \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430 \u0443\u0447\u0442\u0435\u043D\u044B \u0442\u043E\u043B\u044C\u043A\u043E \u0432 \u043E\u0431\u0449\u0435\u0439 \u0441\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043A\u0435.</p>':""}
  </section>`}function Oe(t,e,a,r,o){let n=t.querySelector("[data-mileage-chart]");if(!n)return;let s={...e},i=new Map([...n.querySelectorAll("[data-mileage-panel]")].map(d=>[d.dataset.mileagePanel,d])),p=n.querySelector("[data-mileage-range-status]"),c=j,h=()=>i.get(s.period);function w(){let d=h().querySelector(".mileage-bars"),f=d?.querySelector('[aria-pressed="true"]');if(!f||d.scrollWidth<=d.clientWidth)return;let v=d.getBoundingClientRect(),k=f.getBoundingClientRect();k.left<v.left?d.scrollLeft+=k.left-v.left:k.right>v.right&&(d.scrollLeft+=k.right-v.right)}let $=typeof ResizeObserver=="function"?new ResizeObserver(w):null;$?.observe(n),w();function y(){let d=h().querySelector("[data-mileage-trips]");return d&&(d.innerHTML=Gt(s.window.selected,s.metric,a,c)),d}function S(){let d=h();d.innerHTML=Qt(s,a,c),d.hidden=!1;let f=d.querySelector(".mileage-bars");return f&&ut(f),w(),d}function x(){let d=s.window.selected;r({period:s.period,metric:s.metric,bucket:d.start===s.window.current?null:d.key})}if(o){let d=s.window.selected.trips.findIndex(v=>v.id===o);d>=c&&(c=Math.ceil((d+1)/j)*j,y()),(n.querySelector(`[data-chart-trip="${CSS.escape(o)}"]`)??n.querySelector('[data-bucket-start][aria-pressed="true"]'))?.focus()}return n.addEventListener("keydown",d=>{let f=d.target.closest("[data-bucket-start]");if(!f||!["ArrowLeft","ArrowRight","Home","End"].includes(d.key))return;let v=[...f.parentElement.children],k=v.indexOf(f),T=d.key==="Home"?0:d.key==="End"?v.length-1:Math.max(0,Math.min(v.length-1,k+(d.key==="ArrowLeft"?-1:1)));d.preventDefault(),v[T].click(),v[T].focus()}),n.addEventListener("click",d=>{if(d.target.closest("[data-mileage-more]")){let b=c;c+=j,y()?.querySelectorAll("[data-chart-trip]")[b]?.focus();return}let f=d.target.closest("button[data-mileage-metric], button[data-mileage-period], button[data-bucket-start], button[data-mileage-range]");if(!f||f.getAttribute("aria-pressed")==="true")return;let{mileageMetric:v,mileagePeriod:k,bucketStart:T,mileageRange:q}=f.dataset;if(q){let b=s.window[q];if(!b)return;c=j,s.window=gt(s,b);let l=S(),g=l.querySelector(`[data-mileage-range="${q}"]:enabled`);(g??l.querySelector("[data-mileage-caption]")).focus({preventScroll:!0}),p.textContent=g?s.window.label:"",x();return}if(T){c=j,s.window.selected=s.window.series.find(A=>A.key===T);let b=h(),l=b.querySelector('[aria-pressed="true"]');l.setAttribute("aria-pressed","false"),l.tabIndex=-1,f.setAttribute("aria-pressed","true"),f.tabIndex=0;let g=b.querySelector("[data-mileage-summary]");g.innerHTML=_t(s,s.window.selected),ut(g),w(),y()}else{if(k){c=j;let{selected:l,current:g}=s.window,A=l.trips[0],L=A?ht(A.returnedAt):new Date(l.start),C=l.start===g?null:J(ft(L,k));h().hidden=!0,s.period=k,s.window=gt(s,C)}else s.metric=v;f.closest('[role="group"]').querySelector('[aria-pressed="true"]').setAttribute("aria-pressed","false"),f.setAttribute("aria-pressed","true"),S()}x()}),()=>$?.disconnect()}var Jt=6e4;function H(t,e,a,r,o){return t+"?"+new URLSearchParams({mode:o,type:a,hours:r,...e?{station:e}:{}})}function pe({id:t,name:e,area:a},r){let{type:o,hours:n}=r??{},s=r?H("/stations",t,o,n,"now"):"/stations?"+new URLSearchParams({station:t});return`<li class="card favorite-station-card" data-favorite-station="${u(t)}">
    <div class="favorite-place"><span class="favorite-pin">${m("pin")}</span>
      <div><h3><a href="${u(s)}" data-favorite-map>${u(e)}</a></h3><p>${u(a)}</p></div></div>
    <button type="submit" name="stationId" value="${u(t)}" class="favorite-button"
      aria-label="\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E, ${u(e)}" title="\u0423\u0431\u0440\u0430\u0442\u044C \u0438\u0437 \u0438\u0437\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E">${m("heart")}</button>
    ${r?`<p class="favorite-availability"><span data-favorite-stock>\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u043D\u0430\u043B\u0438\u0447\u0438\u0435\u2026</span></p>
      <div class="favorite-actions">
        <a class="button button-dark favorite-scan" data-favorite-scan aria-label="\u0421\u043A\u0430\u043D\u0438\u0440\u043E\u0432\u0430\u0442\u044C QR \u043D\u0430 \u0441\u0442\u0430\u043D\u0446\u0438\u0438 ${u(e)}" hidden>${m("scan")} \u0421\u043A\u0430\u043D\u0438\u0440\u043E\u0432\u0430\u0442\u044C QR</a>
        <a class="button button-outline favorite-book" data-favorite-book href="${u(H("/booking/new",t,o,n,"schedule"))}"
          aria-label="\u0417\u0430\u0431\u0440\u043E\u043D\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043D\u0430 \u0441\u0442\u0430\u043D\u0446\u0438\u0438 ${u(e)}">${m("calendar")} \u0417\u0430\u0431\u0440\u043E\u043D\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043D\u0430 \u0432\u0440\u0435\u043C\u044F</a>
      </div>`:""}
  </li>`}function Xt(t,e){let a=Lt(),r=It(),o=window.history.state?.favoriteStock,n=t.length&&a.length&&r.length?{type:Et(o?.type),hours:Rt(o?.hours)}:null,s=n?H("/stations",null,n.type,n.hours,"now"):"/stations";return`<section class="account-section account-favorites" aria-labelledby="favorites-title">
    <header><h2 id="favorites-title" tabindex="-1">\u0418\u0437\u0431\u0440\u0430\u043D\u043D\u044B\u0435 \u0441\u0442\u0430\u043D\u0446\u0438\u0438</h2>
      ${t.length?`<a href="${u(s)}" data-favorite-map-all>${m("map")} \u041D\u0430 \u043A\u0430\u0440\u0442\u0443</a>`:""}</header>
    <p class="favorites-feedback" role="status" tabindex="-1">${u(e)}</p>
    ${n?`<div class="favorite-stock-tools" data-favorite-tools>
      <label>\u0422\u0438\u043F \u0432\u0435\u043B\u043E\u0441\u0438\u043F\u0435\u0434\u0430<select data-favorite-type>${V(a,n.type)}</select></label>
      <label>\u0414\u043B\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0441\u0442\u044C<select data-favorite-hours>${V(r,n.hours)}</select></label>
      <div class="favorite-stock-refresh"><p role="status">\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u043D\u0430\u043B\u0438\u0447\u0438\u0435\u2026</p>
        <button type="button" class="button button-outline" data-favorite-refresh aria-label="\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u043D\u0430\u043B\u0438\u0447\u0438\u0435" aria-disabled="true">${m("refresh")} \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C</button></div>
    </div>`:""}
    ${t.length?`<form data-action="removeFavorite"><p class="form-message" role="status" tabindex="-1"></p>
      <fieldset class="favorite-set" aria-labelledby="favorites-title"><ul class="record-list favorite-list">
      ${t.map(i=>pe(i,n)).join("")}</ul></fieldset></form>`:`<div class="card favorite-empty"><p>${m("heart")} \u0421\u043E\u0445\u0440\u0430\u043D\u044F\u0439\u0442\u0435 \u0441\u0442\u0430\u043D\u0446\u0438\u0438 \u0441\u0435\u0440\u0434\u0435\u0447\u043A\u043E\u043C \u043D\u0430 \u043A\u0430\u0440\u0442\u0435.</p>
        <a class="button button-outline" href="/stations">\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043A\u0430\u0440\u0442\u0443</a></div>`}
  </section>`}function Ne(t,e){let a=t.querySelector("[data-favorite-tools]");if(!a)return;let r=[...t.querySelectorAll("[data-favorite-station]")].map(l=>({id:l.dataset.favoriteStation,badge:l.querySelector("[data-favorite-stock]"),map:l.querySelector("[data-favorite-map]"),scan:l.querySelector("[data-favorite-scan]"),book:l.querySelector("[data-favorite-book]")})),o=a.querySelector("[data-favorite-type]"),n=a.querySelector("[data-favorite-hours]"),s=a.querySelector("[role=status]"),i=a.querySelector("[data-favorite-refresh]"),p=t.querySelector("[data-favorite-map-all]"),c=()=>({type:o.value,hours:Number(n.value)}),h=({type:l,hours:g})=>JSON.stringify([l,g]),w=r.map(l=>l.id),$,y,S=!1,x=!1,d;function f(l,g){let{type:A,hours:L}=c(),C=g&&at(g.startsAt),F=g&&l==="current";p.href=e(H("/stations",null,A,L,"now"));let D=!0;for(let{id:P,badge:M,map:it,scan:K,book:X}of r){let Z=mt(g?.counts,P,A),tt=yt(I(P),g?.pauses),lt=F&&Z>0&&!tt;D&&=Z!=null,M.dataset.state=tt?"paused":Z==null?"unknown":lt?"ready":"known",M.textContent=tt?Ut(tt):Z==null?l==="checking"?"\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u043D\u0430\u043B\u0438\u0447\u0438\u0435\u2026":"\u041D\u0430\u043B\u0438\u0447\u0438\u0435 \u043D\u0435 \u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043E":Z>0?(F?"\u0421\u0432\u043E\u0431\u043E\u0434\u043D\u043E ":"\u0411\u044B\u043B\u043E \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u043E ")+Z:F?"\u0421\u0435\u0439\u0447\u0430\u0441 \u043D\u0435\u0442 \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u044B\u0445":"\u0421\u0432\u043E\u0431\u043E\u0434\u043D\u044B\u0445 \u043D\u0435 \u0431\u044B\u043B\u043E",it.href=e(H("/stations",P,A,L,"now")),X.href=e(H("/booking/new",P,A,L,"schedule")),K.href=e(H("/booking/new",P,A,L,"scan")),!lt&&!K.hidden&&document.activeElement===K&&X.focus({preventScroll:!0}),K.hidden=!lt}l==="current"?s.textContent=(D?"\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u043E \u0432 ":"\u041D\u0430\u043B\u0438\u0447\u0438\u0435 \u043F\u043E \u0447\u0430\u0441\u0442\u0438 \u0441\u0442\u0430\u043D\u0446\u0438\u0439 \u0443\u0442\u043E\u0447\u043D\u044F\u0435\u0442\u0441\u044F \xB7 ")+C:l==="checking"?s.textContent=C?"\u041E\u0431\u043D\u043E\u0432\u043B\u044F\u0435\u043C \xB7 \u0434\u0430\u043D\u043D\u044B\u0435 \u043D\u0430 "+C:"\u041F\u0440\u043E\u0432\u0435\u0440\u044F\u0435\u043C \u043D\u0430\u043B\u0438\u0447\u0438\u0435\u2026":l==="stale"?s.textContent="\u041D\u0430\u043B\u0438\u0447\u0438\u0435 \u043D\u0443\u0436\u043D\u043E \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \xB7 \u0434\u0430\u043D\u043D\u044B\u0435 \u043D\u0430 "+C:s.textContent=C?"\u041D\u0435 \u043E\u0431\u043D\u043E\u0432\u0438\u043B\u043E\u0441\u044C \xB7 \u0434\u0430\u043D\u043D\u044B\u0435 \u043D\u0430 "+C:"\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u043D\u0430\u043B\u0438\u0447\u0438\u0435.",i.setAttribute("aria-disabled",String(l==="checking"))}function v(l=Jt){clearTimeout(d),!(!S||document.hidden)&&(y?.legacy&&y.key===h(c())?d=setTimeout(()=>f("stale",y),l):d=setTimeout(k,l))}async function k(){let l=c(),g={key:h(l)};if(x||g.key===$?.key)return;clearTimeout(d),$=g;let A=y?.key===g.key?y:void 0;f("checking",A);try{let L=await Dt.stationStockNow(l.hours,l.type,w);if(x||$!==g)return;if(!Number.isFinite(L?.startsAt)||!r.some(({id:C})=>mt(L.counts,C,l.type)!=null))throw Error("Missing availability");y={...L,key:g.key,checkedAt:Date.now()},f("current",y)}catch{!x&&$===g&&f("error",A)}finally{!x&&$===g&&($=void 0,v())}}function T(){if(clearTimeout(d),!S||document.hidden)return;let l=y?.key===h(c())?Jt-(Date.now()-y.checkedAt):0;l>0?v(l):k()}function q(){window.history.replaceState({...window.history.state,favoriteStock:c()},""),k()}o.addEventListener("change",q),n.addEventListener("change",q),i.addEventListener("click",()=>{k()}),document.addEventListener("visibilitychange",T);let b=typeof IntersectionObserver=="function"&&new IntersectionObserver(([l])=>{S=l.isIntersecting,T()},{rootMargin:"100px"});return b?b.observe(a.parentElement):(S=!0,T()),()=>{x=!0,clearTimeout(d),b&&b.disconnect(),document.removeEventListener("visibilitychange",T)}}function he(t){return`<dialog class="rental-dialog" id="monthly-goal-dialog" aria-labelledby="monthly-goal-dialog-title" data-monthly-goal-dialog>
    <header><span class="feature-icon">${m("locate")}</span><div><h2 id="monthly-goal-dialog-title">\u0426\u0435\u043B\u044C \u043F\u043E \u043F\u0440\u043E\u0431\u0435\u0433\u0443</h2>
      <p>\u0412\u044B\u0431\u0440\u0430\u043D\u043D\u0430\u044F \u0446\u0435\u043B\u044C \u043F\u043E\u0432\u0442\u043E\u0440\u044F\u0435\u0442\u0441\u044F \u043A\u0430\u0436\u0434\u044B\u0439 \u043C\u0435\u0441\u044F\u0446.</p></div></header>
    <form class="form-grid" data-action="saveMonthlyGoal">
      <label>\u0421\u043A\u043E\u043B\u044C\u043A\u043E \u0445\u043E\u0442\u0438\u0442\u0435 \u043F\u0440\u043E\u0435\u0445\u0430\u0442\u044C \u0437\u0430 \u043C\u0435\u0441\u044F\u0446, \u043A\u043C<input name="kilometers" type="number" inputmode="numeric" min="1" max="${1e4}" step="1"
        value="${t?t/1e3:""}" required autofocus></label>
      <p class="form-message" role="status" tabindex="-1"></p>
      <div class="reschedule-actions">
        <button type="button" class="button button-outline" data-goal-close>\u0417\u0430\u043A\u0440\u044B\u0442\u044C</button>
        <button type="submit" class="button button-dark">\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0446\u0435\u043B\u044C</button>
      </div>
      ${t?'<button type="submit" name="intent" value="remove" formnovalidate class="button button-outline goal-remove">\u0423\u0431\u0440\u0430\u0442\u044C \u0446\u0435\u043B\u044C</button>':""}
    </form>
  </dialog>`}function te(t,e,a){if(!t)return"";let r=Date.now(),o=E(r).slice(0,7),n=R(e.filter(w=>Number.isFinite(w.returnedAt)&&w.returnedAt<=r&&E(w.returnedAt).slice(0,7)===o)),s=t.meters,i=s>0&&n.meters>=s,p=s?Math.min(100,Math.floor(n.meters/s*100)):0,c=O(n.meters),h=s?O(s):"";return`<section class="card monthly-goal" data-monthly-goal aria-labelledby="monthly-goal-title">
    <span class="feature-icon" aria-hidden="true">${m(i?"check":"locate")}</span>
    <div class="monthly-goal-copy"><h3 id="monthly-goal-title">\u0426\u0435\u043B\u044C \u043D\u0430 \u043C\u0435\u0441\u044F\u0446</h3>
      <p class="monthly-goal-month">${u(st(r))}</p>
      ${t.unavailable?"<p>\u0426\u0435\u043B\u044C \u0432\u0440\u0435\u043C\u0435\u043D\u043D\u043E \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430.</p>":`<p><strong>${c}</strong> ${s?"\u0438\u0437 "+h:"\u0437\u0430\u043F\u0438\u0441\u0430\u043D\u043E \u0437\u0430 \u043C\u0435\u0441\u044F\u0446"}</p>
      ${i?'<p class="monthly-goal-complete">\u0426\u0435\u043B\u044C \u0434\u043E\u0441\u0442\u0438\u0433\u043D\u0443\u0442\u0430</p>':""}
      ${n.completed>n.measured?'<p class="monthly-goal-limited">\u0423 \u0447\u0430\u0441\u0442\u0438 \u043F\u043E\u0435\u0437\u0434\u043E\u043A \u0437\u0430 \u044D\u0442\u043E\u0442 \u043C\u0435\u0441\u044F\u0446 \u043F\u0440\u043E\u0431\u0435\u0433 \u043D\u0435 \u0443\u043A\u0430\u0437\u0430\u043D.</p>':""}`}
      ${a?`<p class="monthly-goal-feedback" role="status" tabindex="-1" data-monthly-goal-notice>${u(a)}</p>`:""}</div>
    ${s?`<div class="monthly-goal-meter">
      <div class="monthly-goal-ring" aria-hidden="true" style="--goal-progress:${p}%"><span>${p}%</span></div>
      <progress class="sr-only" max="${s}" value="${Math.min(n.meters,s)}" aria-label="\u041F\u0440\u043E\u0433\u0440\u0435\u0441\u0441 \u0446\u0435\u043B\u0438" aria-valuetext="${c} \u0438\u0437 ${h}"></progress></div>`:""}
    <div class="monthly-goal-actions">${t.unavailable?`<button type="button" class="button button-outline" data-retry>${m("refresh")} \u041F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C</button>`:`<button type="button" class="button button-outline" data-goal-open aria-haspopup="dialog" aria-controls="monthly-goal-dialog">${s?"\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0446\u0435\u043B\u044C":"\u0417\u0430\u0434\u0430\u0442\u044C \u0446\u0435\u043B\u044C"}</button>`}</div>
    ${t.unavailable?"":he(s)}
  </section>`}function Ye(t){let e=t.querySelector("[data-monthly-goal-dialog]");if(!e)return;let a=e.querySelector("form");t.querySelector("[data-goal-open]").addEventListener("click",()=>{a.reset(),a.querySelector(".form-message").textContent="",e.showModal()}),e.querySelector("[data-goal-close]").addEventListener("click",()=>{a.dataset.busy||e.close()}),e.addEventListener("cancel",r=>{a.dataset.busy&&r.preventDefault()})}var rt='<p class="form-message" role="status"></p>';function fe({bike:t,selection:e}){let a=U[t.type];return`<aside class="auth-ride card" aria-labelledby="auth-bike-name">
    <div class="auth-bike">
      <div class="auth-bike-photo">${Tt(t.type,"eager")||m("bike")}</div>
      <div class="auth-bike-id"><h2 id="auth-bike-name">${u(a.name)}</h2>
        <span>${u(t.id.toUpperCase())}</span></div>
    </div>
    <p class="auth-station">${m("pin")} ${u(t.station.name)}</p>
    <div class="auth-tariff"><span>${m("clock")} \u0422\u0430\u0440\u0438\u0444 \u043D\u0430 ${e.hours} \u0447</span>
      <strong>${et(a.price*e.hours)}</strong></div>
    <a class="auth-edit" href="/booking/new?${new URLSearchParams({bike:t.id})}">\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0442\u0430\u0440\u0438\u0444 ${m("arrow")}</a>
  </aside>`}function ua(t,e,a,r,o,n,s=!1){let i=t.endsWith("/register"),p=i?"\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u0430\u043A\u043A\u0430\u0443\u043D\u0442":o?"\u0412\u043E\u0439\u0442\u0438 \u0434\u043B\u044F \u043F\u043E\u0435\u0437\u0434\u043A\u0438":"\u0412\u043E\u0439\u0442\u0438 \u0432 \u043A\u0430\u0431\u0438\u043D\u0435\u0442",c=i?"\u0417\u0430\u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0438\u0440\u043E\u0432\u0430\u0442\u044C\u0441\u044F":o?"\u0412\u043E\u0439\u0442\u0438 \u0438 \u043D\u0430\u0447\u0430\u0442\u044C \u043F\u043E\u0435\u0437\u0434\u043A\u0443":"\u0412\u043E\u0439\u0442\u0438",h=(i?"/auth/login":"/auth/register")+(e?"?"+new URLSearchParams({next:e}):""),w="/auth/recover"+(e?"?"+new URLSearchParams({next:e}):""),$=o?"\u041F\u043E\u0441\u043B\u0435 \u0432\u0445\u043E\u0434\u0430 \u043D\u0430\u0447\u043D\u0451\u0442\u0441\u044F \u043F\u043E\u0435\u0437\u0434\u043A\u0430 \u0438 \u0437\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u0441\u044F \u0442\u0430\u0439\u043C\u0435\u0440.":e.startsWith("/staff")?"\u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439\u0442\u0435 \u0430\u043A\u043A\u0430\u0443\u043D\u0442 \u0441\u043E\u0442\u0440\u0443\u0434\u043D\u0438\u043A\u0430 \u0434\u043B\u044F \u0434\u043E\u0441\u0442\u0443\u043F\u0430 \u043A \u043F\u0430\u043D\u0435\u043B\u0438 \u043F\u0440\u043E\u043A\u0430\u0442\u0430.":e.startsWith("/booking/new")||e==="booking"?"\u041F\u043E\u0441\u043B\u0435 \u0432\u0445\u043E\u0434\u0430 \u0432\u044B \u0432\u0435\u0440\u043D\u0451\u0442\u0435\u0441\u044C \u043A \u0431\u0440\u043E\u043D\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u044E.":"";return`<section class="container page auth-page${o?" auth-with-ride":""}">
    <header class="auth-heading"><h1>${p}</h1>${$?`<p>${$}</p>`:""}</header>
    <div class="auth-layout">
      ${o?fe(o):""}
      <div class="card form-card auth-form">
        ${r?`<p class="auth-notice" role="status">${u(r)}</p>`:""}
        <form data-action="${i?"register":"login"}" class="form-grid">
          ${i?'<label>\u0418\u043C\u044F<input name="name" autocomplete="name" maxlength="100" required></label>':""}
          <label>Email<input type="email" name="email" autocomplete="email" value="${u(n)}" maxlength="254" required></label>
          <div class="auth-password"><label for="auth-password">\u041F\u0430\u0440\u043E\u043B\u044C</label>
            <div><input type="password" id="auth-password" name="password" autocomplete="${i?"new-password":"current-password"}"
              minlength="8" maxlength="128" required${i?' aria-describedby="auth-password-hint"':""}>
              <button type="button" data-toggle-password aria-controls="auth-password" aria-label="\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C \u043F\u0430\u0440\u043E\u043B\u044C">\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C</button></div>
            ${i?'<small id="auth-password-hint">\u041E\u0442 8 \u0434\u043E 128 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432</small>':""}
          </div>
          ${!i&&s?`<a class="auth-recover-link" href="${u(w)}">\u0417\u0430\u0431\u044B\u043B\u0438 \u043F\u0430\u0440\u043E\u043B\u044C?</a>`:""}
          <button class="button button-primary" type="submit">${c} ${m("arrow")}</button>
          ${rt}
        </form>
        <p class="auth-alternate">${i?"\u0423\u0436\u0435 \u0435\u0441\u0442\u044C \u0430\u043A\u043A\u0430\u0443\u043D\u0442?":"\u0412\u043F\u0435\u0440\u0432\u044B\u0435 \u0437\u0434\u0435\u0441\u044C?"} <a href="${u(h)}">${i?"\u0412\u043E\u0439\u0442\u0438":"\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u0430\u043A\u043A\u0430\u0443\u043D\u0442"}</a></p>
        ${a&&!i&&!o?`<details class="staff-demo"><summary>\u0414\u0435\u043C\u043E-\u0432\u0445\u043E\u0434 \u0434\u043B\u044F \u0441\u043E\u0442\u0440\u0443\u0434\u043D\u0438\u043A\u0430</summary><p>${pt.email}<br>${pt.password}</p></details>`:""}
      </div>
    </div>
  </section>`}function pa(t){let e=t.querySelector("[data-toggle-password]");if(!e)return;let a=t.querySelector("#auth-password");e.addEventListener("click",()=>{let r=a.type==="password";a.type=r?"text":"password",e.textContent=r?"\u0421\u043A\u0440\u044B\u0442\u044C":"\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C",e.setAttribute("aria-label",e.textContent+" \u043F\u0430\u0440\u043E\u043B\u044C")})}function ve(t,e){let a=t.role==="admin"?"/staff":"/account";return`<div class="account-menu">
    ${e===a?"":`<a href="${a}">${t.role==="admin"?"\u0421\u0442\u0430\u043D\u0446\u0438\u0438 \u0438 \u0432\u044B\u0434\u0430\u0447\u0430":"\u041B\u0438\u0447\u043D\u044B\u0439 \u043A\u0430\u0431\u0438\u043D\u0435\u0442"}</a>`}
    ${t.role==="admin"?'<a href="/staff/history">\u0418\u0441\u0442\u043E\u0440\u0438\u044F \u0430\u0440\u0435\u043D\u0434\u044B</a>':""}
    ${e==="/profile"?"":`<a href="/profile">${m("user")} \u041F\u0440\u043E\u0444\u0438\u043B\u044C</a>`}
    <form data-action="logout"><button type="submit">${m("exit")} \u0412\u044B\u0439\u0442\u0438</button>${rt}</form>
  </div>`}function ge(t){return`<section class="card achievement-history" data-achievement-history aria-labelledby="achievement-history-title">
    <h4 id="achievement-history-title">\u0418\u0441\u0442\u043E\u0440\u0438\u044F \u0434\u043E\u0441\u0442\u0438\u0436\u0435\u043D\u0438\u0439</h4>
    <ol class="achievement-history-list" role="list">
      ${t.map(({id:e,title:a,symbol:r,earnedAt:o},n)=>`<li id="award-${e}" tabindex="-1" aria-labelledby="award-name-${e}" class="achievement-history-row${n===0&&o!=null?" latest-award":""}">
        <span class="feature-icon">${m(r)}</span>
        <div class="achievement-history-info">
          <strong id="award-name-${e}">${u(a)}</strong>
          ${o==null?'<span class="achievement-history-date">\u0414\u0430\u0442\u0430 \u043D\u0435 \u0437\u0430\u043F\u0438\u0441\u0430\u043D\u0430</span>':`<time class="achievement-history-date" datetime="${new Date(o).toISOString()}">${dt(o)}</time>`}
          <p class="achievement-share-status" role="status" data-share-status></p>
        </div>
        <button class="button button-outline achievement-share-button" type="button" data-share-award="${u(a)}"
          aria-label="\u041F\u043E\u0434\u0435\u043B\u0438\u0442\u044C\u0441\u044F \u043D\u0430\u0433\u0440\u0430\u0434\u043E\u0439 \xAB${u(a)}\xBB">${m("share")} \u041F\u043E\u0434\u0435\u043B\u0438\u0442\u044C\u0441\u044F</button>
        <label class="achievement-share-manual" data-share-manual hidden>
          \u0422\u0435\u043A\u0441\u0442 \u0434\u043B\u044F \u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u044F
          <textarea rows="2" readonly></textarea>
        </label>
      </li>`).join("")}
    </ol>
  </section>`}function be(t,e){let a=t.filter(({earned:r})=>!r);return`<section class="trip-achievements" aria-labelledby="achievements-title">
    <header class="achievement-heading"><h3 id="achievements-title" tabindex="-1">\u0414\u043E\u0441\u0442\u0438\u0436\u0435\u043D\u0438\u044F</h3>
      <span>\u041F\u043E\u043B\u0443\u0447\u0435\u043D\u043E <strong>${e.length} \u0438\u0437 ${t.length}</strong></span></header>
    <div class="award-panels">
      ${e.length?ge(e):""}
      ${a.length?`<section class="card achievement-goals" aria-labelledby="achievement-goals-title">
        <h4 id="achievement-goals-title">\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0435 \u043D\u0430\u0433\u0440\u0430\u0434\u044B</h4>
        <ul class="achievement-list" role="list">
          ${a.map(({title:r,symbol:o,total:n,goal:s,format:i=String})=>`
            <li class="achievement-card"><span class="feature-icon">${m(o)}</span>
              <div><strong>${r}</strong>
                <div class="achievement-progress"><span>${i(n)} / ${i(s)}</span>
                  <progress value="${n}" max="${s}" aria-label="${r}" aria-valuetext="${i(n)} \u0438\u0437 ${i(s)}"></progress>
                </div></div>
            </li>`).join("")}
        </ul></section>`:""}
    </div>
  </section>`}function $e({completed:t,timed:e,elapsed:a,measured:r,meters:o},n,s,i,p,c){let h=t&&!e?"\u2014":_(a);return`<section class="account-section" aria-labelledby="trip-stats-title">
    <h2 id="trip-stats-title" tabindex="-1">\u0421\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043A\u0430 \u043F\u043E\u0435\u0437\u0434\u043E\u043A</h2>
    <dl class="trip-stats">
      <div class="trip-stat">
        <dt><span class="feature-icon">${m("bike")}</span>\u0417\u0430\u0432\u0435\u0440\u0448\u0451\u043D\u043D\u044B\u0435 \u043F\u043E\u0435\u0437\u0434\u043A\u0438</dt>
        <dd>${t.toLocaleString("ru-KZ")}</dd>
      </div>
      <div class="trip-stat">
        <dt><span class="feature-icon">${m("clock")}</span>\u0412\u0440\u0435\u043C\u044F \u0432 \u043F\u0440\u043E\u043A\u0430\u0442\u0435</dt>
        <dd>${u(h)}</dd>
      </div>
      <div class="trip-stat">
        <dt><span class="feature-icon">${m("route")}</span>\u0412\u0441\u0435\u0433\u043E \u043F\u0440\u043E\u0435\u0445\u0430\u043B\u0438</dt>
        <dd>${t&&!r?"\u2014":O(o)}</dd>
      </div>
    </dl>
    ${e<t?'<p class="muted trip-stats-note">\u0427\u0430\u0441\u044B \u0441\u0447\u0438\u0442\u0430\u044E\u0442\u0441\u044F \u043F\u043E \u043F\u043E\u0435\u0437\u0434\u043A\u0430\u043C \u0441 \u0437\u0430\u043F\u0438\u0441\u0430\u043D\u043D\u044B\u043C \u0432\u0440\u0435\u043C\u0435\u043D\u0435\u043C \u0432\u044B\u0434\u0430\u0447\u0438 \u0438 \u0432\u043E\u0437\u0432\u0440\u0430\u0442\u0430.</p>':""}
    ${r<t?'<p class="muted trip-stats-note">\u0414\u043B\u044F \u043D\u0435\u043A\u043E\u0442\u043E\u0440\u044B\u0445 \u043F\u043E\u0435\u0437\u0434\u043E\u043A \u043F\u0440\u043E\u0431\u0435\u0433 \u043D\u0435 \u0437\u0430\u043F\u0438\u0441\u0430\u043D.</p>':""}
    ${te(p,s,c)}
    ${t?Yt(i):'<p class="trip-chart-empty">\u0413\u0440\u0430\u0444\u0438\u043A \u043F\u043E\u044F\u0432\u0438\u0442\u0441\u044F \u043F\u043E\u0441\u043B\u0435 \u043F\u0435\u0440\u0432\u043E\u0439 \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043D\u043D\u043E\u0439 \u043F\u043E\u0435\u0437\u0434\u043A\u0438.</p>'}
    ${be(n,Bt(s))}
  </section>`}function ye(t){let e=t.status==="picked_up",a=!e&&At(t)<=Date.now(),r=t.groupId?"\u041A \u0433\u0440\u0443\u043F\u043F\u043E\u0432\u044B\u043C \u0431\u0438\u043B\u0435\u0442\u0430\u043C":e?Ot(t):a?"\u041F\u043E\u043A\u0430\u0437\u0430\u0442\u044C QR-\u0431\u0438\u043B\u0435\u0442":"\u041E\u0442\u043A\u0440\u044B\u0442\u044C \u0431\u0440\u043E\u043D\u044C",o=t.groupId?wt(t.groupId):a?qt(t.id):"/booking/"+encodeURIComponent(t.id);return`<section class="card upcoming-booking" aria-labelledby="upcoming-title">
    <div class="upcoming-info"><span class="feature-icon">${m(e?"bike":"calendar")}</span>
      <div><h2 id="upcoming-title">${e?"\u041F\u043E\u0435\u0437\u0434\u043A\u0430 \u0438\u0434\u0451\u0442":a?"\u041C\u043E\u0436\u043D\u043E \u0437\u0430\u0431\u0438\u0440\u0430\u0442\u044C":"\u0411\u043B\u0438\u0436\u0430\u0439\u0448\u0430\u044F \u0431\u0440\u043E\u043D\u044C"}</h2>
        <strong>${u(I(t.stationId)?.name??t.stationId)}</strong>
        <p>${e?u(t.bikeId.toUpperCase()):xt(t.startsAt,t.endsAt)}</p>
        ${e?jt(t):""}</div>
    </div>
    <a class="button button-dark" href="${u(o)}">${m(a?"scan":"arrow")} ${r}</a>
  </section>`}function we(){let t=Object.keys(U).map(Mt).find(Boolean);return`<section class="card first-rental${t?" with-bike":""}" aria-labelledby="first-rental-title">
    <h2 id="first-rental-title">\u0412\u0430\u0448 \u043F\u0435\u0440\u0432\u044B\u0439 \u043F\u0440\u043E\u043A\u0430\u0442</h2>
    <div class="first-rental-choices">
      <a href="/booking/new">${m("scan")}<span><strong>\u0421\u043A\u0430\u043D\u0438\u0440\u043E\u0432\u0430\u0442\u044C QR</strong><small>\u0415\u0441\u043B\u0438 \u0432\u0435\u043B\u043E\u0441\u0438\u043F\u0435\u0434 \u0443\u0436\u0435 \u0440\u044F\u0434\u043E\u043C</small></span>${m("arrow")}</a>
      <a href="/booking/new?mode=schedule">${m("calendar")}<span><strong>\u0417\u0430\u0431\u0440\u043E\u043D\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043D\u0430 \u0432\u0440\u0435\u043C\u044F</strong><small>\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0441\u0442\u0430\u043D\u0446\u0438\u044E \u0438 \u0432\u0440\u0435\u043C\u044F \u0432\u044B\u0434\u0430\u0447\u0438</small></span>${m("arrow")}</a>
      <a class="first-rental-map" href="/stations">${m("map")} \u041D\u0430\u0439\u0442\u0438 \u0441\u0442\u0430\u043D\u0446\u0438\u044E ${m("arrow")}</a>
    </div>
    ${t?`<div class="first-rental-photo">${t}</div>`:""}
  </section>`}function ke(t){let e=I(t.stationId),a=U[t.type],r=Number.isFinite(t.returnedAt)?dt(t.returnedAt):"",{timed:o,elapsed:n,measured:s,meters:i}=R([t]);return`<section class="card previous-trip" aria-labelledby="previous-trip-title">
    <header><span class="feature-icon">${m("history")}</span><div><h2 id="previous-trip-title">\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u044F\u044F \u043F\u043E\u0435\u0437\u0434\u043A\u0430</h2>
      <strong>${u(e?.name??t.stationId)}</strong>
      <p>${[r,a?.name].filter(Boolean).map(u).join(" \xB7 ")}</p>
      ${o||s?`<p class="previous-trip-stats">${o?`<span>${m("clock")} ${u(_(n))}</span>`:""}${s?`<span>${m("route")} ${O(i)}</span>`:""}</p>`:""}
    </div></header>
    <div class="previous-trip-actions">
      <a class="button button-outline" data-latest-trip href="/booking/${encodeURIComponent(t.id)}">${m("arrow")} \u0418\u0442\u043E\u0433\u0438 \u043F\u043E\u0435\u0437\u0434\u043A\u0438</a>
      ${e?.active&&a?Q(t):""}
    </div>
  </section>`}function ma(t){let e=[],a=[];for(let o of t)if(["booked","picked_up"].includes(G(o)))e.push(o);else{let n=o.status==="returned"?o.pickedUpAt??o.returnedAt??o.startsAt:o.startsAt;a.push({time:n,booking:o})}e.sort((o,n)=>o.startsAt-n.startsAt);let r=new Map;for(let{time:o,booking:n}of a.sort((s,i)=>i.time-s.time)){let s=E(o).slice(0,7);r.has(s)||r.set(s,{label:st(o),bookings:[]}),r.get(s).bookings.push(n)}return{current:e,months:r}}function ha(t,{bookings:e,summary:a,milestones:r,notice:o,chart:n,current:s,months:i,archive:p,goal:c,goalNotice:h}){let w=s.find(Ct)??s.find(v=>v.status==="picked_up")??s[0],$=!e.length&&ct.length>0&&Object.keys(U).length>0,y=ct.filter(v=>t.favoriteStations?.includes(v.id)),S=y.length>0||!!o,x=Xt(y,o),d=e.filter(v=>v.status==="returned").sort((v,k)=>(k.returnedAt??k.startsAt)-(v.returnedAt??v.startsAt))[0],f=t.name?.trim();return`<section class="container page account-dashboard">
    <header class="account-head"><div><h1>\u041B\u0438\u0447\u043D\u044B\u0439 \u043A\u0430\u0431\u0438\u043D\u0435\u0442</h1>${f?`<p>${u(f)}</p>`:""}</div>${ve(t,"/account")}</header>
    ${$?we():""}
    ${w?ye(w):""}
    ${!w&&d?ke(d):""}
    <div class="account-shortcuts" role="group" aria-label="\u0411\u044B\u0441\u0442\u0440\u044B\u0435 \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u044B">
      ${$?"":`<button type="button" aria-controls="account-bookings-title">${m("calendar")} \u041C\u043E\u0438 \u0431\u0440\u043E\u043D\u0438</button>`}
      <button type="button" aria-controls="trip-stats-title">${m("chart")} \u0421\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043A\u0430</button>
      <button type="button" aria-controls="favorites-title">${m("heart")} \u0418\u0437\u0431\u0440\u0430\u043D\u043D\u044B\u0435 \u0441\u0442\u0430\u043D\u0446\u0438\u0438</button>
      <button type="button" aria-controls="achievements-title">${m("check")} \u0414\u043E\u0441\u0442\u0438\u0436\u0435\u043D\u0438\u044F</button>
      <a href="/account/reports">${m("tool")} \u041C\u043E\u0438 \u043E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u044F</a>
    </div>
    <div class="account-content${S?" has-saved-stations":""}">
    ${S?x:""}
    <div class="account-content-main">${$?"":`<section class="account-section" aria-labelledby="account-bookings-title">
      <h2 id="account-bookings-title" tabindex="-1">\u041C\u043E\u0438 \u0431\u0440\u043E\u043D\u0438</h2>
      ${s.length?ot(s,Q):""}
      ${Zt(i,{...p,count:e.length-s.length,hasCurrent:s.length>0})}
      ${e.length?"":'<div class="card empty"><p>\u041F\u043E\u043A\u0430 \u043D\u0435\u0442 \u0431\u0440\u043E\u043D\u0435\u0439.</p><a class="button button-primary" href="/stations">\u041D\u0430\u0439\u0442\u0438 \u0441\u0442\u0430\u043D\u0446\u0438\u044E</a></div>'}
    </section>`}
    ${$e(a,r,e,n,c,h)}</div>
    ${S?"":x}
    </div>
  </section>`}function fa(t){t.querySelector(".account-shortcuts")?.addEventListener("click",e=>{let a=e.target.closest("button[aria-controls]");if(!a)return;let r=document.getElementById(a.getAttribute("aria-controls"));r.focus({preventScroll:!0}),r.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"})})}function va(t,e,{canChangePassword:a,passwordNotice:r}){let o=t.role==="admin";return`<section class="container page profile-page">
    <div class="profile-nav">
      <a class="ride-back back-link" href="${o?"/staff":"/account"}">${m("arrow")} ${o?"\u041A \u043E\u0431\u0437\u043E\u0440\u0443 \u0441\u043C\u0435\u043D\u044B":"\u041B\u0438\u0447\u043D\u044B\u0439 \u043A\u0430\u0431\u0438\u043D\u0435\u0442"}</a>
      ${o?"":`<form data-action="logout"><button class="profile-exit" type="submit">${m("exit")} \u0412\u044B\u0439\u0442\u0438</button>${rt}</form>`}
    </div>
    <h1>\u041F\u0440\u043E\u0444\u0438\u043B\u044C</h1>
    <div class="card profile-card">
      <div class="profile-identity">
        <span class="feature-icon">${m("user")}</span>
        <h2>${u(t.name)}</h2>
        <dl><dt>\u041F\u043E\u0447\u0442\u0430 \u0434\u043B\u044F \u0432\u0445\u043E\u0434\u0430</dt><dd>${u(t.email)}</dd></dl>
      </div>
      <form class="form-grid profile-fields" data-action="profile">
        <h2>\u041A\u043E\u043D\u0442\u0430\u043A\u0442\u043D\u044B\u0435 \u0434\u0430\u043D\u043D\u044B\u0435</h2>
        <label>\u0418\u043C\u044F<input name="name" value="${u(t.name)}" autocomplete="name" minlength="2" maxlength="100" required></label>
        <label><span>\u0422\u0435\u043B\u0435\u0444\u043E\u043D <small>\u043D\u0435\u043E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E</small></span><input type="tel" name="phone" value="${u(t.phone)}" autocomplete="tel" maxlength="22"></label>
        <button class="button button-dark" type="submit">\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F</button>
        ${e?`<p class="profile-saved" tabindex="-1" role="status">${m("check")} ${u(e)}</p>`:""}
        ${rt}
      </form>
    </div>
    ${a?Pt(t,r):""}
  </section>`}export{Me as a,Ue as b,Oe as c,Ne as d,Ye as e,rt as f,ua as g,pa as h,ve as i,ma as j,ha as k,fa as l,va as m};

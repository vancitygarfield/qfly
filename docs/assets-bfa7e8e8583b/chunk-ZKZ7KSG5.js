import{$ as N,Ba as m,O as v,S as y,W as $,Y as p,y as f,z as o}from"./chunk-BP2IWITM.js";var S=()=>Object.entries(o).map(([e,r])=>[e,r.name]),x=new Intl.PluralRules("ru"),O={one:"\u0447\u0430\u0441",few:"\u0447\u0430\u0441\u0430",many:"\u0447\u0430\u0441\u043E\u0432",other:"\u0447\u0430\u0441\u0430"},j=()=>f.map(e=>[e,e+" "+O[x.select(e)]]),T=e=>f.includes(Number(e))?Number(e):f[0],k=e=>Object.hasOwn(o,e)?e:Object.keys(o)[0];function h(e,r){return e.map(([n,a])=>`<option value="${m(n)}"${String(n)===String(r)?" selected":""}>${m(a)}</option>`).join("")}function H(e,r){return`<fieldset class="tariff-fieldset">
    <legend>\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0442\u0430\u0440\u0438\u0444</legend>
    <div class="tariff-grid">
      ${j().map(([n,a])=>`<label class="tariff-option">
        <input type="radio" name="hours" value="${n}" required${n===r?" checked":""}>
        <span class="tariff-face"><span>${a}</span><strong data-tariff-price="${n}">${v(o[e].price*n)}</strong></span>
      </label>`).join("")}
    </div>
  </fieldset>`}function M(e,r,{chooseTime:n=!1}={}){let{date:a,startsAt:s,hours:d}=e.elements,c;function b(t){let u=c.filter(i=>p(i)===a.value).map(i=>[i,$(i)]);n&&u.unshift(["","\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0432\u0440\u0435\u043C\u044F"]),s.innerHTML=h(u,t)}function l(t){c=N(Number(d.value));let u=new Map(c.map(g=>[p(g),y(g)])),i=Number.isSafeInteger(t)&&Math.abs(t)<=864e13?p(t):a.value;a.innerHTML=h([...u],i),b(t)}return e.addEventListener("change",t=>{t.target.name==="hours"&&l(s.value?Number(s.value):void 0),t.target===a&&b()}),l(r),{read(){return s.value&&Number(s.value)<=Date.now()&&l(),{startsAt:Number(s.value),hours:Number(d.value)}},selectStart(t){l(t)}}}export{S as a,j as b,T as c,k as d,h as e,H as f,M as g};

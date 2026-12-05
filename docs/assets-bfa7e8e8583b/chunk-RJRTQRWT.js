import{Aa as i,Ba as a,j as s}from"./chunk-BP2IWITM.js";function m(t,e=t.minutes){return`<span>${i("route")} \u2248 ${t.distance} \u043A\u043C</span><span>${i("clock")} \u2248 ${e} \u043C\u0438\u043D</span>`}function g(t,e=!1){let n=t.points.map(s(t.points,560,354)),[o,c]=n[0],r=n.map(p=>p.map(d=>d.toFixed(1)).join(",")).join(" ");return`<svg class="route-scheme" viewBox="0 0 560 354" aria-hidden="true">
    ${e?"":"<g data-map-context></g>"}
    <polyline class="route-trace" points="${r}" pathLength="1" vector-effect="non-scaling-stroke"/>
    <circle class="route-origin" cx="${o.toFixed(1)}" cy="${c.toFixed(1)}" r="${e?23:12}"${e?"":` data-map-caption="${a(t.station.name)}"`}/>
    ${e?"":`<circle class="route-origin-dot" cx="${o.toFixed(1)}" cy="${c.toFixed(1)}" r="4"/>
      <circle class="route-playhead" data-route-point cx="${o.toFixed(1)}" cy="${c.toFixed(1)}" r="10" hidden/>`}
  </svg>`}export{m as a,g as b};

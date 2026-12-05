import{Ba as p,v as i}from"./chunk-BP2IWITM.js";var o=n=>p(n).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"");function s(n,t,e){let c=e.map(a=>`    <trkseg>
      ${a.map(([m,u])=>{let r=u.toFixed(8);return`<trkpt lat="${m.toFixed(8)}" lon="${r==="180.00000000"?"-180.00000000":r}"/>`}).join(`
      `)}
    </trkseg>`);return`<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="${o(i)}" xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>${o(n)}</name><desc>${o(t)}</desc>
${c.join(`
`)}
  </trk>
</gpx>`}function g(n,t){let e=(t?"\u0414\u0435\u043C\u043E\u043D\u0441\u0442\u0440\u0430\u0446\u0438\u043E\u043D\u043D\u0430\u044F \u0441\u0445\u0435\u043C\u0430. ":"")+"\u0421\u0442\u0430\u0440\u0442 \u0438 \u0444\u0438\u043D\u0438\u0448 \xB7 "+n.station.name;return s(n.name,e,[n.points])}function d(n){return s("\u041C\u043E\u0439 \u043C\u0430\u0440\u0448\u0440\u0443\u0442","\u0423\u0447\u0430\u0441\u0442\u043A\u0438 \u043F\u0443\u0442\u0438 \u0438\u0437 \u0437\u0430\u043C\u0435\u0440\u0430 \u043D\u0430 \u0442\u0435\u043B\u0435\u0444\u043E\u043D\u0435.",n.filter(t=>t.length>1))}export{g as a,d as b};
